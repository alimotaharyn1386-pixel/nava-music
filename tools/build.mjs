#!/usr/bin/env node
/* NAVA build: one committed bundle per kind.
   - js/nava.js      = the source modules below, in this order, each wrapped in try/catch so one failing module
                       cannot stop the rest (a notice lists the ones that failed).
   - js/nava.min.js  = esbuild minify of js/nava.js.
   - js/lazy/*.min.js = optional feature modules loaded on demand with NV.lazy(name) (not in the main bundle).
   - css/nava.css    = the stylesheets below, in this order; css/nava.min.css = esbuild minify of it.
   - data/i18n-fa.json = the Persian strings, fetched only when the interface is Persian.
   - index.html      = ?v= cache keys rewritten from the content hash, and the CSP script-src sha256 list
                       regenerated from the inline <script> blocks, so neither is ever edited by hand.
   Usage:  npm ci   (or: npm i --no-save esbuild@0.24.2)
           node tools/build.mjs           build
           node tools/build.mjs --check   exit 1 when a committed output is stale (CI)            */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");

/* Main bundle: everything the first screen needs. */
export const JS = [
  "js/i18n-fa.js", "js/i18n.js", "js/data.js", "js/store.js", "js/logo.js", "js/synth.js", "js/player.js",
  "js/recommend.js", "js/search.js", "js/import.js", "js/ui/core.js", "js/ui/chrome.js", "js/ui/room.js", "js/ui/views.js",
  "js/ui/views2.js", "js/ui/settings.js", "js/smart.js", "js/ambient.js", "js/ui/stats.js", "js/ui/palette.js",
  "js/share.js", "js/loop.js", "js/focus.js", "js/pip.js", "js/playsync.js", "js/live.js", "js/app.js",
];
/* Loaded on first use (NV.lazy): heavy and rarely opened. */
export const LAZY = {};
/* Persian strings as JSON loaded on demand (off until the app reads data/i18n-fa.json). */
export const SPLIT_FA = true;
export const CSS = [
  "css/tokens.css", "css/app.css", "css/chrome.css", "css/themes.css", "css/features.css", "css/features-b.css",
  "css/refine.css", "css/rtl.css", "css/motion.css",
];

