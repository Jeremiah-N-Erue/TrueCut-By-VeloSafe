/* ============================================================
   TrueCut by VeloSafe — style visuals
   Every style gets a picture:
     · a real, credited Unsplash photo where one clearly shows that
       exact cut (verified by eye), and
     · for all 140, a profile drawn from the style's own spec data:
       zone lengths, fade height, and the braid, loc, twist, wave or
       curl pattern. Accurate by construction, never a stand-in.
   window.TrueCutVisual.svg(style) / .photo(style) / .media(style)
   ============================================================ */
(function (root) {
  "use strict";

  // Real photos, matched by eye to the exact cut. [unsplash id, photographer]
  var PHOTOS = {
    "low-fade": ["1764592358977-a181a6e71af4", "Dwayne Joe"],
    "bald-fade": ["1593702275687-f8b402bf1fb5", "Michael DeMoya"],
    "crew-cut": ["1640301133543-41fe25ad6450", "Mitchell Orr"],
    "buzz-cut": ["1606855446159-a1cd01019f18", "Braxton Apana"],
    "quiff": ["1599834562135-b6fc90e642ca", "Stephan Louis"],
    "undercut": ["1562004760-aceed7bb0fe3", "Hannah Skelly"],
    "skin-fade-curly-top": ["1567894340315-735d7c361db0", "Obi"],
    "curly-fringe": ["1544535379-b81233c1a64e", "Gift Habeshaw"],
    "full-beard-sculpt": ["1522075469751-3a6694fb2f61", "César Rincón"],
    "classic-bob": ["1608877607386-8698047d65a9", "Dev Asangbam"],
    "blunt-lob": ["1658322558683-2524c9b62d04", "Dwi Agus Prasetiyo"],
    "see-through-bangs": ["1796399133424-b2eaafdc996d", "Sou Jest"],
    "long-layers": ["1599407365109-d62ea7d81a42", "Silas Hao"],
    "pixie-cut": ["1674867688577-0ba3be4b7773", "MohammadReza BaBaei"],
    "curl-round-cut": ["1519699047748-de8e457a634e", "Jessica Felicio"],
    "coily-round-cut": ["1632765854612-9b02b6ec2b15", "Good Faces"],
    "wash-and-go": ["1664293282001-0363011a3cc9", "Good Faces"],
    "twa": ["1602580404246-225af00637ac", "Divine Effiong"],
    "two-strand-twists": ["1625536658395-2bd89a631e37", "Larry George II"],
    "freeform-locs": ["1551493923-9a1b98921caa", "Romina Farías"],
    "box-braids": ["1606416132922-22ab37c1231e", "Tahiti Spears"],
    "cornrows": ["1673470907547-1c0c6a996095", "Ben Iwara"],
    "pompadour": ["1618049049816-43a00d5b0c3d", "Damian Barczak"],
    "side-part": ["1441781748960-cde3a7202d3c", "Christopher Campbell"],
    "comb-over": ["1676321976828-dde42b35ba52", "Negar Nikkhah"],
    "slick-back": ["1762914395007-03ca29612b9f", "abolfazl babaei"],
    "faux-hawk": ["1695662917617-a1bfc0e2fbed", "Alex Sheldon"],
    "braided-mohawk": ["1547547700-b3954043b1b8", "Masha Sidorova"],
    "mohawk": ["1582403503694-8d0db75502ec", "Behrouz Jafarnezhad"],
    "textured-crop": ["1578390432942-d323db577792", "Megan Bagshaw"],
    "mullet": ["1700585560130-84a0a58e420f", "Good Faces"],
    "blunt-fringe": ["1561382554-68c3e414d5d1", "Guido Fua"],
    "curtain-bangs": ["1628292179339-74a059d128f1", "siamak poorjam"],
    "modern-shag": ["1737064709497-078a80ded76b", "Maria Kovalets"],
    "coily-high-puff": ["1666861302518-5a004a5b9f03", "Chibili Mugala"],
    "afro-puff": ["1783012385316-9f077ec270dd", "melvin Ankrah"],
    "bantu-knots": ["1614977590711-f41820a9b8b5", "fame of God studios"],
    "360-waves": ["1720467818294-b294350fc5fb", "Clinton Dube"],
    "wave-taper": ["1654175963392-6f873fc7ef5c", "Oswald Elsaboath"],
    "van-dyke": ["1786910252421-32524ab0f050", "Vitaliy Shevchenko"],
    "loc-retwist-taper": ["1642736468873-7e07556bb925", "Larry George II"],
    "loc-updo": ["1637463640701-558bdee3c628", "Jabari Timothy"],
    "loc-bob": ["1624584604407-8312b2c754d4", "Corey Lankford"],
    "cornrow-bun": ["1698657056942-ea2e3dbd3ebe", "Michael Starkie"],
    "shaved-head": ["1683339120257-498c871204d8", "Richard Sagredo"],
    "taper-with-beard": ["1684778243737-bd5b1d4c1b75", "Stephan Louis"],
    "taper-fade": ["1792636893217-4a317c0e4661", "Langanis Studio"],
    "mid-fade": ["1619233543640-af09c173763b", "Eye Speak"],
    "high-fade": ["1735150950233-d8d10d5926a8", "Victor Sirbu"],
    "french-crop": ["1613772884837-87ba2082e2e3", "Matheus Farias"],
    "two-block": ["1686543973136-433522659487", "Bui Hoang Long"],
    "curly-bob": ["1676667204353-0d7f564ff960", "Ahmad Mahjoubzad"],
    "wavy-lob": ["1574809903868-63cb05fcae76", "Lera Kogan"],
    "one-length-long": ["1758315949140-1972ace0644e", "masiha Olfi"],
    "beard-fade": ["1629189784191-9afdcbcb0398", "Ahmad Ebadi"]
  };

  // AI-generated examples, made from each style's spec and always labelled "AI image".
  var AI = { "afro-hard-part": 1, "afro-pick-taper": 1, "afro-shape-up": 1, "afro-with-beard": 1, "angular-fringe": 1, "arched-bangs": 1, "asymmetric-bob": 1, "balbo": 1, "bantu-knot-out": 1, "barrel-twists": 1, "bixie": 1, "bowl-cut": 1, "braid-out": 1, "braid-out-bob": 1, "braided-high-puff": 1, "burst-fade": 1, "butterfly-cut": 1, "caesar": 1, "chevron-moustache": 1, "classic-shag": 1, "comma-hair": 1, "cornrow-fade": 1, "cornrow-updo": 1, "curly-pixie": 1, "drop-fade": 1, "edgar": 1, "edge-up-beard": 1, "executive-contour": 1, "extended-goatee": 1, "face-framing-layers": 1, "finger-coils": 1, "flat-top": 1, "flat-top-fade": 1, "flat-twist-updo": 1, "flat-twists": 1, "french-bob": 1, "frohawk": 1, "goatee": 1, "graduated-bob": 1, "hard-part": 1, "high-fade-waves": 1, "high-top-fade": 1, "hime-cut": 1, "hush-cut": 1, "inverted-bob": 1, "italian-bob": 1, "ivy-league": 1, "jellyfish-cut": 1, "knotless-braids": 1, "korean-dandy-perm": 1, "layered-medium-korean": 1, "line-up": 1, "loc-barrel-bun": 1, "long-tie-back": 1, "long-twist-out": 1, "long-u-cut": 1, "messy-fringe": 1, "micro-bangs": 1, "micro-locs": 1, "mini-twists": 1, "mixie": 1, "neckline-taper": 1, "passion-twists": 1, "pixie-fade": 1, "scissor-taper": 1, "shadow-fade": 1, "shaggy-pixie": 1, "shoulder-shag": 1, "side-swept-bangs": 1, "silk-press-trim": 1, "skin-fade-crop": 1, "sponge-curl-fade": 1, "sponge-twists": 1, "starter-locs": 1, "surfer-layers": 1, "taper-sponge-twists": 1, "tapered-afro": 1, "tapered-natural-bob": 1, "temple-fade": 1, "twist-out-bob": 1, "twist-out-puff": 1, "twist-out-taper": 1, "v-cut": 1, "wolf-cut": 1, "zigzag-cornrows": 1 };
  var AI_BASE = (function () {
    var el = document.currentScript; var src = el && el.getAttribute("src") || "stylevis.js";
    return src.replace(/stylevis\.js.*$/, "") + "assets/styles/ai/";
  })();

  function photoUrl(id, w) {
    return "https://images.unsplash.com/photo-" + id + "?w=" + w + "&h=" + Math.round(w * 1.25) +
      "&fit=crop&crop=faces,edges&q=72&auto=format";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  /* ---------------- drawing helpers ---------------- */
  var CX = 104, CY = 112, RX = 58, RY = 64;      // skull
  var ZONE_ANGLE = { fringe: 18, top: 88, crown: 132, back: 172, nape: 214 };
  function rad(d) { return d * Math.PI / 180; }
  function thick(mm) {                            // hair thickness in px for a length in mm
    mm = Math.max(0, Number(mm) || 0);
    if (mm <= 0.6) return 0.6;
    return Math.min(46, 1.2 + Math.sqrt(mm) * 2.9);
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function thicknessAt(deg, g) {
    var keys = ["fringe", "top", "crown", "back", "nape"];
    if (deg <= ZONE_ANGLE.fringe) return thick(g.fringe);
    if (deg >= ZONE_ANGLE.nape) return thick(g.nape);
    for (var i = 0; i < keys.length - 1; i++) {
      var a = ZONE_ANGLE[keys[i]], b = ZONE_ANGLE[keys[i + 1]];
      if (deg >= a && deg <= b) {
        var t = (deg - a) / (b - a);
        t = t * t * (3 - 2 * t);
        return lerp(thick(g[keys[i]]), thick(g[keys[i + 1]]), t);
      }
    }
    return thick(g.top);
  }
  function pt(deg, extra) {
    return [CX + (RX + extra) * Math.cos(rad(deg)), CY - (RY + extra) * Math.sin(rad(deg))];
  }
  function fmt(p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }

  function hairBand(g, from, to) {
    var outer = [], inner = [];
    for (var d = from; d <= to; d += 4) {
      outer.push(pt(d, thicknessAt(d, g)));
      inner.unshift(pt(d, -1));
    }
    return "M" + outer.map(fmt).join(" L") + " L" + inner.map(fmt).join(" L") + " Z";
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0);
  }

  /* ---------------- the profile visual ---------------- */
  function svg(style, opts) {
    opts = opts || {};
    var s = style.spec || {};
    var g = s.guard_mm || {};
    var cat = style.category;
    var id = "v" + (hash(style.id) % 100000);
    var fade = s.fade_type || "none";
    var isBeard = cat === "beard";
    var longBack = Math.max(g.back || 0, g.nape || 0);
    var hairTone = "#efe6d6";
    var parts = [];

    parts.push('<defs>' +
      '<linearGradient id="' + id + 'bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#211b15"/><stop offset="1" stop-color="#120f0c"/></linearGradient>' +
      '<linearGradient id="' + id + 'hair" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6efe2"/><stop offset="1" stop-color="#cdbfa8"/></linearGradient>' +
      '<linearGradient id="' + id + 'fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdbfa8"/><stop offset="1" stop-color="#cdbfa8" stop-opacity="0"/></linearGradient>' +
      '<pattern id="' + id + 'coil" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.6" fill="none" stroke="#8a7a62" stroke-width="0.9"/></pattern>' +
      '<pattern id="' + id + 'curl" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M1 5 q2 -4 4 0 t4 0" fill="none" stroke="#8a7a62" stroke-width="0.9"/></pattern>' +
      '</defs>');
    parts.push('<rect width="210" height="262" rx="0" fill="url(#' + id + 'bg)"/>');
    // measurement grid
    parts.push('<g stroke="rgba(243,238,227,0.05)" stroke-width="1">' +
      [40, 80, 120, 160, 200, 240].map(function (y) { return '<path d="M0 ' + y + 'H210"/>'; }).join("") + '</g>');

    // long hair falling behind (bobs, lobs, layers, locs, braids, long twists)
    if (longBack > 60 && !isBeard) {
      var len = Math.min(120, 18 + longBack * 0.42);
      var x0 = CX - RX - thick(g.back) * 0.6, x1 = CX - RX * 0.2;
      parts.push('<path d="M' + (x0).toFixed(1) + ' 120 C ' + (x0 - 6).toFixed(1) + ' ' + (150 + len * 0.4).toFixed(1) + ', ' +
        (x0 + 4).toFixed(1) + ' ' + (150 + len).toFixed(1) + ', ' + (x0 + 26).toFixed(1) + ' ' + (150 + len).toFixed(1) +
        ' L ' + (x1 + 18).toFixed(1) + ' ' + (150 + len - 4).toFixed(1) + ' C ' + (x1 + 10).toFixed(1) + ' ' + (150).toFixed(1) + ', ' +
        x1.toFixed(1) + ' 140, ' + (x1 - 4).toFixed(1) + ' 120 Z" fill="url(#' + id + 'hair)" opacity="0.92"/>');
      if (cat === "locs" || cat === "braids" || cat === "coils") {
        var strands = "";
        for (var k = 0; k < 6; k++) {
          var sx = x0 + 6 + k * ((x1 + 10 - x0) / 6);
          strands += '<path d="M' + sx.toFixed(1) + ' 128 q' + (k % 2 ? 3 : -3) + ' ' + (len * 0.5).toFixed(1) + ' 0 ' + (len + 16).toFixed(1) + '" stroke="#8a7a62" stroke-width="1.6" fill="none" stroke-dasharray="' + (cat === "braids" ? "3 2" : cat === "locs" ? "6 1.5" : "2 2") + '"/>';
        }
        parts.push(strands);
      }
    }

    // neck + head silhouette (profile facing right)
    parts.push('<path d="M78 168 C 80 196, 76 220, 70 262 L 150 262 C 142 236, 136 214, 136 190 Z" fill="#3a3129"/>');
    parts.push('<path d="M' + fmt(pt(214, 0)) + ' C 52 150, 62 172, 84 180 C 100 186, 120 190, 132 188 C 146 186, 150 176, 152 166 L 160 160 C 163 156, 160 152, 156 150 L 162 140 C 164 136, 162 132, 158 128 L 166 116 C 168 112, 166 108, 160 104 C 160 80, 150 60, 140 52 C 125 41, 110 46, 104 48 Z" fill="#4a3f34"/>');
    parts.push('<ellipse cx="' + CX + '" cy="' + CY + '" rx="' + RX + '" ry="' + RY + '" fill="#4a3f34"/>');
    // ear
    parts.push('<path d="M92 112 c-8 0 -12 8 -11 16 c1 9 6 14 12 14 c4 0 6 -4 5 -8 c-1 -6 2 -9 1 -14 c-1 -5 -4 -8 -7 -8 Z" fill="#5a4d40" stroke="#2e2620" stroke-width="1"/>');

    // hair on the skull
    if (!isBeard || (g.top || 0) > 2) {
      var from = 6, to = 222;
      parts.push('<path d="' + hairBand(g, from, to) + '" fill="url(#' + id + 'hair)"/>');
      if (cat === "afro" || cat === "coils" || cat === "waves") {
        parts.push('<path d="' + hairBand(g, from, to) + '" fill="url(#' + id + (cat === "waves" ? 'curl' : 'coil') + ')" opacity="0.9"/>');
      } else if (cat === "locs" || cat === "braids") {
        var rows = "";
        for (var r = 0; r < 5; r++) {
          var ex = -1 + (r + 0.5) * (thicknessAt(90, g) / 5);
          var a1 = pt(14, ex), a2 = pt(90, ex), a3 = pt(200, ex);
          rows += '<path d="M' + fmt(a1) + ' Q ' + fmt(a2) + ' ' + fmt(a3) + '" fill="none" stroke="#8a7a62" stroke-width="1.1" stroke-dasharray="' + (cat === "braids" ? "4 2" : "7 2") + '"/>';
        }
        parts.push(rows);
      } else if ((style.texture_groups || []).indexOf("curly") !== -1 && (style.texture_groups || []).indexOf("straight") === -1) {
        parts.push('<path d="' + hairBand(g, from, to) + '" fill="url(#' + id + 'curl)" opacity="0.8"/>');
      } else {
        // straight / wavy: a few flow lines
        var flow = "";
        for (var f = 1; f <= 3; f++) {
          var ext = thicknessAt(90, g) * f / 4;
          flow += '<path d="M' + fmt(pt(20, ext * 0.6)) + ' Q ' + fmt(pt(95, ext)) + ' ' + fmt(pt(190, ext * 0.7)) + '" fill="none" stroke="rgba(110,96,76,0.55)" stroke-width="0.9"/>';
        }
        parts.push(flow);
      }
    }

    // sides patch above the ear: hair colour that fades to skin below the fade line
    var sideT = thick(g.sides);
    var fadeTop = { none: null, taper: 132, low: 118, drop: 114, burst: 112, temple: 106, mid: 100, skin: 100, high: 88 }[fade];
    var top0 = 84, h0 = 62;
    if (fadeTop) {
      var off = Math.max(0.05, Math.min(0.95, (fadeTop - top0) / h0));
      parts.push('<linearGradient id="' + id + 'side" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#e3d8c5"/><stop offset="' + Math.max(0, off - 0.12).toFixed(2) + '" stop-color="#e3d8c5"/>' +
        '<stop offset="' + Math.min(1, off + 0.1).toFixed(2) + '" stop-color="#e3d8c5" stop-opacity="0"/></linearGradient>');
      parts.push('<path d="M70 ' + top0 + ' C 66 104, 70 124, 80 ' + (top0 + h0) + ' L 106 ' + (top0 + h0) + ' C 102 120, 102 100, 106 ' + top0 + ' Z" fill="url(#' + id + 'side)" opacity="' + (sideT > 2 ? 0.95 : 0.7) + '"/>');
      parts.push('<path d="M58 ' + fadeTop + ' H 118" stroke="#ff5a2a" stroke-width="1.4" stroke-dasharray="4 3"/>');
    } else if (sideT > 2) {
      parts.push('<path d="M70 ' + top0 + ' C 66 104, 70 124, 80 ' + (top0 + h0) + ' L 106 ' + (top0 + h0) + ' C 102 120, 102 100, 106 ' + top0 + ' Z" fill="url(#' + id + 'hair)" opacity="0.95"/>');
    } else {
      parts.push('<path d="M70 ' + top0 + ' C 66 104, 70 124, 80 ' + (top0 + h0) + ' L 106 ' + (top0 + h0) + ' C 102 120, 102 100, 106 ' + top0 + ' Z" fill="#e3d8c5" opacity="0.35"/>');
    }
    // re-draw the ear on top
    parts.push('<path d="M92 112 c-8 0 -12 8 -11 16 c1 9 6 14 12 14 c4 0 6 -4 5 -8 c-1 -6 2 -9 1 -14 c-1 -5 -4 -8 -7 -8 Z" fill="#5a4d40" stroke="#2e2620" stroke-width="1"/>');

    // beard
    if (s.beard || isBeard) {
      var bl = s.beard ? Number(s.beard.length_mm) || 8 : 8;
      var bt = Math.min(26, 3 + Math.sqrt(bl) * 3);
      var goatee = /goatee|van-dyke|balbo|chevron/.test(style.id);
      if (/chevron/.test(style.id)) {
        parts.push('<path d="M146 150 q8 2 16 -2 q-6 8 -16 6 Z" fill="url(#' + id + 'hair)"/>');
      } else if (goatee) {
        parts.push('<path d="M140 156 C 146 168, 150 176, 152 ' + (176 + bt * 0.6).toFixed(1) + ' C 146 ' + (184 + bt * 0.5).toFixed(1) + ', 134 ' + (186 + bt * 0.4).toFixed(1) + ', 128 182 C 132 174, 136 166, 140 156 Z" fill="url(#' + id + 'hair)"/>');
      } else {
        parts.push('<path d="M100 140 C 104 160, 110 ' + (176 + bt * 0.4).toFixed(1) + ', 124 ' + (188 + bt * 0.6).toFixed(1) + ' C 138 ' + (196 + bt * 0.5).toFixed(1) + ', 154 ' + (186 + bt * 0.3).toFixed(1) + ', 156 170 C 150 172, 140 170, 132 166 C 120 160, 112 150, 106 138 Z" fill="url(#' + id + 'hair)"/>');
      }
    }

    // measurement callouts
    if (opts.labels !== false) {
      var topP = pt(92, thick(g.top));
      parts.push('<path d="M' + fmt(topP) + ' L 170 34" stroke="#ff5a2a" stroke-width="1"/><circle cx="' + topP[0].toFixed(1) + '" cy="' + topP[1].toFixed(1) + '" r="2.2" fill="#ff5a2a"/>');
      parts.push('<text x="172" y="30" fill="#f3eee3" font-family="IBM Plex Mono, monospace" font-size="9" letter-spacing="0.8">TOP</text>' +
        '<text x="172" y="42" fill="#ff7a52" font-family="IBM Plex Mono, monospace" font-size="10">' + esc(fmtMm(g.top)) + '</text>');
      parts.push('<path d="M70 120 L 18 150" stroke="#ff5a2a" stroke-width="1"/><circle cx="70" cy="120" r="2.2" fill="#ff5a2a"/>');
      parts.push('<text x="6" y="164" fill="#f3eee3" font-family="IBM Plex Mono, monospace" font-size="9" letter-spacing="0.8">' + (isBeard ? "BEARD" : "SIDES") + '</text>' +
        '<text x="6" y="176" fill="#ff7a52" font-family="IBM Plex Mono, monospace" font-size="10">' + esc(isBeard && s.beard ? fmtMm(s.beard.length_mm) : fmtMm(g.sides)) + '</text>');
      if (fade !== "none") {
        parts.push('<text x="6" y="192" fill="#ff7a52" font-family="IBM Plex Mono, monospace" font-size="8.5" letter-spacing="1">' + esc(fade.toUpperCase()) + (fade === "taper" ? "" : " FADE") + '</text>');
      }
    }

    var label = style.name + ": profile drawn from its spec. Top " + fmtMm(g.top) + ", sides " + fmtMm(g.sides) +
      (fade !== "none" ? ", " + fade + " fade" : "") + ".";
    return '<svg class="tcv-svg" viewBox="0 0 210 262" role="img" aria-label="' + esc(label) + '" preserveAspectRatio="xMidYMid slice">' + parts.join("") + "</svg>";
  }
  function fmtMm(mm) {
    mm = Number(mm) || 0;
    if (mm >= 100) return (mm / 10).toFixed(0) + " cm";
    return (Math.round(mm * 10) / 10) + " mm";
  }

  function photo(style) {
    var p = PHOTOS[style.id];
    if (p) return { url: photoUrl(p[0], 480), url2x: photoUrl(p[0], 720), credit: p[1], ai: false };
    if (AI[style.id]) { var u = AI_BASE + style.id + ".jpg"; return { url: u, url2x: u, credit: "AI-generated example", ai: true }; }
    return null;
  }

  // Photo if verified, otherwise the spec-drawn profile. Returns HTML.
  function media(style, opts) {
    opts = opts || {};
    var p = photo(style);
    if (p && opts.preferDrawing !== true) {
      return '<div class="tcv tcv-photo"><img src="' + p.url + '" srcset="' + p.url + ' 480w, ' + p.url2x + ' 720w" sizes="' + (opts.sizes || "320px") +
        '" alt="' + esc(style.name) + (p.ai ? ", AI-generated example image" : ", real example") + '" loading="' + (opts.eager ? "eager" : "lazy") + '" decoding="async" width="480" height="600">' +
        (p.ai ? '<span class="tcv-badge tcv-badge-ai">AI image</span><span class="tcv-credit">AI-generated example, not a real client</span></div>'
              : '<span class="tcv-badge">Real cut</span><span class="tcv-credit">Photo: ' + esc(p.credit) + ' / Unsplash</span></div>');
    }
    return '<div class="tcv tcv-draw">' + svg(style, opts) + '<span class="tcv-badge tcv-badge-spec">Spec view</span></div>';
  }

  root.TrueCutVisual = { svg: svg, photo: photo, media: media, photos: PHOTOS, ai: AI };
})(window);
