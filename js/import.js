/* NAVA — local file import: magic-byte validation, ID3v2 / FLAC metadata, SHA-256 dedupe, decode check, IndexedDB storage. */
(function () {
  const NV = (window.NV = window.NV || {});
  const MAX = 200 * 1024 * 1024;

  function sniff(b) {
    const s = (o, n) => String.fromCharCode(...b.slice(o, o + n));
    if (s(0, 3) === "ID3") return { fmt: "MP3", mime: "audio/mpeg" };
    if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return { fmt: "AAC (ADTS)", mime: "audio/aac" };
    if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return { fmt: "MP3", mime: "audio/mpeg" };
    if (s(0, 4) === "fLaC") return { fmt: "FLAC", mime: "audio/flac" };
    if (s(0, 4) === "OggS") { const head = s(0, Math.min(b.length, 128)); return head.includes("OpusHead") ? { fmt: "Opus", mime: 'audio/ogg; codecs="opus"' } : { fmt: "Ogg Vorbis", mime: "audio/ogg" }; }
    if (s(0, 4) === "RIFF" && s(8, 4) === "WAVE") return { fmt: "WAV", mime: "audio/wav" };
    if (s(4, 4) === "ftyp") return { fmt: "M4A / AAC", mime: "audio/mp4" };
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { fmt: "WebM", mime: "audio/webm" };
    return null;
  }

  /* ---------- ID3v2 ---------- */
  /* ID3 "ISO-8859-1" text is often really UTF-8 or, for Persian files, windows-1256 */
  function decodeLatin(bytes) {
    const clean = (s) => s.replace(/\0+$/, "");
    if (!bytes.some((b) => b >= 0x80)) return clean(new TextDecoder("latin1").decode(bytes));
    try { return clean(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch (e) {}
    try {
      const a = new TextDecoder("windows-1256").decode(bytes), hi = [...a].filter((c) => c.charCodeAt(0) >= 0x80);
      if (hi.length && hi.filter((c) => /[\u0600-\u06FF]/.test(c)).length / hi.length >= 0.6) return clean(a);
    } catch (e) {}
    return clean(new TextDecoder("latin1").decode(bytes));
  }
  function decodeText(bytes, enc) {
    try {
      if (enc === 0) return decodeLatin(bytes);
      if (enc === 1) { const le = bytes[0] === 0xff && bytes[1] === 0xfe; const be = bytes[0] === 0xfe && bytes[1] === 0xff; return new TextDecoder(be ? "utf-16be" : "utf-16le").decode(le || be ? bytes.slice(2) : bytes).replace(/\0+$/, ""); }
      if (enc === 2) return new TextDecoder("utf-16be").decode(bytes).replace(/\0+$/, "");
      return new TextDecoder("utf-8").decode(bytes).replace(/\0+$/, "");
    } catch (e) { return ""; }
  }
  function findNull(b, from, enc) {
    if (enc === 1 || enc === 2) { for (let i = from; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i; return b.length; }
    for (let i = from; i < b.length; i++) if (b[i] === 0) return i; return b.length;
  }
  function parseID3(b) {
    const out = {};
    if (String.fromCharCode(b[0], b[1], b[2]) !== "ID3") return out;
    const ver = b[3], flags = b[5];
    const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    let p = 10;
    const end = Math.min(b.length, 10 + size);
    if (flags & 0x40) { const ext = ver === 4 ? ((b[10] & 0x7f) << 21) | ((b[11] & 0x7f) << 14) | ((b[12] & 0x7f) << 7) | (b[13] & 0x7f) : ((b[10] << 24) | (b[11] << 16) | (b[12] << 8) | b[13]) + 4; p += ext; }
    const idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
    const MAP = { TIT2: "title", TT2: "title", TPE1: "artist", TP1: "artist", TALB: "album", TAL: "album", TYER: "year", TYE: "year", TDRC: "year" };
    while (p + hdr <= end) {
      const id = String.fromCharCode(...b.slice(p, p + idLen));
      if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
      let fsz;
      if (ver === 2) fsz = (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5];
      else if (ver === 4) fsz = ((b[p + 4] & 0x7f) << 21) | ((b[p + 5] & 0x7f) << 14) | ((b[p + 6] & 0x7f) << 7) | (b[p + 7] & 0x7f);
      else fsz = ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0;
      const ds = p + hdr, de = Math.min(end, ds + fsz);
      if (fsz <= 0 || de > b.length) break;
      const data = b.subarray(ds, de);
      if (MAP[id] && !out[MAP[id]]) out[MAP[id]] = decodeText(data.subarray(1), data[0]).trim().slice(0, 200);
      if ((id === "APIC" || id === "PIC") && !out.picture) {
        const enc = data[0]; let q = 1, mime;
        if (id === "PIC") { const f = String.fromCharCode(data[1], data[2], data[3]).toUpperCase(); mime = f === "PNG" ? "image/png" : "image/jpeg"; q = 4; }
        else { const z = findNull(data, 1, 0); mime = new TextDecoder("latin1").decode(data.subarray(1, z)) || "image/jpeg"; q = z + 1; }
        q += 1; // picture type
        const dz = findNull(data, q, enc); q = dz + (enc === 1 || enc === 2 ? 2 : 1);
        out.picture = { mime: /png/i.test(mime) ? "image/png" : "image/jpeg", data: data.slice(q) };
      }
      p = de;
    }
    if (out.year) out.year = (out.year.match(/\d{4}/) || [""])[0];
    return out;
  }

  /* ---------- FLAC ---------- */
  function parseFLAC(b) {
    const out = {};
    if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== "fLaC") return out;
    let p = 4, last = false;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    while (!last && p + 4 <= b.length) {
      const hd = b[p]; last = !!(hd & 0x80); const type = hd & 0x7f;
      const len = (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3];
      const s = p + 4; if (s + len > b.length) break;
      if (type === 0 && len >= 18) {
        const sr = (b[s + 10] << 12) | (b[s + 11] << 4) | (b[s + 12] >> 4);
        const total = (b[s + 13] & 0x0f) * 2 ** 32 + dv.getUint32(s + 14);
        if (sr) out.dur = total / sr;
      } else if (type === 4) {
        let q = s; const vl = dv.getUint32(q, true); q += 4 + vl; const n = dv.getUint32(q, true); q += 4;
        for (let i = 0; i < n && q + 4 <= s + len; i++) {
          const l = dv.getUint32(q, true); q += 4;
          const str = new TextDecoder("utf-8").decode(b.subarray(q, q + l)); q += l;
          const eq = str.indexOf("="); if (eq < 0) continue;
          const k = str.slice(0, eq).toUpperCase(), v = str.slice(eq + 1).trim().slice(0, 200);
          if (k === "TITLE" && !out.title) out.title = v; if (k === "ARTIST" && !out.artist) out.artist = v; if (k === "ALBUM" && !out.album) out.album = v;
          if (k === "DATE" && !out.year) out.year = (v.match(/\d{4}/) || [""])[0];
        }
      } else if (type === 6 && !out.picture) {
        let q = s + 4; const ml = dv.getUint32(q); q += 4; const mime = new TextDecoder("latin1").decode(b.subarray(q, q + ml)); q += ml;
        const dl = dv.getUint32(q); q += 4 + dl + 16; const pl = dv.getUint32(q); q += 4;
        out.picture = { mime: /png/i.test(mime) ? "image/png" : "image/jpeg", data: b.slice(q, q + pl) };
      }
      p = s + len;
    }
    return out;
  }

  async function sha256(buf) {
    try {
      if (crypto && crypto.subtle) { const d = await crypto.subtle.digest("SHA-256", buf); return { hex: [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""), algo: "SHA-256" }; }
    } catch (e) {}
    // Fallback (non-secure context): 2×FNV-1a over sampled bytes — still dedupes identical files.
    const b = new Uint8Array(buf); let h1 = 2166136261, h2 = 0x9747b28c;
    for (let i = 0; i < b.length; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 16777619); h2 ^= b[b.length - 1 - i]; h2 = Math.imul(h2, 16777619); }
    return { hex: (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16) + b.length.toString(16), algo: "FNV-1a (SHA-256 unavailable)" };
  }
  function toDataURL(blob) { return new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(null); r.readAsDataURL(blob); }); }
  function readAll(file, onp) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onprogress = (e) => e.lengthComputable && onp(e.loaded / e.total);
      r.onload = () => res(r.result); r.onerror = () => rej(r.error || new Error("Could not read file"));
      r.readAsArrayBuffer(file);
    });
  }
  function probe(blob, mime) {
    return new Promise((res, rej) => {
      const a = new Audio();
      const base = mime.split(";")[0];
      const can = a.canPlayType(mime) || a.canPlayType(base) || (base === "audio/wav" && a.canPlayType("audio/wave"));
      if (!can) return rej(new Error(`This browser can't play ${base} files.`));
      const url = URL.createObjectURL(blob);
      const done = (fn, v) => { clearTimeout(t); a.removeAttribute("src"); a.load(); URL.revokeObjectURL(url); fn(v); };
      const t = setTimeout(() => done(rej, new Error("Timed out while checking the audio.")), 10000);
      a.preload = "metadata";
      a.onloadedmetadata = () => done(res, isFinite(a.duration) ? a.duration : 0);
      a.onerror = () => done(rej, new Error("The file looks like audio but couldn't be decoded."));
      a.src = url;
    });
  }
  async function peaksFrom(buf) {
    try {
      if (buf.byteLength > 60 * 1024 * 1024) return null;
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!AC) return null;
      const ctx = new AC(1, 1, 44100);
      const ab = await ctx.decodeAudioData(buf.slice(0));
      return NV.peaksOf(ab, 240);
    } catch (e) { return null; }
  }

  const imp = {
    MAX, sniff, parseID3, parseFLAC, sha256,
    jobs: [],
    accept: ".mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm,audio/*",
    async importFiles(files) {
      for (const f of files) {
        const job = { id: Math.random().toString(36).slice(2), name: f.name, size: f.size, p: 0, status: "Queued", state: "run" };
        this.jobs.unshift(job); NV.bus.emit("importjob");
        await this.importOne(f, job).catch((e) => { job.state = "bad"; job.status = e.message || String(e); });
        NV.bus.emit("importjob");
      }
      const ok = this.jobs.filter((j) => j.state === "ok").length;
      if (ok) NV.toast(`Imported ${ok} file${ok > 1 ? "s" : ""}`, { action: { label: "View", fn: () => NV.go("#/library/imports") } });
    },
    async importOne(f, job) {
      const set = (p, s) => { job.p = p; job.status = s; NV.bus.emit("importjob"); };
      if (f.size > MAX) throw new Error("Larger than 200 MB.");
      if (f.size < 64) throw new Error("File is too small to be audio.");
      const head = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
      const kind = sniff(head);
      if (!kind) throw new Error("Not a supported audio file (unrecognised file signature).");
      set(0.05, "Reading " + kind.fmt + "…");
      const buf = await readAll(f, (x) => set(0.05 + x * 0.45, "Reading " + kind.fmt + "… " + Math.round(x * 100) + "%"));
      set(0.55, "Hashing…");
      const hash = await sha256(buf);
      const dup = NV.store.imports().find((t) => t.hash === hash.hex);
      if (dup) throw new Error(`Already imported as “${dup.title}”.`);
      set(0.65, "Reading tags…");
      const bytes = new Uint8Array(buf);
      const tags = kind.fmt === "FLAC" ? parseFLAC(bytes) : head[0] === 0x49 ? parseID3(bytes.subarray(0, Math.min(bytes.length, 12 * 1024 * 1024))) : {};
      set(0.75, "Checking playback…");
      const blob = new Blob([buf], { type: kind.mime.split(";")[0] });
      const dur = await probe(blob, kind.mime);
      set(0.85, "Drawing waveform…");
      const peaks = await peaksFrom(buf);
      let cover = null;
      if (tags.picture && tags.picture.data.length < 1.5 * 1024 * 1024) cover = await toDataURL(new Blob([tags.picture.data], { type: tags.picture.mime }));
      const base = f.name.replace(/\.[^.]+$/, "");
      const meta = {
        id: "imp-" + hash.hex.slice(0, 16), kind: "import", title: (tags.title || base).slice(0, 200), artist: tags.artist || "Unknown artist", album: tags.album || "", year: tags.year || "",
        cover, dur: Math.round(dur || tags.dur || 0), peaks, genre: "imported", moods: [], added: Date.now(), size: f.size, format: kind.fmt, mime: kind.mime, hash: hash.hex, hashAlgo: hash.algo, fileName: f.name.slice(0, 200), licence: "Your file — stays on this device",
      };
      set(0.95, "Saving to this device…");
      await NV.store.putImport(meta, blob);
      job.state = "ok"; set(1, `Imported · ${kind.fmt} · ${NV.fmt(meta.dur)}${tags.title ? " · tags read" : ""}`);
    },
  };
  NV.importer = imp;
})();