const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const changed = [];
function out(p, data) {
  const f = join(ROOT, p);
  const old = existsSync(f) ? readFileSync(f) : null;
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (old && old.equals(buf)) return;
  changed.push(p);
  if (!CHECK) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, buf); }
}
const modName = (p) => p.replace(/^js\//, "").replace(/\.js$/, "");
const wrap = (p) =>
  `/* ---- ${p} ---- */\ntry {\n${rd(p)}\n} catch (e) { console.error('[NAVA] ${modName(p)}', e); (window.__navaFailed = window.__navaFailed || []).push('${modName(p)}'); }\n`;

const NOTICE = `/* ---- module failure notice ---- */
(function () {
  function show() {
    var f = window.__navaFailed; if (!f || !f.length || document.getElementById("nv-fail")) return;
    var d = document.createElement("div"); d.id = "nv-fail"; d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;max-width:92vw;background:#1c1a22;color:#f3eee6;border:1px solid #f2a541;border-radius:12px;padding:12px 14px;font:14px/1.4 system-ui,sans-serif;display:flex;gap:12px;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.5)";
    var t = document.createElement("span"); t.textContent = "Part of NAVA didn\u2019t load (" + f.join(", ") + "). Some features may not work.";
    var b = document.createElement("button"); b.type = "button"; b.textContent = "Reload";
    b.style.cssText = "background:#f2a541;color:#1c1a22;border:0;border-radius:8px;padding:8px 12px;min-height:44px;font:600 14px system-ui,sans-serif";
    b.onclick = function () { location.reload(); };
    d.appendChild(t); d.appendChild(b); document.body.appendChild(d);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show); else setTimeout(show, 0);
})();
`;

const min = async (code, loader) => (await esbuild.transform(code, { loader, minify: true, legalComments: "none", charset: "utf8", target: loader === "js" ? "es2019" : undefined })).code;
const hash = (...bufs) => { const h = createHash("sha256"); bufs.forEach((b) => h.update(b)); return h.digest("hex").slice(0, 8); };

/* 1. Persian strings -> JSON (source of truth stays js/i18n-fa.js, which defines NV.i18nFa). */
function faJson() {
  const src = rd("js/i18n-fa.js");
  const sandbox = { window: {} };
  new Function("window", src)(sandbox.window);
  const fa = sandbox.window.NV.i18nFa;
  const pat = (fa.patterns || []).map((p) => (Array.isArray(p) ? [p[0] instanceof RegExp ? p[0].source : p[0], p[1]] : p));
  return JSON.stringify({ dict: fa.dict, patterns: pat, regex: (fa.patterns || []).length && fa.patterns[0] && fa.patterns[0][0] instanceof RegExp });
}

const jsBundle = JS.filter((p) => !(SPLIT_FA && p === "js/i18n-fa.js")).map(wrap).join("") + NOTICE;
out("js/nava.js", jsBundle);
const jsMin = await min(jsBundle, "js");
out("js/nava.min.js", jsMin);
const lazyOut = {};
for (const [k, p] of Object.entries(LAZY)) { const m = await min(wrap(p), "js"); lazyOut[k] = hash(m); out(`js/lazy/${k}.min.js`, m); }
const cssBundle = CSS.map((p) => `/* ---- ${p} ---- */\n${rd(p)}\n`).join("");
out("css/nava.css", cssBundle);
const cssMin = await min(cssBundle, "css");
out("css/nava.min.css", cssMin);
const faOut = SPLIT_FA ? faJson() : "";
if (SPLIT_FA) out("data/i18n-fa.json", faOut);

const v = hash(jsMin, cssMin);
let html = rd("index.html");
html = html.replace(/(css\/nava\.min\.css)\?v=[0-9a-f]+/g, `$1?v=${v}`).replace(/(js\/nava\.min\.js)\?v=[0-9a-f]+/g, `$1?v=${v}`);
/* the lazy-chunk and FA-strings cache keys travel in a meta tag the app reads */
html = html.replace(/i18n-fa\.json\?v=[0-9a-f]*/g, `i18n-fa.json?v=${hash(faOut)}`);
html = html.replace(/<meta name="nava-build" content=(?:"[^"]*"|'[^']*') \/>/, `<meta name="nava-build" content='${JSON.stringify({ v, fa: hash(faOut), lazy: lazyOut }).replace(/'/g, "&#39;")}' />`);
/* CSP: named hosts instead of "https:". Fixed sources plus every Audius node operator domain seen in the catalogue
   (art and streams move between operators; their domains are listed as *.domain). A new operator needs a rebuild. */
const CSP_FIXED = {
  media: ["https://upload.wikimedia.org", "https://github.com", "https://objects.githubusercontent.com", "https://release-assets.githubusercontent.com", "https://*.jamendo.com", "https://*.audius.co"],
  img: ["https://upload.wikimedia.org", "https://*.jamendo.com", "https://api.openverse.org", "https://*.audius.co"],
  connect: ["https://api.audius.co", "https://*.audius.co", "https://api.openverse.org", "https://upload.wikimedia.org", "https://github.com", "https://objects.githubusercontent.com", "https://release-assets.githubusercontent.com", "https://*.jamendo.com"],
};
export const AUDIUS_OPERATORS = ["altego.net", "audius-nodes.com", "audiusindex.org", "figment.io", "monophonic.digital", "open-audio-validator.com", "rickyrombo.com", "soundmaxx.xyz", "staked.cloud", "stuffisup.com", "theblueprint.xyz", "zeogrid.com"];
{
  const seen = new Set(AUDIUS_OPERATORS);
  const cat = existsSync(join(ROOT, "data/catalog.js")) ? rd("data/catalog.js") : "";
  for (const m of cat.matchAll(/https:\/\/([a-z0-9.-]+)\/content\//gi)) seen.add(m[1].split(".").slice(-2).join("."));
  const ops = [...seen].filter((d) => !/^(audius\.co|jamendo\.com|github\.com)$/.test(d)).sort().map((d) => "https://*." + d);
  const list = (k) => [...CSP_FIXED[k], ...(k === "connect" || k === "media" || k === "img" ? ops : [])].join(" ");
  html = html.replace(/media-src [^;]*;/, `media-src 'self' blob: data: ${list("media")};`)
    .replace(/img-src [^;]*;/, `img-src 'self' data: blob: ${list("img")};`)
    .replace(/connect-src [^;]*;/, `connect-src 'self' ${list("connect")};`);
}
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
html = html.replace(/script-src 'self'( 'sha256-[^']+')*/, `script-src 'self' ${inline.join(" ")}`);
out("index.html", html);
/* the service worker's cache name follows the build, so a new build replaces the old shell */
if (existsSync(join(ROOT, "sw.js"))) out("sw.js", rd("sw.js").replace(/const VERSION = "[^"]*"/, `const VERSION = "${v}"`));

if (CHECK) {
  if (changed.length) { console.error("Stale build outputs:\n  " + changed.join("\n  ") + "\nRun: node tools/build.mjs"); process.exit(1); }
  console.log("Build outputs are up to date (v=" + v + ").");
} else console.log(`built v=${v}  js ${(jsMin.length / 1024).toFixed(0)} KB  css ${(cssMin.length / 1024).toFixed(0)} KB  fa ${(faOut.length / 1024).toFixed(0)} KB` + (changed.length ? "\n  wrote " + changed.join(", ") : "  (no change)"));
