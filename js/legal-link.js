/* NAVA public legal/contact entry point.
   This small progressive enhancement adds a discoverable link to the public legal page
   without coupling the player bundle to any ad network or changing playback behaviour. */
(function () {
  "use strict";
  function addLink() {
    var scroller = document.getElementById("scroller");
    if (!scroller) return;
    var prose = scroller.querySelector(".view .prose");
    if (!prose || prose.querySelector("[data-nava-legal-link]")) return;
    var eyebrow = prose.querySelector(".eyebrow");
    if (!eyebrow || !/about/i.test(eyebrow.textContent || "")) return;

    var section = document.createElement("section");
    section.className = "sec";
    section.setAttribute("data-nava-legal-link", "true");
    var head = document.createElement("div");
    head.className = "sec-head";
    var title = document.createElement("h2");
    title.textContent = "Legal, privacy & contact / قوانین، حریم خصوصی و تماس";
    head.appendChild(title);
    var note = document.createElement("p");
    note.className = "note";
    note.textContent = "Read NAVA's privacy notice, terms of use, music licensing information and public contact details. / سیاست حریم خصوصی، شرایط استفاده، اطلاعات مجوز موسیقی و راه‌های ارتباط با نوا.";
    var link = document.createElement("a");
    link.className = "btn btn-sm";
    link.href = "legal.html";
    link.textContent = "Open legal & contact page / مشاهده صفحه حقوقی و تماس";
    section.append(head, note, link);

    var firstHeading = [...prose.querySelectorAll("h2")].find(function (node) {
      return /research brief/i.test(node.textContent || "");
    });
    if (firstHeading) firstHeading.parentNode.insertBefore(section, firstHeading);
    else prose.appendChild(section);
  }

  var root = document.getElementById("scroller");
  if (root && window.MutationObserver) {
    var observer = new MutationObserver(function () { addLink(); });
    observer.observe(root, { childList: true, subtree: true });
  }
  if (window.NV && NV.bus && NV.bus.on) NV.bus.on("route", function () { addLink(); });
  addLink();
})();
