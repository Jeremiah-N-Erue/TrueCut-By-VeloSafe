/* TrueCut — interactions */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- year ---------- */
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- nav scrolled state ---------- */
  const nav = $("#nav");
  const onScrollNav = () => nav.classList.toggle("scrolled", window.scrollY > 24);
  onScrollNav();
  window.addEventListener("scroll", onScrollNav, { passive: true });

  /* ---------- scroll progress ---------- */
  const progress = $("#progress");
  const onScrollProgress = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = max > 0 ? `${(window.scrollY / max) * 100}%` : "0%";
  };
  onScrollProgress();
  window.addEventListener("scroll", onScrollProgress, { passive: true });
  window.addEventListener("resize", onScrollProgress);

  /* ---------- mobile nav ---------- */
  const toggle = $("#navToggle");
  const links = $("#navLinks");
  const setMenu = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    links.classList.toggle("open", open);
  };
  toggle.addEventListener("click", () => setMenu(toggle.getAttribute("aria-expanded") !== "true"));
  $$("a", links).forEach((a) => a.addEventListener("click", () => setMenu(false)));
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

  /* ---------- reveal on scroll ---------- */
  if ("IntersectionObserver" in window && !reduceMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    $$(".reveal").forEach((el) => io.observe(el));
  } else {
    $$(".reveal").forEach((el) => el.classList.add("in"));
  }

  /* ---------- hero phone pointer tilt ---------- */
  const visual = $("#heroVisual");
  const phone = $("#phone");
  if (visual && phone && !reduceMotion && window.matchMedia("(hover:hover) and (pointer:fine)").matches) {
    const MAX = 7;
    visual.addEventListener("pointermove", (e) => {
      const r = visual.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      phone.style.transform = `perspective(1100px) rotateY(${x * MAX}deg) rotateX(${-y * MAX}deg)`;
      phone.style.transition = "transform .18s ease-out";
    });
    visual.addEventListener("pointerleave", () => {
      phone.style.transition = "transform .7s cubic-bezier(.22,.61,.24,1)";
      phone.style.transform = "perspective(1100px) rotateY(0deg) rotateX(0deg)";
    });
  }

  /* ---------- pseudo-QR generator (decorative, deterministic) ---------- */
  const drawQR = (host) => {
    const seed = parseInt(host.dataset.seed || "7", 10) || 7;
    let s = seed * 48271 + 11;
    const rnd = () => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s / 2147483648;
    };
    const N = 21;
    const SVG_NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${N} ${N}`);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("aria-hidden", "true");

    const rect = (x, y, w, h) => {
      const r = document.createElementNS(SVG_NS, "rect");
      r.setAttribute("x", x); r.setAttribute("y", y);
      r.setAttribute("width", w); r.setAttribute("height", h);
      r.setAttribute("fill", "currentColor");
      svg.appendChild(r);
    };

    // finder patterns
    const finder = (ox, oy) => {
      rect(ox, oy, 7, 7);
      const hole = document.createElementNS(SVG_NS, "rect");
      hole.setAttribute("x", ox + 1); hole.setAttribute("y", oy + 1);
      hole.setAttribute("width", 5); hole.setAttribute("height", 5);
      hole.setAttribute("fill", "var(--paper, #efe8da)");
      hole.setAttribute("fill-opacity", "0");
      hole.setAttribute("stroke", "currentColor");
      hole.setAttribute("stroke-width", "1");
      svg.appendChild(hole);
      rect(ox + 2, oy + 2, 3, 3);
    };
    finder(0, 0); finder(N - 7, 0); finder(0, N - 7);

    // timing patterns
    for (let i = 8; i < N - 8; i++) {
      if (i % 2 === 0) { rect(i, 6, 1, 1); rect(6, i, 1, 1); }
    }

    // data modules
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const inFinder =
          (x < 8 && y < 8) ||
          (x >= N - 8 && y < 8) ||
          (x < 8 && y >= N - 8);
        if (inFinder || (x === 6) || (y === 6)) continue;
        if (rnd() > 0.52) rect(x, y, 1, 1);
      }
    }
    host.appendChild(svg);
  };
  $$("[data-qr]").forEach(drawQR);

  /* ---------- waitlist ---------- */
  const form = $("#waitlist");
  const ok = $("#waitlistOk");
  const fine = $("#waitlistFine");
  const KEY = "truecut:waitlist";

  const showSuccess = () => {
    if (!form) return;
    form.hidden = true;
    if (fine) fine.hidden = true;
    ok.hidden = false;
  };

  try { if (localStorage.getItem(KEY)) showSuccess(); } catch (_) { /* private mode */ }

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#email");
      const value = (input.value || "").trim();
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
      if (!valid) {
        input.style.outline = "1px solid var(--accent)";
        input.style.borderRadius = "999px";
        input.focus();
        input.setAttribute("aria-invalid", "true");
        return;
      }
      try { localStorage.setItem(KEY, value); } catch (_) { /* no-op */ }
      ok.querySelector("span").textContent =
        `We’ll email ${value} the moment your invite is ready — anywhere in the world.`;
      showSuccess();
    });
    $("#email").addEventListener("input", (e) => {
      e.target.style.outline = "none";
      e.target.removeAttribute("aria-invalid");
    });
  }

  /* ---------- current year ---------- */
  const yr = $("#year");
  if (yr) yr.textContent = String(new Date().getFullYear());
})();
