/* ============================================================
   TrueCut — universal style engine
   ------------------------------------------------------------
   Pure JavaScript, no dependencies. Works in the browser
   (window.TrueCutEngine) and in Node (module.exports).

   Contract
   --------
   createEngine(library)            -> engine
   engine.search(query, opts)       -> resolution (exact / alias / partial / fuzzy / fallback)
   engine.recommend(prefs)          -> compatible styles, match score, reasons, growth weeks
   engine.specSheet(style, opts)    -> printable + shareable spec sheet (HTML + plain text)
   engine.customSpec(input)         -> a spec for any haircut that is not in the library
   engine.guardLabel(mm)            -> US + UK guard number for a millimetre length

   Rules baked in
   --------------
   * Texture is a hard filter. A style is never recommended for a texture it
     does not list, and the blocking reason is always returned to the UI.
   * Search resolves any typed name through ids, names and aliases, then
     fuzzy matching, then a nearest-category fallback with a custom spec.
   * Growth is estimated at 0.29 cm per week (1.25 cm per month) and is
     guidance, not a promise.
   ============================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TrueCutEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var ZONES = ["top", "sides", "back", "nape", "fringe", "crown"];
  var ZONE_LABEL = { top: "TOP", sides: "SIDES", back: "BACK", nape: "NAPE", fringe: "FRINGE", crown: "CROWN" };
  var GROUPS = ["straight", "wavy", "curly", "coily"];
  var GROWTH_CM_PER_WEEK = 0.29;
  var ANGLE_ORDER = ["front", "left", "right", "back", "top"];

  /* US = 1/8" step clipper guards. UK = metric grades as sold in the UK/EU. */
  var US_GUARDS = [[0.8, "#0"], [1.5, "#0.5"], [3, "#1"], [5, "#1.5"], [6, "#2"], [10, "#3"],
  [13, "#4"], [16, "#5"], [19, "#6"], [22, "#7"], [25, "#8"]];
  var UK_GUARDS = [[0.8, "Grade 0"], [1.5, "Grade 0.5"], [3, "Grade 1"], [4.8, "Grade 1.5"], [6, "Grade 2"],
  [9.5, "Grade 3"], [13, "Grade 4"], [16, "Grade 5"], [19, "Grade 6"], [22, "Grade 7"], [25, "Grade 8"]];

  /* ---------------------------------------------------------------- text utils */
  function normalise(input) {
    return String(input == null ? "" : input)
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/-+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokens(input) { return normalise(input).split(" ").filter(Boolean); }

  /* Damerau-Levenshtein (optimal string alignment) — handles swapped letters,
     the most common typing error in style names ("brzids", "pompador"). */
  function distance(a, b) {
    a = String(a); b = String(b);
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev2 = [], prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
          cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
        }
      }
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }

  function similarity(a, b) {
    a = normalise(a); b = normalise(b);
    var max = Math.max(a.length, b.length);
    return max === 0 ? 1 : 1 - distance(a, b) / max;
  }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function titleCase(str) {
    return String(str).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
  }

  /* ---------------------------------------------------------------- guards */
  function nearest(table, mm) {
    var best = table[0];
    for (var i = 1; i < table.length; i++) {
      if (Math.abs(table[i][0] - mm) < Math.abs(best[0] - mm)) best = table[i];
    }
    return best;
  }

  function guardLabel(mm) {
    mm = Number(mm);
    if (isNaN(mm)) mm = 0;
    if (mm > 25.5) return { us: "scissor over comb", uk: "scissor over comb", mm: Math.round(mm * 10) / 10 };
    var us = nearest(US_GUARDS, mm), uk = nearest(UK_GUARDS, mm);
    return {
      us: Math.abs(us[0] - mm) < 0.6 ? us[1] : us[1] + " (\u2248" + Math.round(mm) + " mm)",
      uk: Math.abs(uk[0] - mm) < 0.6 ? uk[1] : uk[1] + " (\u2248" + (Math.round(mm * 10) / 10) + " mm)",
      mm: Math.round(mm * 10) / 10
    };
  }

  /* ---------------------------------------------------------------- growth */
  function weeksFor(style, current) {
    var per = {}, weeks = 0, gaps = 0;
    ZONES.forEach(function (z) {
      var need = Number(style.minimum_length_cm[z] || 0);
      var have = current && typeof current[z] === "number" ? Number(current[z]) : 0;
      var gap = Math.max(0, need - have);
      var w = Math.ceil(gap / GROWTH_CM_PER_WEEK);
      per[z] = w;
      if (w > weeks) weeks = w;
      if (gap > 0) gaps += gap;
    });
    return { weeks: weeks, perZone: per, totalCm: Math.round(gaps * 10) / 10 };
  }

  /* ---------------------------------------------------------------- engine */
  function createEngine(library) {
    if (!library || !Array.isArray(library.styles)) throw new Error("TrueCut engine: a style library is required");
    var styles = library.styles.slice();
    var byId = {};
    var index = []; // { key, id, source, field }

    styles.forEach(function (style) {
      byId[style.id] = style;
      index.push({ key: normalise(style.id), id: style.id, field: "id", weight: 1 });
      index.push({ key: normalise(style.name), id: style.id, field: "name", weight: 1 });
      (style.aliases || []).forEach(function (alias) {
        index.push({ key: normalise(alias), id: style.id, field: "alias", weight: 0.97 });
      });
    });

    var CATEGORY_HINTS = {
      fade: ["fade", "faded", "skin", "burst", "drop", "shadow", "bald"],
      taper: ["taper", "tapered", "neckline"],
      short: ["buzz", "crew", "crop", "caesar", "edgar", "mohawk", "fauxhawk", "shaved"],
      classic: ["quiff", "pomp", "pompadour", "slick", "side part", "undercut", "two block", "comma", "hime", "comb over", "perm", "blowout"],
      bob: ["bob", "lob", "mushroom", "bowl"],
      pixie: ["pixie", "bixie", "mixie"],
      layers: ["layer", "layers", "long", "u cut", "v cut", "butterfly", "curl cut"],
      bangs: ["bangs", "fringe", "curtain"],
      shag: ["shag", "wolf", "mullet", "jellyfish"],
      afro: ["afro", "fro", "high top", "flat top", "puff", "twa"],
      coils: ["twist", "twists", "coils", "sponge", "bantu", "knot"],
      locs: ["loc", "locs", "dread", "dreads", "retwist"],
      braids: ["braid", "braids", "cornrow", "canerow", "plait", "box braid"],
      waves: ["wave", "waves", "360", "brush"],
      beard: ["beard", "goatee", "moustache", "mustache", "balbo", "van dyke", "stubble"],
      "line-up": ["line up", "lineup", "edge up", "shape up", "hairline"]
    };

    function inferCategory(query) {
      var q = normalise(query);
      if (!q) return null;
      var best = null;
      Object.keys(CATEGORY_HINTS).forEach(function (cat) {
        var score = 0;
        CATEGORY_HINTS[cat].forEach(function (hint) {
          if (q === hint) score += 6;
          else if (q.indexOf(hint) !== -1) score += 3;
          else {
            var t = tokens(q);
            for (var i = 0; i < t.length; i++) {
              if (similarity(t[i], hint) >= 0.78) score += 2;
            }
          }
        });
        if (!best || score > best.score) best = { category: cat, score: score };
      });
      return best && best.score > 0 ? best.category : null;
    }

    /* ---------------- search ---------------- */
    function search(query, opts) {
      opts = opts || {};
      var limit = opts.limit || 8;
      var q = normalise(query);
      if (!q) return { query: query, type: "empty", results: [], fallback: null };
      var qt = tokens(q);

      // 1. exact id / name / alias
      var exact = index.filter(function (e) { return e.key === q; });
      if (exact.length) {
        return {
          query: query, type: "exact", fallback: null,
          results: dedupe(exact).map(function (e) {
            return { style: byId[e.id], id: e.id, score: 100, matchedOn: e.field };
          })
        };
      }

      // 2. partial: every query token appears in a name or alias — ranked so that
      //    whole-word and prefix hits beat incidental substring hits.
      var partial = [];
      index.forEach(function (e) {
        if (!qt.every(function (t) { return e.key.indexOf(t) !== -1; })) return;
        var words = tokens(e.key);
        var leading = e.key.indexOf(q) === 0;
        var inOrder = qt.every(function (t) {
          return words.some(function (w) { return w === t || w.indexOf(t) === 0; });
        });
        // shortest, tightest key wins: "cornrows" beats "cornrow bun"
        var score = (leading ? 100 : 84)
          + (inOrder ? 4 : 0)
          + (e.field === "name" ? 3 : e.field === "id" ? 2 : 0)
          - Math.max(0, e.key.length - q.length) * 1.2
          - Math.max(0, words.length - qt.length) * 3;
        partial.push({ entry: e, score: score });
      });
      if (partial.length) {
        partial.sort(function (a, b) { return b.score - a.score; });
        return {
          query: query, type: "partial", fallback: null,
          results: dedupe(partial.map(function (p) { return p.entry; })).slice(0, limit).map(function (e) {
            var hit = partial.filter(function (p) { return p.entry === e; })[0];
            return { style: byId[e.id], id: e.id, score: Math.round(Math.min(98, hit.score)), matchedOn: e.field };
          })
        };
      }

      // 3. fuzzy over names and aliases, scored by string similarity + token coverage
      var scored = [];
      index.forEach(function (e) {
        var sim = similarity(q, e.key);
        var words = tokens(e.key);
        var covered = 0;
        qt.forEach(function (t, i) {
          var best = 0;
          words.forEach(function (w) {
            var sim = similarity(t, w);
            // same opening letter is a strong signal in style names (bradez/braids)
            if (w.charAt(0) === t.charAt(0)) sim = Math.min(1, sim + 0.08);
            best = Math.max(best, sim, w.indexOf(t) === 0 ? 0.9 : 0);
          });
          // the first token carries the style, later tokens are qualifiers
          covered += best * (i === 0 ? 1.25 : 1);
        });
        var tokenWeight = qt.length ? qt.reduce(function (a, _, i) { return a + (i === 0 ? 1.25 : 1); }, 0) : 1;
        var tokenScore = covered / tokenWeight;
        var score = sim * 0.55 + tokenScore * 0.45;
        if (score >= 0.68) scored.push({ entry: e, score: score });
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      if (scored.length) {
        var top = scored.slice(0, limit);
        return {
          query: query, type: "fuzzy", fallback: null,
          results: dedupe(top.map(function (s) { return s.entry; })).map(function (e) {
            var hit = top.filter(function (s) { return s.entry.id === e.id; })[0];
            return { style: byId[e.id], id: e.id, score: Math.round(hit.score * 100), matchedOn: "fuzzy" };
          })
        };
      }

      // 4. fallback: nearest category + custom spec builder
      var category = inferCategory(query) || "classic";
      var neighbours = styles
        .filter(function (s) { return s.category === category; })
        .map(function (s) { return { style: s, score: Math.round(similarity(q, s.name) * 60 + 30) }; })
        .sort(function (a, b) { return b.score - a.score; })
        .slice(0, 3);
      return {
        query: query,
        type: "fallback",
        results: neighbours.map(function (n) { return { style: n.style, id: n.style.id, score: n.score, matchedOn: "category" }; }),
        fallback: {
          category: category,
          categoryLabel: (library.categories || []).filter(function (c) { return c.key === category; })
            .map(function (c) { return c.label; })[0] || category,
          templateId: neighbours.length ? neighbours[0].style.id : null,
          message: "Not in the library yet. Start from the nearest category and set each zone yourself — any cut can still produce a spec sheet."
        }
      };
    }

    function dedupe(entries) {
      var seen = {}, out = [];
      entries.forEach(function (e) {
        if (seen[e.id]) return;
        seen[e.id] = 1;
        out.push(e);
      });
      return out;
    }

    /* ---------------- recommend ---------------- */
    function recommend(prefs) {
      prefs = prefs || {};
      var texture = prefs.texture ? String(prefs.texture).toUpperCase() : null;
      var lengths = prefs.lengths || {};
      var face = prefs.faceShape ? normalise(prefs.faceShape) : null;
      var gender = prefs.gender || null;
      var maxMaint = typeof prefs.maxMaintenanceWeeks === "number" ? prefs.maxMaintenanceWeeks : null;
      var onlyFits = prefs.onlyFits !== false;

      var results = [], blocked = [];

      styles.forEach(function (style) {
        if (texture && style.suitable_textures.indexOf(texture) === -1) {
          var why = (style.unsuitable_textures || []).filter(function (u) { return u.texture === texture; })[0];
          blocked.push({ style: style, reason: why ? why.reason : "Texture not listed for this style." });
          return;
        }
        var growth = weeksFor(style, lengths);
        var reasons = [];

        // length fit — 0 to 100, penalised per zone shortfall
        var shortZones = ZONES.filter(function (z) { return growth.perZone[z] > 0; });
        var lengthScore = 100;
        if (shortZones.length) {
          lengthScore = clamp(100 - growth.totalCm * 4 - shortZones.length * 6, 0, 100);
          reasons.push("Needs " + growth.weeks + " more week" + (growth.weeks === 1 ? "" : "s") + " of growth (" +
            shortZones.map(function (z) { return ZONE_LABEL[z].toLowerCase(); }).join(", ") + ").");
        } else if (Object.keys(lengths).length) {
          reasons.push("Your current length already clears every zone.");
        }

        // face shape fit
        var faceScore = face ? (style.face_shape_fit[face] || 65) : 78;
        if (face) {
          reasons.push(titleCase(face) + " face scores " + faceScore + "/100 for this silhouette.");
        }

        // gender preference
        var genderScore = 92;
        if (gender) {
          if (style.gender_presentation === gender) { genderScore = 100; }
          else if (style.gender_presentation === "any") { genderScore = 92; }
          else { genderScore = 55; reasons.push("Catalogued as " + style.gender_presentation + " — still available if you want it."); }
        }

        // maintenance
        var maintScore = 88;
        if (maxMaint !== null) {
          if (style.maintenance_interval_weeks <= maxMaint) { maintScore = 100; }
          else {
            maintScore = clamp(100 - (style.maintenance_interval_weeks - maxMaint) * 8, 20, 99);
            reasons.push("Wants a trim every " + style.maintenance_interval_weeks + " weeks.");
          }
        }

        if (onlyFits && shortZones.length && growth.weeks > (prefs.maxWeeks || 0) && prefs.maxWeeks) {
          return; // explicitly out of the growth budget
        }

        var score = Math.round(lengthScore * 0.42 + faceScore * 0.3 + genderScore * 0.16 + maintScore * 0.12);
        if (texture && style.suitable_textures.indexOf(texture) !== -1) {
          reasons.unshift(texture + " hair is in this style's native texture range.");
        }

        results.push({
          style: style,
          score: clamp(score, 0, 100),
          reasons: reasons,
          weeksNeeded: growth.weeks,
          growthByZone: growth.perZone,
          lengthFit: lengthScore,
          faceFit: faceScore,
          maintenance: style.maintenance_interval_weeks,
          tryOn: style.try_on_feasibility.status
        });
      });

      results.sort(function (a, b) { return b.score - a.score; });
      return {
        texture: texture,
        results: results.slice(0, prefs.limit || 12),
        total: results.length,
        blockedCount: blocked.length,
        blocked: blocked.slice(0, 40)
      };
    }

    /* ---------------- custom spec: any haircut, even unseen ones ---------------- */
    function customSpec(input) {
      input = input || {};
      var template = input.templateId && byId[input.templateId] ? byId[input.templateId] : null;
      var name = (input.name || "Custom cut").trim();
      var guard = {};
      ZONES.forEach(function (z) {
        var v = input.guard_mm && typeof input.guard_mm[z] === "number" ? input.guard_mm[z]
          : template ? template.spec.guard_mm[z] : 12;
        guard[z] = Math.max(0, Math.round(v * 10) / 10);
      });
      var numbers = {};
      ZONES.forEach(function (z) {
        var g = guardLabel(guard[z]);
        numbers[z] = { us: g.us, uk: g.uk, mm: g.mm };
      });
      var minLen = {}, weeks = {};
      ZONES.forEach(function (z) {
        minLen[z] = Math.round((guard[z] / 10 + (guard[z] <= 30 ? 0.3 : 1.2)) * 10) / 10;
        weeks[z] = Math.ceil(Math.max(0, minLen[z] - (input.current && input.current[z] ? input.current[z] : 0)) / GROWTH_CM_PER_WEEK);
      });
      var fadeType = input.fade_type || (template ? template.spec.fade_type : "none");
      var angles = {};
      ANGLE_ORDER.forEach(function (a) {
        var note = input.per_angle_notes && input.per_angle_notes[a];
        if (note) { angles[a] = note; return; }
        var z = { front: "fringe", left: "sides", right: "sides", back: "nape", top: "crown" }[a];
        angles[a] = ZONE_LABEL[z] + " at " + guard[z] + " mm (" +
          (numbers[z].us === "scissor over comb" ? "scissor over comb" : numbers[z].us + " / " + numbers[z].uk) + ")" +
          (a === "top" ? ", blended into " + numbers.top.us + "." : ".");
      });
      var spec = {
        guard_mm: guard,
        guard_numbers: numbers,
        fade_type: fadeType,
        fade_start_landmark: input.fade_start_landmark || (template ? template.spec.fade_start_landmark : "set by the stylist"),
        taper: {
          top_mm: guard.top, bottom_mm: guard.nape,
          ratio: (guard.top / Math.max(guard.nape, 0.2)).toFixed(1) + " : 1"
        },
        blend_method: input.blend_method || (template ? template.spec.blend_method : "clipper-over-comb"),
        parting: input.parting || (template ? template.spec.parting : "none"),
        line_up: input.line_up || (template ? template.spec.line_up : "natural hairline"),
        layering_angle: input.layering_angle || (template ? template.spec.layering_angle : "90° top, 45° sides"),
        texture_technique: input.texture_technique || (template ? template.spec.texture_technique : "as directed by the stylist"),
        finish_products: input.finish_products || (template ? template.spec.finish_products : ["matte clay"]),
        per_angle_notes: angles
      };
      return {
        id: "custom-" + normalise(name).replace(/ /g, "-").slice(0, 40),
        name: titleCase(name),
        aliases: [],
        category: input.category || (template ? template.category : "classic"),
        category_label: "Custom spec",
        gender_presentation: "any",
        suitable_textures: input.texture ? [String(input.texture).toUpperCase()] : ["1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B", "3C", "4A", "4B", "4C"],
        texture_groups: GROUPS.slice(),
        unsuitable_textures: [],
        minimum_length_cm: minLen,
        growth_weeks_needed: weeks,
        growth_weeks_max: Math.max.apply(null, ZONES.map(function (z) { return weeks[z]; })),
        tools: input.tools || ["clippers", "scissors"],
        spec: spec,
        face_shape_fit: {},
        maintenance_interval_weeks: input.maintenance_interval_weeks || 5,
        salon_skill_tags: ["custom-spec"],
        cultural_origin: { region: "Set by the client and stylist", note: "Not drawn from the library — every zone was set manually." },
        try_on_feasibility: { status: "approximate", reason: "A custom spec has no reference render; the try-on is illustrative." },
        barber_notes: input.barber_notes || "Custom specification — confirm each zone with the client before cutting.",
        consumer_description: input.consumer_description || "A cut written from scratch, zone by zone.",
        custom: true
      };
    }

    /* ---------------- spec sheet ---------------- */
    function esc(str) {
      return String(str == null ? "" : str).replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
    }

    function specSheet(style, opts) {
      opts = opts || {};
      var spec = style.spec || {};
      var zones = ZONES.map(function (z) {
        var g = (spec.guard_numbers && spec.guard_numbers[z]) || guardLabel((spec.guard_mm || {})[z] || 0);
        var short = function (v) { return v === "scissor over comb" ? "scissor" : v; };
        return {
          zone: z, label: ZONE_LABEL[z], mm: g.mm != null ? g.mm : (spec.guard_mm || {})[z],
          us: short(g.us), uk: short(g.uk), min: (style.minimum_length_cm || {})[z]
        };
      });
      var issue = opts.issueDate || new Date().toISOString().slice(0, 10);
      var number = "TC-" + String(opts.number || Math.floor(1000 + Math.random() * 8999));

      var rows = [
        ["STYLE", style.name],
        ["ALSO KNOWN AS", (style.aliases || []).slice(0, 4).join(" · ") || "—"],
        ["FADE TYPE", spec.fade_type === "none"
          ? "NONE — no fade on this cut"
          : (spec.fade_type || "").toUpperCase() + " · starts at " + (spec.fade_start_landmark || "the stylist's mark")],
        ["TAPER", spec.taper
          ? (spec.fade_type === "none"
            ? spec.taper.top_mm + " mm top / " + spec.taper.bottom_mm + " mm nape · no clipper taper"
            : spec.taper.top_mm + " mm → " + spec.taper.bottom_mm + " mm (" + spec.taper.ratio + ")")
          : "—"],
        ["BLEND", (spec.blend_method || "—").replace(/-/g, " ")],
        ["PARTING", spec.parting || "—"],
        ["LINE-UP", spec.line_up || "—"],
        ["LAYERING / ELEVATION", spec.layering_angle || "—"],
        ["TEXTURE TECHNIQUE", spec.texture_technique || "—"],
        ["FINISH", (spec.finish_products || []).join(" · ")],
        ["TEXTURE RANGE", (style.suitable_textures || []).join(" · ")],
        ["RE-TRIM", "every " + style.maintenance_interval_weeks + " weeks"],
        ["CULTURAL NOTE", (style.cultural_origin && style.cultural_origin.note) || "—"]
      ];
      if (spec.beard) {
        rows.splice(3, 0, ["BEARD", spec.beard.length_mm + " mm body · cheek line " + spec.beard.cheek_line_mm +
          " mm · neckline " + spec.beard.neck_line_mm + " mm (" + spec.beard.guard_us + " / " + spec.beard.guard_uk + ")"]);
      }

      var zoneRows = zones.map(function (z) {
        return '<tr><th scope="row">' + z.label + '</th><td>' + z.mm + ' mm</td><td>' + esc(z.us) +
          '</td><td>' + esc(z.uk) + '</td><td>' + (z.min != null ? z.min + " cm" : "—") + '</td></tr>';
      }).join("");

      var angleBlocks = ANGLE_ORDER.map(function (a) {
        return '<li><b>' + a.toUpperCase() + '</b><span>' + esc((spec.per_angle_notes || {})[a] || "—") + '</span></li>';
      }).join("");

      var html =
        '<article class="spec-sheet" data-style="' + esc(style.id) + '">' +
        '<header class="sp-head"><div class="sp-brand"><b>TRUECUT®</b><span>STYLIST SPEC SHEET</span></div>' +
        '<div class="sp-meta"><span>NO. ' + esc(number) + '</span><span>ISSUED ' + esc(issue) + '</span>' +
        (style.custom ? '<span>PROVISIONAL · CUSTOM</span>' : '') + '</div></header>' +
        '<h3 class="sp-title">' + esc(style.name) + '</h3>' +
        '<p class="sp-sub">' + esc(style.consumer_description || "") + '</p>' +
        '<table class="sp-zones"><caption>ZONE LENGTHS · GUARD NUMBERS (US / UK) · SCISSOR = SCISSOR OVER COMB, NO GUARD</caption><thead><tr>' +
        '<th scope="col">ZONE</th><th scope="col">LENGTH</th><th scope="col">US</th><th scope="col">UK</th><th scope="col">MIN. HAIR</th>' +
        '</tr></thead><tbody>' + zoneRows + '</tbody></table>' +
        '<dl class="sp-rows">' + rows.map(function (r) {
          return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>';
        }).join("") + '</dl>' +
        '<div class="sp-angles"><h4>PER-ANGLE NOTES</h4><ul>' + angleBlocks + '</ul></div>' +
        '<div class="sp-notes"><h4>BARBER NOTES</h4><p>' + esc(style.barber_notes || "") + '</p>' +
        (style.zone_note ? '<p class="sp-zone-note">' + esc(style.zone_note) + '</p>' : '') + '</div>' +
        '<footer class="sp-foot"><span>' + (opts.link || "truecut.app/s/" + esc(style.id)) + '</span>' +
        '<span>TRY-ON: ' + esc((style.try_on_feasibility || {}).status || "approximate") + ' · NO ACCOUNT NEEDED</span></footer>' +
        (style.custom ? '<span class="sp-stamp">CUSTOM SPEC</span>' : "") +
        '</article>';

      var text = [
        "TRUECUT — STYLIST SPEC SHEET " + number + " (" + issue + ")",
        style.name,
        "",
        "ZONE          LENGTH   US        UK",
        zones.map(function (z) {
          return [z.label.padEnd(13), (z.mm + " mm").padEnd(8), z.us.padEnd(9), z.uk].join(" ");
        }).join("\n"),
        "",
        rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n"),
        "",
        "PER-ANGLE NOTES",
        ANGLE_ORDER.map(function (a) { return "- " + a.toUpperCase() + ": " + ((spec.per_angle_notes || {})[a] || ""); }).join("\n"),
        "",
        "BARBER NOTES: " + (style.barber_notes || "")
      ].join("\n");

      return {
        html: html, text: text, number: number, issued: issue,
        styleId: style.id, zones: zones,
        shareLink: opts.link || ("#s=" + style.id)
      };
    }

    /* Printable document wrapper — standalone, no external CSS. */
    function specSheetDocument(style, opts) {
      var sheet = specSheet(style, opts);
      return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
        "<title>TrueCut spec — " + esc(style.name) + "</title>" +
        "<style>" + PRINT_CSS + "</style></head><body>" + sheet.html +
        "<script>window.onload=function(){window.print()};<\/script></body></html>";
    }

    return {
      version: (library && library.version) || "1.0.0",
      styles: styles,
      byId: byId,
      categories: (library && library.categories) || [],
      zones: ZONES.slice(),
      textures: ["1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B", "3C", "4A", "4B", "4C"],
      groups: GROUPS.slice(),
      search: search,
      recommend: recommend,
      customSpec: customSpec,
      specSheet: specSheet,
      specSheetDocument: specSheetDocument,
      guardLabel: guardLabel,
      weeksFor: weeksFor,
      helpers: { normalise: normalise, distance: distance, similarity: similarity, titleCase: titleCase }
    };
  }

  var PRINT_CSS = [
    "body{margin:0;padding:24px;background:#efe8da;color:#211a10;font:14px/1.5 Georgia,serif}",
    ".spec-sheet{max-width:720px;margin:0 auto;background:#efe8da;border:1px solid #c9bfa9;padding:28px}",
    ".sp-head{display:flex;justify-content:space-between;border-bottom:1px solid #211a10;padding-bottom:10px}",
    ".sp-brand b{font:600 15px/1.2 Arial,sans-serif;letter-spacing:.14em}",
    ".sp-brand span{display:block;font:10px/1.6 'Courier New',monospace;letter-spacing:.2em;color:#7a6f5c}",
    ".sp-meta{text-align:right;font:10px/1.7 'Courier New',monospace;color:#7a6f5c}",
    ".sp-title{font-size:30px;line-height:1.1;margin:18px 0 6px;font-weight:400}",
    ".sp-sub{margin:0 0 16px;font-size:13px;color:#5d5344}",
    ".sp-zones{width:100%;border-collapse:collapse;margin:12px 0 18px;font:11px/1.5 'Courier New',monospace}",
    ".sp-zones caption{text-align:left;font-size:9px;letter-spacing:.18em;color:#7a6f5c;padding-bottom:6px}",
    ".sp-zones th,.sp-zones td{border-bottom:1px solid #d3c9b4;padding:6px 4px;text-align:left}",
    ".sp-zones thead th{font-size:9px;letter-spacing:.14em;color:#7a6f5c}",
    ".sp-rows div{display:flex;gap:14px;border-bottom:1px dotted #cfc5b0;padding:6px 0}",
    ".sp-rows dt{flex:0 0 150px;font:9px/1.6 'Courier New',monospace;letter-spacing:.14em;color:#7a6f5c}",
    ".sp-rows dd{margin:0;font-size:13px}",
    ".sp-angles h4,.sp-notes h4{font:9px/1 'Courier New',monospace;letter-spacing:.18em;color:#7a6f5c;margin:18px 0 6px}",
    ".sp-angles ul{list-style:none;padding:0;margin:0}",
    ".sp-angles li{display:flex;gap:12px;padding:4px 0;font-size:12.5px}",
    ".sp-angles li b{flex:0 0 52px;font:9px/1.7 'Courier New',monospace;letter-spacing:.14em}",
    ".sp-notes p{font-size:12.5px;margin:0 0 6px}",
    ".sp-foot{display:flex;justify-content:space-between;border-top:1px solid #211a10;margin-top:18px;padding-top:10px;font:9px/1.6 'Courier New',monospace;color:#7a6f5c}",
    ".sp-stamp{position:absolute;transform:rotate(-8deg);color:#c0392b;font:700 11px/1 'Courier New',monospace;letter-spacing:.2em}",
    "@media print{body{padding:0}.spec-sheet{border:0}}"
  ].join("");

  return { createEngine: createEngine, guardLabel: guardLabel, ZONES: ZONES, GROUPS: GROUPS };
});
