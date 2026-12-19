/* ============================================================
   TrueCut — style library UI
   Wires the universal style engine to the page:
   search, texture + category filters, spec-sheet modal,
   custom spec builder, deep links and print.
   ============================================================ */
(function () {
  "use strict";

  var data = window.TRUECUT_STYLES;
  if (!data || !window.TrueCutEngine) {
    console.warn("TrueCut: style library data or engine missing — library section stays hidden.");
    var section = document.getElementById("library");
    if (section) section.hidden = true;
    return;
  }

  var engine = window.TrueCutEngine.createEngine(data);
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  var el = {
    form: $("#libSearchForm"),
    query: $("#libQuery"),
    textureChips: $("#libTextureChips"),
    catChips: $("#libCatChips"),
    count: $("#libCount"),
    grid: $("#libGrid"),
    empty: $("#libEmpty"),
    emptyTitle: $("#libEmptyTitle"),
    emptyText: $("#libEmptyText"),
    emptyCustom: $("#libEmptyCustom"),
    emptyReset: $("#libEmptyReset"),
    total: $("#libTotal"),
    customOpen: $("#libCustomOpen"),
    specModal: $("#specModal"),
    specTitle: $("#specModalTitle"),
    specKicker: $("#specModalKicker"),
    specBody: $("#specModalBody"),
    specPrint: $("#specPrint"),
    specCopy: $("#specCopy"),
    specShare: $("#specShare"),
    customModal: $("#customModal"),
    customForm: $("#customForm"),
    cfName: $("#cfName"),
    cfCategory: $("#cfCategory"),
    cfFade: $("#cfFade"),
    cfNotes: $("#cfNotes")
  };

  var ZONE_FIELDS = { top: "#cfTop", sides: "#cfSides", back: "#cfBack", nape: "#cfNape", fringe: "#cfFringe", crown: "#cfCrown" };

  var state = { query: "", texture: "", category: "" };
  var activeSheet = null;
  var lastFocus = null;

  /* ---------------------------------------------------------------- chips */
  function buildCatChips() {
    if (!el.catChips) return;
    engine.categories.forEach(function (cat) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.cat = cat.key;
      b.setAttribute("aria-pressed", "false");
      b.textContent = cat.label + " · " + cat.count;
      el.catChips.appendChild(b);
    });
  }

  function bindChips() {
    if (el.textureChips) {
      el.textureChips.addEventListener("click", function (e) {
        var btn = e.target.closest(".chip");
        if (!btn) return;
        state.texture = btn.dataset.texture || "";
        $$(".chip", el.textureChips).forEach(function (c) {
          var on = c === btn;
          c.classList.toggle("is-on", on);
          c.setAttribute("aria-pressed", String(on));
        });
        render();
      });
    }
    if (el.catChips) {
      el.catChips.addEventListener("click", function (e) {
        var btn = e.target.closest(".chip");
        if (!btn) return;
        state.category = btn.dataset.cat || "";
        $$(".chip", el.catChips).forEach(function (c) {
          var on = c === btn;
          c.classList.toggle("is-on", on);
          c.setAttribute("aria-pressed", String(on));
        });
        render();
      });
    }
  }

  /* ---------------------------------------------------------------- card */
  function textureRange(style) {
    var t = style.suitable_textures;
    return t.length > 1 ? t[0] + "–" + t[t.length - 1] : t[0];
  }

  function card(style, meta) {
    var li = document.createElement("li");
    li.className = "lib-card";
    var scoreBlock = meta.score != null
      ? '<div class="lib-score"><b>' + meta.score + '</b><span>' + (meta.scoreLabel || "MATCH") + '</span></div>'
      : "";
    var reasons = "";
    if (meta.reasons && meta.reasons.length) {
      reasons = '<ul class="lib-reasons">' + meta.reasons.slice(0, 3).map(function (r) {
        return "<li>" + escapeHtml(r) + "</li>";
      }).join("") + "</ul>";
    }
    var visual = window.TrueCutVisual ? '<div class="lib-visual">' + window.TrueCutVisual.media(style, { labels: false, sizes: "(max-width: 640px) 92vw, 360px" }) + "</div>" : "";
    li.innerHTML = visual +
      '<div class="lib-card-top"><div><h3>' + escapeHtml(style.name) + "</h3>" +
      '<span class="lib-cat">' + escapeHtml(style.category_label) + " · " + style.gender_presentation.toUpperCase() + "</span></div>" +
      scoreBlock + "</div>" +
      '<p class="lib-desc">' + escapeHtml(style.consumer_description) + "</p>" +
      '<div class="lib-meta">' +
      "<span>" + escapeHtml(textureRange(style)) + " HAIR</span>" +
      "<span>MIN " + style.minimum_length_cm.top + " CM TOP</span>" +
      "<span>EVERY " + style.maintenance_interval_weeks + " WKS</span>" +
      "<span>TRY-ON: " + style.try_on_feasibility.status.toUpperCase() + "</span>" +
      "</div>" + reasons +
      '<div class="lib-card-foot"><button type="button" class="lib-open" data-style="' + style.id + '">Open spec sheet ' +
      '<svg class="i" aria-hidden="true" style="width:11px;height:11px"><use href="#i-arrow"/></svg></button>' +
      '<span class="lib-tryon">' + style.tools.slice(0, 2).join(" + ").toUpperCase() + "</span></div>";
    return li;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------------------------------------------------------------- render */
  function matchesFilters(style) {
    if (state.category && style.category !== state.category) return false;
    if (state.texture) {
      var groupOk = style.texture_groups.indexOf(state.texture) !== -1;
      if (!groupOk) return false;
    }
    return true;
  }

  function render() {
    if (!el.grid) return;
    el.grid.innerHTML = "";
    var shown = 0, label = "";

    if (state.query) {
      var res = engine.search(state.query, { limit: 24 });
      if (res.type === "fallback") {
        // nothing in the library: nearest category + custom spec builder
        var fb = res.fallback;
        el.empty.hidden = false;
        el.emptyTitle.textContent = "“" + state.query + "” is not in the library yet";
        el.emptyText.textContent = "Nearest category: " + fb.categoryLabel +
          ". Start there and set each zone by hand — any cut can still produce a spec sheet.";
        el.emptyCustom.dataset.template = fb.templateId || "";
        el.emptyCustom.dataset.category = fb.category || "";
        res.results.filter(function (r) { return matchesFilters(r.style); }).forEach(function (r) {
          el.grid.appendChild(card(r.style, { score: r.score, scoreLabel: "NEAREST", reasons: [] }));
          shown++;
        });
        label = shown + (shown === 1 ? " nearest match" : " nearest matches") + " for “" + state.query + "”";
      } else {
        el.empty.hidden = true;
        res.results.forEach(function (r) {
          if (!matchesFilters(r.style)) return;
          el.grid.appendChild(card(r.style, { score: r.score, scoreLabel: "MATCH", reasons: [] }));
          shown++;
        });
        label = shown + (shown === 1 ? " style" : " styles") + " for “" + state.query + "”";
        if (!shown) {
          el.empty.hidden = false;
          el.emptyTitle.textContent = "No styles match those filters";
          el.emptyText.textContent = "Try a different texture or clear the filters — the search itself did find “" + state.query + "”.";
          el.emptyCustom.dataset.template = res.results.length ? res.results[0].style.id : "";
        }
      }
    } else {
      el.empty.hidden = true;
      var list = engine.styles.filter(matchesFilters).sort(function (a, b) {
        if (state.category) return a.name.localeCompare(b.name);
        return a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
      });
      list.forEach(function (style) {
        el.grid.appendChild(card(style, { score: null }));
        shown++;
      });
      label = shown + (shown === 1 ? " style" : " styles") +
        (state.texture ? " for " + state.texture + " hair" : "") +
        (state.category ? " in " + (el.catChips.querySelector('[data-cat="' + state.category + '"]') || {}).textContent.split(" · ")[0] : "");
      if (!shown) {
        el.empty.hidden = false;
        el.emptyTitle.textContent = "No styles in that combination";
        el.emptyText.textContent = "Clear a filter, or build a custom spec for the cut you want.";
        el.emptyCustom.dataset.template = "";
      }
    }

    el.count.textContent = label;
    if (el.total) el.total.textContent = String(engine.styles.length);
  }

  /* ---------------------------------------------------------------- spec modal */
  function openModal(modal) {
    if (!modal) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    modal.removeAttribute("aria-hidden");
    document.body.style.overflow = "hidden";
    var focusable = modal.querySelector("button, [href], input, select, textarea");
    if (focusable) focusable.focus();
    document.addEventListener("keydown", onModalKeydown);
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onModalKeydown);
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function onModalKeydown(e) {
    if (e.key === "Escape") {
      var open = $$(".modal:not([hidden])");
      open.forEach(closeModal);
      return;
    }
    if (e.key !== "Tab") return;
    var modal = $(".modal:not([hidden])");
    if (!modal) return;
    var f = $$('button, [href], input:not([type="hidden"]), select, textarea', modal)
      .filter(function (n) { return n.offsetParent !== null && !n.disabled; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function showSheet(style, opts) {
    var sheet = engine.specSheet(style, opts || {});
    activeSheet = { style: style, sheet: sheet };
    el.specKicker.textContent = style.custom ? "CUSTOM SPEC SHEET" : "STYLIST SPEC SHEET";
    el.specTitle.textContent = style.name;
    el.specBody.innerHTML = sheet.html;
    el.specCopy.textContent = "Copy link";
    el.specShare.hidden = !(navigator.share);
    openModal(el.specModal);
    if (history.replaceState) history.replaceState(null, "", "#s=" + style.id);
  }

  function copyLink() {
    if (!activeSheet) return;
    var base = location.href.split("#")[0];
    var url = base + "#s=" + activeSheet.style.id;
    var done = function () {
      el.specCopy.textContent = "Link copied ✓";
      setTimeout(function () { el.specCopy.textContent = "Copy link"; }, 2200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { legacyCopy(url, done); });
    } else legacyCopy(url, done);
  }

  function legacyCopy(text, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      done();
    } catch (err) {
      el.specCopy.textContent = "Copy failed";
      setTimeout(function () { el.specCopy.textContent = "Copy link"; }, 2200);
    }
  }

  function shareSheet() {
    if (!activeSheet) return;
    var base = location.href.split("#")[0];
    var payload = {
      title: "TrueCut spec — " + activeSheet.style.name,
      text: activeSheet.style.name + " · " + activeSheet.style.consumer_description,
      url: base + "#s=" + activeSheet.style.id
    };
    if (navigator.share) navigator.share(payload).catch(function () { /* dismissed */ });
    else copyLink();
  }

  /* ---------------------------------------------------------------- custom spec */
  function readCustom() {
    if (!el.customForm) return null;
    var guard = {};
    Object.keys(ZONE_FIELDS).forEach(function (zone) {
      var input = $(ZONE_FIELDS[zone]);
      guard[zone] = input ? Math.max(0, parseFloat(input.value) || 0) : 0;
    });
    return engine.customSpec({
      name: el.cfName.value || "Custom cut",
      category: el.cfCategory.value,
      fade_type: el.cfFade.value,
      guard_mm: guard,
      barber_notes: el.cfNotes.value || undefined
    });
  }

  function openCustom(templateId, category) {
    if (!el.customModal) return;
    if (templateId && engine.byId[templateId]) {
      var t = engine.byId[templateId];
      el.cfName.value = "";
      el.cfCategory.value = t.category;
      el.cfFade.value = t.spec.fade_type;
      Object.keys(ZONE_FIELDS).forEach(function (z) {
        var input = $(ZONE_FIELDS[z]);
        if (input) input.value = t.spec.guard_mm[z];
      });
      el.customForm.dataset.template = t.id;
    } else {
      el.customForm.dataset.template = "";
      if (category) el.cfCategory.value = category;
    }
    openModal(el.customModal);
    if (el.cfName) el.cfName.focus();
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    buildCatChips();
    bindChips();

    if (el.form) {
      el.form.addEventListener("submit", function (e) {
        e.preventDefault();
        state.query = el.query.value.trim();
        render();
      });
    }
    if (el.query) {
      var timer = null;
      el.query.addEventListener("input", function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          state.query = el.query.value.trim();
          render();
        }, 160);
      });
    }

    if (el.grid) {
      el.grid.addEventListener("click", function (e) {
        var btn = e.target.closest(".lib-open");
        if (!btn) return;
        var style = engine.byId[btn.dataset.style];
        if (style) showSheet(style);
      });
    }

    if (el.emptyReset) {
      el.emptyReset.addEventListener("click", function () {
        state = { query: "", texture: "", category: "" };
        el.query.value = "";
        $$(".chip").forEach(function (c, i) {
          var on = i === 0 || c.dataset.texture === "" || c.dataset.cat === "";
          c.classList.toggle("is-on", on);
          c.setAttribute("aria-pressed", String(on));
        });
        render();
      });
    }
    if (el.emptyCustom) {
      el.emptyCustom.addEventListener("click", function () {
        openCustom(el.emptyCustom.dataset.template, el.emptyCustom.dataset.category);
      });
    }
    if (el.customOpen) {
      el.customOpen.addEventListener("click", function () { openCustom(); });
    }

    if (el.customForm) {
      el.customForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var custom = readCustom();
        if (!custom) return;
        closeModal(el.customModal);
        showSheet(custom, { number: "TC-CUSTOM" });
      });
    }

    $$("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        closeModal(btn.closest(".modal"));
        if (history.replaceState) history.replaceState(null, "", location.pathname + location.search);
      });
    });

    if (el.specPrint) {
      el.specPrint.addEventListener("click", function () {
        window.print();
      });
    }
    if (el.specCopy) el.specCopy.addEventListener("click", copyLink);
    if (el.specShare) el.specShare.addEventListener("click", shareSheet);

    // category options for the custom builder
    if (el.cfCategory) {
      engine.categories.forEach(function (c) {
        var opt = document.createElement("option");
        opt.value = c.key;
        opt.textContent = c.label;
        el.cfCategory.appendChild(opt);
      });
    }

    render();

    // deep link: #s=<style id>
    var m = /(?:^|[#&])s=([a-z0-9-]+)/i.exec(location.hash || "");
    if (m && engine.byId[m[1]]) showSheet(engine.byId[m[1]]);
    // the style reel and other pages link to #s=<id>: open the sheet when the hash changes too
    window.addEventListener("hashchange", function () {
      var h = /(?:^|[#&])s=([a-z0-9-]+)/i.exec(location.hash || "");
      if (h && engine.byId[h[1]]) showSheet(engine.byId[h[1]]);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
