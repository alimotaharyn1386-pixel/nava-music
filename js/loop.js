/* NAVA — A–B loop: set A, set B, clear. Loops the segment, shows markers on every seek bar, [ ] \ keys,
   Listening Room controls and palette actions. Cleared on track change. Hooks the player without editing it. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const MIN_LEN = 0.5;
  let A = null, B = null, trackId = null, timer = 0;
  const seeks = new Set();

  /* ---------- pure logic (tested) ---------- */
  function normalise(a, b, dur) {
    if (a == null) return { a: null, b: null };
    a = Math.max(0, dur ? Math.min(a, dur - MIN_LEN) : a);
    if (b == null) return { a, b: null };
    if (dur) b = Math.min(b, dur);
    if (b - a < MIN_LEN) return { a, b: null, err: "B must be after A" };
    return { a, b };
  }
  const shouldJump = (t, a, b) => a != null && b != null && t >= b - 0.02;
  const active = () => A != null && B != null;

  /* ---------- state ---------- */
  function emit() { NV.bus.emit("abloop", { a: A, b: B }); paintAll(); watch(); }
  function setA(at) {
    if (!P().cur) { NV.toast("Play something first"); return; }
    trackId = P().cur;
    const r = normalise(at != null ? at : P().time(), B, P().duration());
    A = r.a; B = r.b; emit();
    NV.toast("Loop A set at " + NV.fmt(A) + (B == null ? " — now set B" : ""), { ms: 1400 });
  }
  function setB(at) {
    if (!P().cur) { NV.toast("Play something first"); return; }
    if (A == null || trackId !== P().cur) { A = 0; trackId = P().cur; }
    const r = normalise(A, at != null ? at : P().time(), P().duration());
    if (r.err) { NV.toast("Loop: " + r.err + " (A is " + NV.fmt(A) + ")", { err: true }); return; }
    B = r.b; emit();
    NV.toast(`Looping ${NV.fmt(A)} – ${NV.fmt(B)}`, { ms: 1600 });
    if (P().time() > B || P().time() < A) P().seek(A);
  }
  function clear(silent) {
    const had = A != null || B != null;
    A = B = null; trackId = null; emit();
    if (had && !silent) NV.toast("Loop cleared", { ms: 1000 });
  }

  /* precise check while a loop is active (timeupdate alone fires only ~4×/s) */
  function watch() {
    clearInterval(timer); timer = 0;
    if (!active()) return;
    timer = setInterval(() => {
      if (!active() || P().cur !== trackId) return;
      if (P().isPlaying() && shouldJump(P().time(), A, B)) P().seek(A);
    }, 50);
  }
  NV.bus.on("time", (t) => { if (active() && P().cur === trackId && shouldJump(t, A, B) && P().isPlaying()) P().seek(A); });
  NV.bus.on("track", (id) => { if ((A != null || B != null) && id !== trackId) clear(true); });

  /* never crossfade or advance out of a loop whose B sits near the end */
  const P0 = NV.player;
  const xf = P0.crossfade, ended = P0.onEnded;
  P0.crossfade = function (cf) { if (active() && P0.cur === trackId) return; return xf.call(this, cf); };
  P0.onEnded = function () {
    if (active() && P0.cur === trackId) { P0.seek(A); P0.playEl ? P0.playEl(P0.el) : P0.play(); return; }
    return ended.apply(this, arguments);
  };

  /* ---------- markers on seek bars ---------- */
  function paint(el) {
    const d = P().duration(), on = A != null && d > 0 && P().cur === trackId;
    el.classList.toggle("x-ab-on", on);
    const pos = (s) => Math.max(0, Math.min(100, (s / d) * 100)) + "%";
    el._abA.hidden = !on; el._abB.hidden = !(on && B != null); el._abR.hidden = !(on && B != null);
    if (!on) return;
    el._abA.style.left = pos(A); el._abA.title = "Loop A " + NV.fmt(A);
    if (B != null) { el._abB.style.left = pos(B); el._abB.title = "Loop B " + NV.fmt(B); el._abR.style.left = pos(A); el._abR.style.width = `calc(${pos(B)} - ${pos(A)})`; }
  }
  function paintAll() { seeks.forEach((el) => { if (!el.isConnected && el._abSeen) { seeks.delete(el); return; } el._abSeen = el.isConnected; paint(el); }); }
  (NV.seekExtras = NV.seekExtras || []).push((el) => {
    el._abR = h("span", { class: "x-ab-range", "aria-hidden": "true", hidden: true });
    el._abA = h("span", { class: "x-ab-mk", "aria-hidden": "true", hidden: true }, h("b", { text: "A" }));
    el._abB = h("span", { class: "x-ab-mk", "aria-hidden": "true", hidden: true }, h("b", { text: "B" }));
    el.append(el._abR, el._abA, el._abB);
    seeks.add(el); paint(el);
  });
  NV.bus.on("dur", paintAll); NV.bus.on("track", () => setTimeout(paintAll, 0));

  /* ---------- keyboard: [ ] \ ---------- */
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.metaKey || e.ctrlKey || e.altKey || (t.closest && t.closest("input,textarea,select,[contenteditable='true']"))) return;
    if (document.querySelector(".scrim:not(.closing),.menu")) return;
    if (e.key === "[") { e.preventDefault(); setA(); }
    else if (e.key === "]") { e.preventDefault(); setB(); }
    else if (e.key === "\\") { e.preventDefault(); clear(); }
  });

  /* ---------- Listening Room controls ---------- */
  (NV.roomControls = NV.roomControls || []).push(() => {
    const mk = (txt, label, fn, pressed) => h("button", { class: "btn btn-sm x-ab-btn", type: "button", "aria-label": label, title: label, "aria-pressed": pressed == null ? null : String(pressed), onclick: fn }, txt);
    const box = h("div", { class: "x-ab", role: "group", "aria-label": "A–B loop" });
    const draw = () => {
      NV.clear(box);
      box.append(icon("repeat"),
        mk("A", A != null ? "Loop start A: " + NV.fmt(A) + " (press to move)" : "Set loop start A ([)", () => setA(), A != null),
        mk("B", B != null ? "Loop end B: " + NV.fmt(B) + " (press to move)" : "Set loop end B (])", () => setB(), B != null),
        mk("Clear", "Clear loop (\\)", () => clear()),
        h("span", { class: "x-ab-st", text: active() ? `${NV.fmt(A)}–${NV.fmt(B)}` : A != null ? `A ${NV.fmt(A)}` : "" }));
      box.lastChild.previousSibling.disabled = A == null;
    };
    draw();
    const off = NV.bus.on("abloop", () => { if (!box.isConnected) { off(); return; } draw(); });
    return box;
  });

  /* ---------- palette ---------- */
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => [
    { id: "loop-a", label: "Set loop point A", icon: "repeat", kw: "a-b ab loop repeat section start [", run: () => setA() },
    { id: "loop-b", label: "Set loop point B", icon: "repeat", kw: "a-b ab loop repeat section end ]", run: () => setB() },
    { id: "loop-clear", label: "Clear A–B loop", icon: "close", kw: "a-b ab loop clear remove \\", run: () => clear() },
  ]);

  NV.abloop = { setA, setB, clear, state: () => ({ a: A, b: B, active: active() }), normalise, shouldJump };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "A–B loop logic & markers", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    let r = normalise(10, 20, 100); ok(r.a === 10 && r.b === 20, "basic segment");
    r = normalise(10, 10.2, 100); ok(r.b === null && r.err, "too-short segment rejected");
    r = normalise(10, 140, 100); ok(r.b === 100, "B clamped to duration");
    r = normalise(120, null, 100); ok(r.a === 99.5, "A clamped before end");
    ok(shouldJump(20, 10, 20) && !shouldJump(15, 10, 20) && !shouldJump(25, 10, null), "jump decision");
    ok(NV.cmdk.match("set loop a").some((x) => x.id === "act-loop-a") && NV.cmdk.match("clear loop").some((x) => x.id === "act-loop-clear"), "palette actions");
    const sb = NV.ui.seekbar(); ok(sb.querySelectorAll(".x-ab-mk").length === 2 && sb.querySelector(".x-ab-range"), "markers on seek bar");
    seeks.delete(sb);
    return "segment rules, clamping, jump check, markers, palette";
  } });
})();
