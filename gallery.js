/* ============================================================
   TrueCut by VeloSafe — auto-playing style gallery
   Real photos from Unsplash (free to use under the Unsplash
   Licence), credited to each photographer. Captions describe the
   cut and hair type only: they are style inspiration, not TrueCut
   customers. Drop <div data-gallery></div> on a page and include
   gallery.css + gallery.js.
   ============================================================ */
(function () {
  "use strict";
  var PHOTOS = [
    ["1630827020718-3433092696e7", "Textured quiff, skin fade", "Wavy · with full beard", "Ahmad Ebadi"],
    ["1632765854612-9b02b6ec2b15", "Rounded afro", "Coily · 4C", "Good Faces"],
    ["1599407365109-d62ea7d81a42", "Long layers", "Straight · 1B", "Silas Hao"],
    ["1594254773847-9fce26e950bc", "Box braids, geometric parts", "Coily · protective style", "Alex Robinson"],
    ["1672857994550-154578be9f41", "Curly mop, bleached", "Curly · 3B", "Jas Rolyn"],
    ["1640301133543-41fe25ad6450", "Crew cut, high fade", "In the chair", "Mitchell Orr"],
    ["1796399133424-b2eaafdc996d", "Short bob, wispy bangs", "Straight · 1B", "Sou Jest"],
    ["1625536658395-2bd89a631e37", "Two-strand twists", "Coily · 4B", "Larry George II"],
    ["1674867688577-0ba3be4b7773", "Silver textured pixie", "Straight · 1C", "MohammadReza BaBaei"],
    ["1764592358977-a181a6e71af4", "Low fade, sharp line-up", "Coily · 4C", "Dwayne Joe"],
    ["1499557354967-2b2d8910bcca", "Textured bob, grey balayage", "Wavy · 2A", "Oladimeji Odunsi"],
    ["1522075469751-3a6694fb2f61", "Defined curls, full beard", "Curly · 3C", "César Rincón"],
    ["1606416132922-22ab37c1231e", "Long box braids", "Coily · protective style", "Tahiti Spears"],
    ["1599834562135-b6fc90e642ca", "Short textured quiff", "Straight · 1C", "Stephan Louis"],
    ["1664293282001-0363011a3cc9", "Shoulder-length coils", "Coily · 4A", "Good Faces"],
    ["1608877607386-8698047d65a9", "Blunt bob, full fringe", "Straight · 1A", "Dev Asangbam"],
    ["1593702275687-f8b402bf1fb5", "Skin fade, clipper work", "In the chair", "Michael DeMoya"],
    ["1519699047748-de8e457a634e", "Big voluminous curls", "Curly · 3C", "Jessica Felicio"],
    ["1774294067490-b7e2a5964cf5", "Mid-length, swept back", "Straight · 1B", "Syahmi Syahir"],
    ["1551493923-9a1b98921caa", "Locs", "Coily · 4C", "Romina Farías"],
    ["1531455812304-0f9f68b3957b", "Lilac pixie, short sides", "Straight · 1B", "TI NGUYEN"],
    ["1567894340315-735d7c361db0", "Curly top, taper", "Coily · in the chair", "Obi"],
    ["1658322558683-2524c9b62d04", "Blunt lob, copper ends", "Straight · 1A", "Dwi Agus Prasetiyo"],
    ["1568602471122-7832951cc4c5", "Loose mid-length curls", "Curly · 3A", "Christian Buehner"],
    ["1602580404246-225af00637ac", "Close-cropped natural", "Coily · 4C", "Divine Effiong"],
    ["1562004760-aceed7bb0fe3", "Undercut, side part", "Straight · 1B", "Hannah Skelly"],
    ["1770419252624-e14e9f9de640", "Long braids, honey highlights", "Coily · protective style", "Dwayne Joe"],
    ["1606855446159-a1cd01019f18", "Bleached buzz cut", "Straight · 1C", "Braxton Apana"],
    ["1544535379-b81233c1a64e", "Curly fro, worn forward", "Curly · 3C", "Gift Habeshaw"],
    ["1519362909365-f8591adb630e", "Platinum side-swept pixie", "Wavy · 2A", "Alex Perez"],
    ["1768742466927-42153b867e8b", "Tousled quiff", "Wavy · 2B", "Bob Seppala"]
  ];

  function src(id, w) {
    return "https://images.unsplash.com/photo-" + id + "?w=" + w + "&h=" + Math.round(w * 1.25) +
      "&fit=crop&crop=faces,edges&q=70&auto=format";
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function card(p, hidden) {
    return '<figure class="tcg-card"' + (hidden ? ' aria-hidden="true"' : "") + '>' +
      '<img src="' + src(p[0], 360) + '" srcset="' + src(p[0], 360) + ' 360w, ' + src(p[0], 540) + ' 540w" sizes="(max-width: 640px) 46vw, 260px" ' +
      'alt="' + (hidden ? "" : esc(p[1] + ", " + p[2].toLowerCase())) + '" loading="lazy" decoding="async" width="360" height="450">' +
      '<figcaption><b>' + esc(p[1]) + '</b><span>' + esc(p[2]) + '</span>' +
      '<small>Photo: ' + esc(p[3]) + ' / Unsplash</small></figcaption></figure>';
  }
  function row(list, reverse) {
    // Each row holds its photos twice so the loop is seamless; the copy is hidden from screen readers.
    var a = list.map(function (p) { return card(p, false); }).join("");
    var b = list.map(function (p) { return card(p, true); }).join("");
    return '<div class="tcg-row' + (reverse ? " tcg-rev" : "") + '"><div class="tcg-track">' + a + b + "</div></div>";
  }

  function mount(el) {
    var half = Math.ceil(PHOTOS.length / 2);
    var r1 = PHOTOS.slice(0, half), r2 = PHOTOS.slice(half);
    var compact = el.hasAttribute("data-gallery-compact");
    el.classList.add("tcg");
    el.innerHTML =
      '<div class="tcg-rows" role="region" aria-label="Haircut styles from around the world, ' + PHOTOS.length + ' photos">' +
      row(r1, false) + (compact ? "" : row(r2, true)) + "</div>" +
      '<div class="tcg-bar"><button type="button" class="tcg-toggle" aria-pressed="false">Pause</button>' +
      '<p class="tcg-note">' + PHOTOS.length + ' real cuts, every hair type. Style inspiration by photographers on ' +
      '<a href="https://unsplash.com/?utm_source=truecut&amp;utm_medium=referral" target="_blank" rel="noopener noreferrer">Unsplash</a>, not TrueCut customers.</p></div>';
    var btn = el.querySelector(".tcg-toggle");
    btn.addEventListener("click", function () {
      var paused = el.classList.toggle("tcg-paused");
      btn.setAttribute("aria-pressed", String(paused));
      btn.textContent = paused ? "Play" : "Pause";
    });
    // Stop the motion while the gallery is off-screen, to save battery.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { el.classList.toggle("tcg-offscreen", !e.isIntersecting); });
      }).observe(el);
    }
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll("[data-gallery]"), mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
