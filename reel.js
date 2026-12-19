/* ============================================================
   TrueCut by VeloSafe — Style reel
   Auto-plays through all 140 styles: a spotlight (real photo where
   verified, otherwise the spec-drawn profile), the key spec, and a
   filmstrip of every style. Pauses on hover, focus or tap; respects
   reduced motion. Mount: <div data-reel></div>
   Needs data/styles.js and stylevis.js.
   ============================================================ */
(function () {
  "use strict";
  var DATA = window.TRUECUT_STYLES, VIS = window.TrueCutVisual;
  if (!DATA || !VIS) return;
  var ALL = DATA.styles.slice();
  var GROUP_LABEL = { "": "All", straight: "Straight", wavy: "Wavy", curly: "Curly", coily: "Coily" };
  var INTERVAL = 2600;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pad(n) { return (n < 10 ? "00" : n < 100 ? "0" : "") + n; }
  function guard(style, z) {
    var g = (style.spec.guard_numbers || {})[z] || {};
    var mm = style.spec.guard_mm[z];
    var label = mm >= 100 ? (mm / 10).toFixed(0) + " cm" : mm + " mm";
    var num = g.us && g.us !== "scissor over comb" ? g.us + " / " + g.uk : "scissor";
    return label + " · " + num;
  }
  function textures(style) {
    var t = style.suitable_textures;
    return t.length > 1 ? t[0] + "–" + t[t.length - 1] : t[0];
  }

  function mount(el) {
    var specBase = el.getAttribute("data-reel-spec") || "#s=";
    var list = ALL.slice(), idx = 0, timer = null, playing = !reduce, hoverPause = false;

    el.classList.add("reel");
    el.innerHTML =
      '<div class="reel-main">' +
        '<div class="reel-stage" aria-hidden="true"><div class="reel-media"></div><div class="reel-progress"><span></span></div></div>' +
        '<div class="reel-info" aria-live="polite">' +
          '<p class="reel-count"><span class="reel-n">001</span> / <span class="reel-total">' + pad(list.length) + '</span><span class="reel-cat"></span></p>' +
          '<h3 class="reel-name"></h3>' +
          '<p class="reel-desc"></p>' +
          '<dl class="reel-spec"></dl>' +
          '<div class="reel-cta"><a class="reel-btn reel-btn-primary reel-open" href="#">Open spec sheet</a><a class="reel-btn" href="try.html">Find my match</a></div>' +
        '</div>' +
      '</div>' +
      '<div class="reel-controls">' +
        '<div class="reel-nav">' +
          '<button type="button" class="reel-icon reel-prev" aria-label="Previous style"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>' +
          '<button type="button" class="reel-icon reel-play" aria-label="Pause the reel"><svg viewBox="0 0 24 24" aria-hidden="true" class="i-pause"><path d="M9 6v12M15 6v12"/></svg><svg viewBox="0 0 24 24" aria-hidden="true" class="i-play"><path d="M8 5l11 7-11 7z"/></svg></button>' +
          '<button type="button" class="reel-icon reel-next" aria-label="Next style"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>' +
        '</div>' +
        '<div class="reel-filters" role="group" aria-label="Show styles for">' +
          Object.keys(GROUP_LABEL).map(function (k) {
            return '<button type="button" class="reel-chip" data-group="' + k + '" aria-pressed="' + (k === "") + '">' + GROUP_LABEL[k] + '</button>';
          }).join("") +
        '</div>' +
      '</div>' +
      '<div class="reel-strip" role="list" aria-label="All styles in the reel"></div>';

    var stage = el.querySelector(".reel-media");
    var bar = el.querySelector(".reel-progress span");
    var strip = el.querySelector(".reel-strip");
    var playBtn = el.querySelector(".reel-play");

    function buildStrip() {
      strip.innerHTML = list.map(function (s, i) {
        return '<button type="button" class="reel-thumb" role="listitem" data-i="' + i + '" aria-label="' + esc(s.name) + '">' +
          '<span class="reel-thumb-media" data-id="' + esc(s.id) + '"></span><span class="reel-thumb-name">' + esc(s.name) + '</span></button>';
      }).join("");
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) {
            if (!e.isIntersecting) return;
            fillThumb(e.target); io.unobserve(e.target);
          });
        }, { root: strip, rootMargin: "0px 400px" });
        Array.prototype.forEach.call(strip.querySelectorAll(".reel-thumb-media"), function (t) { io.observe(t); });
      } else {
        Array.prototype.forEach.call(strip.querySelectorAll(".reel-thumb-media"), fillThumb);
      }
    }
    function fillThumb(t) {
      var s = DATA.styles.filter(function (x) { return x.id === t.getAttribute("data-id"); })[0];
      if (s && !t.firstChild) t.innerHTML = VIS.media(s, { labels: false, sizes: "120px" });
    }

    function render(animate) {
      var s = list[idx];
      if (!s) return;
      var next = document.createElement("div");
      next.className = "reel-frame";
      next.innerHTML = VIS.media(s, { eager: true, sizes: "(max-width: 760px) 90vw, 440px" });
      stage.appendChild(next);
      requestAnimationFrame(function () { next.classList.add("in"); });
      var old = stage.querySelectorAll(".reel-frame");
      if (old.length > 2) old[0].parentNode.removeChild(old[0]);
      setTimeout(function () {
        var frames = stage.querySelectorAll(".reel-frame");
        for (var k = 0; k < frames.length - 1; k++) frames[k].classList.add("out");
      }, 30);

      el.querySelector(".reel-n").textContent = pad(idx + 1);
      el.querySelector(".reel-total").textContent = pad(list.length);
      el.querySelector(".reel-cat").textContent = s.category_label;
      el.querySelector(".reel-name").textContent = s.name;
      el.querySelector(".reel-desc").textContent = s.consumer_description;
      var fade = s.spec.fade_type && s.spec.fade_type !== "none" ? s.spec.fade_type.charAt(0).toUpperCase() + s.spec.fade_type.slice(1) + " fade" : "No fade";
      el.querySelector(".reel-spec").innerHTML =
        "<div><dt>Top</dt><dd>" + esc(guard(s, "top")) + "</dd></div>" +
        "<div><dt>Sides</dt><dd>" + esc(guard(s, "sides")) + "</dd></div>" +
        "<div><dt>Fade</dt><dd>" + esc(fade) + "</dd></div>" +
        "<div><dt>Hair</dt><dd>" + esc(textures(s)) + "</dd></div>" +
        "<div><dt>Re-trim</dt><dd>Every " + s.maintenance_interval_weeks + " weeks</dd></div>" +
        "<div><dt>Try-on</dt><dd>" + esc(s.try_on_feasibility.status.charAt(0).toUpperCase() + s.try_on_feasibility.status.slice(1)) + "</dd></div>";
      el.querySelector(".reel-open").setAttribute("href", specBase + s.id);

      Array.prototype.forEach.call(strip.querySelectorAll(".reel-thumb"), function (b) {
        var on = Number(b.getAttribute("data-i")) === idx;
        b.classList.toggle("on", on);
        if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
        if (on) {
          var left = b.offsetLeft - strip.clientWidth / 2 + b.clientWidth / 2;
          strip.scrollTo({ left: left, behavior: animate && !reduce ? "smooth" : "auto" });
        }
      });
      // warm the next photo
      var n = list[(idx + 1) % list.length], p = n && VIS.photo(n);
      if (p) { var im = new Image(); im.src = p.url; }
      restartBar();
    }

    function restartBar() {
      bar.style.transition = "none";
      bar.style.transform = "scaleX(0)";
      if (!playing || hoverPause) return;
      void bar.offsetWidth;
      bar.style.transition = "transform " + INTERVAL + "ms linear";
      bar.style.transform = "scaleX(1)";
    }
    function schedule() {
      clearTimeout(timer);
      if (playing && !hoverPause && !el.classList.contains("reel-off")) {
        timer = setTimeout(function () { go(idx + 1, true); }, INTERVAL);
      }
    }
    function go(i, animate) {
      idx = (i + list.length) % list.length;
      render(animate);
      schedule();
    }
    function setPlaying(p) {
      playing = p;
      el.classList.toggle("reel-paused", !p);
      playBtn.setAttribute("aria-label", p ? "Pause the reel" : "Play the reel");
      restartBar(); schedule();
    }

    el.querySelector(".reel-prev").addEventListener("click", function () { go(idx - 1, true); });
    el.querySelector(".reel-next").addEventListener("click", function () { go(idx + 1, true); });
    playBtn.addEventListener("click", function () { setPlaying(!playing); });
    strip.addEventListener("click", function (e) {
      var b = e.target.closest(".reel-thumb");
      if (!b) return;
      go(Number(b.getAttribute("data-i")), true);
      setPlaying(false);
    });
    Array.prototype.forEach.call(el.querySelectorAll(".reel-chip"), function (c) {
      c.addEventListener("click", function () {
        var g = c.getAttribute("data-group");
        Array.prototype.forEach.call(el.querySelectorAll(".reel-chip"), function (x) { x.setAttribute("aria-pressed", String(x === c)); });
        list = g ? ALL.filter(function (s) { return s.texture_groups.indexOf(g) !== -1; }) : ALL.slice();
        idx = 0; buildStrip(); render(false); schedule();
      });
    });
    var main = el.querySelector(".reel-main");
    main.addEventListener("mouseenter", function () { hoverPause = true; restartBar(); schedule(); });
    main.addEventListener("mouseleave", function () { hoverPause = false; restartBar(); schedule(); });
    el.addEventListener("focusin", function () { hoverPause = true; restartBar(); schedule(); });
    el.addEventListener("focusout", function (e) { if (!el.contains(e.relatedTarget)) { hoverPause = false; restartBar(); schedule(); } });
    el.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { go(idx + 1, true); e.preventDefault(); }
      if (e.key === "ArrowLeft") { go(idx - 1, true); e.preventDefault(); }
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { el.classList.toggle("reel-off", !e.isIntersecting); schedule(); });
      }, { threshold: 0.2 }).observe(el);
    }

    buildStrip();
    setPlaying(playing);
    render(false);
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll("[data-reel]"), mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
