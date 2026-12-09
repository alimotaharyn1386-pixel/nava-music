/* NAVA — every Play button on the page mirrors the player: ▶ turns into ❚❚ while its music plays,
   and tapping it again pauses / resumes instead of restarting from the top. */
(function () {
  const NV = (window.NV = window.NV || {});
  const P = () => NV.player;
  const SEL = "button.play-fab, button.pb, button.x-play-sync";
  let active = null; /* { key, href } of the last big Play button pressed */

  const keyOf = (b) => { if (!b.dataset.pkey) b.dataset.pkey = b.getAttribute("aria-label") || ""; return b.dataset.pkey; };
  const curTitle = () => { const t = P() && NV.track(P().cur); return t ? t.title : null; };
  function ownsPlayback(b) {
    const p = P(); if (!p || !p.cur) return false;
    const key = keyOf(b);
    if (b.classList.contains("pb")) return key === "Play " + curTitle(); /* a track row */
    return !!active && active.key === key && active.href === location.hash.split("?")[0] && p.ctx && p.ctx.href === active.ctx;
  }
  function paint(b) {
    const mine = ownsPlayback(b), on = mine && P().isPlaying();
    if (b._on === on) return;
    b._on = on;
    const lab = keyOf(b);
    b.setAttribute("aria-label", on ? lab.replace(/^Play\b/, "Pause") : lab);
    b.classList.toggle("is-playing", on);
    const svg = b.querySelector("svg");
    const ic = NV.icon(on ? "pause" : "play");
    if (svg) svg.replaceWith(ic); else if (!b.textContent.trim()) b.appendChild(ic);
  }
  function sync() { document.querySelectorAll(SEL).forEach(paint); }
  NV.playSync = sync;

  /* capture phase: runs before the button's own handler */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(SEL);
    if (!b) return;
    if (ownsPlayback(b)) { e.preventDefault(); e.stopImmediatePropagation(); P().toggle(); return; }
    if (!b.classList.contains("pb")) {
      const key = keyOf(b), href = location.hash.split("?")[0];
      setTimeout(() => { active = { key, href, ctx: P() && P().ctx ? P().ctx.href : "" }; sync(); }, 0);
    }
  }, true);

  const hook = () => {
    if (!NV.bus || !NV.bus.on) return setTimeout(hook, 50);
    ["state", "track", "queue"].forEach((ev) => NV.bus.on(ev, () => requestAnimationFrame(sync)));
    new MutationObserver(() => requestAnimationFrame(sync)).observe(document.getElementById("main") || document.body, { childList: true, subtree: true });
  };
  hook();
})();
