/* NAVA — every Play button on the page mirrors the player: ▶ morphs into ❚❚ while its music plays (or is
   loading), and tapping it again pauses / resumes instead of restarting from the top.

   One mechanism for all of them, tied to the player's real state:
   - track buttons ([data-play-track], track-row .pb): own playback when that track is the current one;
   - collection buttons (.play-fab, .x-play-sync, cards, hero, Drift…): own playback when the current queue was
     started by a button with the same key (data-play-src, else its original aria-label), or when the player's
     context href equals the button's data-play-ctx (so an album's Play button also lights up when a row of
     that album was started).
   Buttons rendered later (view changes, panels, Listening Room) are painted by a coalesced MutationObserver. */
(function () {
  const NV = (window.NV = window.NV || {});
  const P = () => NV.player;
  const SEL = "button.play-fab, button.pb, button.x-play-sync, button[data-play-track], button[data-play-src], button[data-play-ctx]";
  let pending = null; /* { key, at } — the collection button just pressed, consumed by the next playList */

  const keyOf = (b) => {
    /* keyed on the English label even when the page shows Persian (NV.origAttr returns the untranslated value) */
    if (!b.dataset.pkey) b.dataset.pkey = b.dataset.playSrc || (NV.origAttr ? NV.origAttr(b, "aria-label") : b.getAttribute("aria-label")) || (NV.origText ? NV.origText(b) : b.textContent).trim();
    return b.dataset.pkey;
  };
  const trackOf = (b) => b.dataset.playTrack || (b.classList.contains("pb") && b.closest("[data-id]") ? b.closest("[data-id]").dataset.id : "");
  function ownsPlayback(b) {
    const p = P(); if (!p || !p.cur) return false;
    const tid = trackOf(b);
    if (tid) return tid === p.cur;
    if (p.src && p.src === keyOf(b)) return true;
    const c = b.dataset.playCtx;
    return !!c && !!p.ctx && p.ctx.href === c;
  }
  const busyState = () => { const s = P() && P().state; return s === "loading" || s === "rendering"; };
  function paint(b) {
    const p = P(); if (!p) return;
    const on = ownsPlayback(b) && (p.isPlaying() || busyState());
    if (b._on === on && b.querySelector(":scope > .ppi")) return;
    b._on = on;
    const lab = keyOf(b);
    if (b.hasAttribute("aria-label")) b.setAttribute("aria-label", on ? lab.replace(/^Play\b/, "Pause") : lab);
    if (NV.ppSet) NV.ppSet(b, on);
  }
  /* coalesced into one microtask: new views are painted before their first frame (no ▶ flash), and it keeps
     working while a View Transition holds rendering (rAF can be deferred then) */
  let queued = false;
  function sync() { queued = false; document.querySelectorAll(SEL).forEach(paint); }
  const schedule = () => { if (!queued) { queued = true; queueMicrotask(sync); } };
  NV.playSync = sync;

  /* capture phase: runs before the button's own handler */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(SEL);
    if (!b || b.disabled) return;
    if (ownsPlayback(b)) { e.preventDefault(); e.stopImmediatePropagation(); P().toggle(); return; }
    pending = trackOf(b) ? null : { key: keyOf(b), at: Date.now() };
  }, true);

  /* remember which button (if any) started the current queue; a refill of the same context keeps it */
  function wrap() {
    const p = P();
    if (!p || !p.playList || p.playList._nvSync) return;
    const orig = p.playList;
    p.playList = function () {
      const prev = this.ctx, prevIds = this.ctxIds;
      const r = orig.apply(this, arguments);
      if (this.ctxIds !== prevIds) {
        const fresh = pending && Date.now() - pending.at < 2000;
        const same = prev && this.ctx && prev.label === this.ctx.label && prev.href === this.ctx.href;
        this.src = fresh ? pending.key : same ? this.src : null;
      }
      pending = null;
      schedule();
      return r;
    };
    p.playList._nvSync = true;
  }

  const hook = () => {
    if (!NV.bus || !NV.bus.on || !P()) return setTimeout(hook, 50);
    wrap();
    ["state", "track", "queue"].forEach((ev) => NV.bus.on(ev, schedule));
    const mo = new MutationObserver(schedule);
    ["main", "panel", "room"].forEach((id) => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, subtree: true }); });
    schedule();
  };
  hook();
})();
