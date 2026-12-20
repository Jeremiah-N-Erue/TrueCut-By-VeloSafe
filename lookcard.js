/* ============================================================
   TrueCut by VeloSafe — Look Card
   A shareable before/after card, drawn on the device:
     before  = the user's own photo (never uploaded)
     after   = the matched style's reference look (labelled), or,
               for Keep my cut, the user's own side/back photo
     + style name, match line, spec, reasons
     + QR code that opens the barber's spec sheet
     + "Made with TrueCut" stamp
   window.TrueCutLookCard.render(opts) → Promise<HTMLCanvasElement>
   window.TrueCutLookCard.share(canvas, name) / .download(canvas, name)
   window.TrueCutLookCard.findBarberUrl(style, texture)
   ============================================================ */
(function (root) {
  "use strict";

  var C = {
    ink: "#0f0e0c", ink2: "#17140f", ink3: "#1e1a14",
    bone: "#f3eee3", boneDim: "#cfc7b8", muted: "#9c9484", faint: "#6e6656",
    accent: "#ff5a2a", green: "#b3e88a", paper: "#efe8da", line: "rgba(243,238,227,0.14)"
  };
  var SERIF = '"Instrument Serif", Georgia, serif';
  var SANS = '"Instrument Sans", "Helvetica Neue", Arial, sans-serif';
  var MONO = '"IBM Plex Mono", Consolas, monospace';

  var LAYOUTS = {
    post: { w: 1080, h: 1350, pad: 64, headY: 64, panelY: 146, panelH: 516, titleY: 750, qr: 264 },
    story: { w: 1080, h: 1920, pad: 64, headY: 110, panelY: 220, panelH: 820, titleY: 1150, qr: 300 }
  };

  function loadImage(src, cors) {
    return new Promise(function (resolve) {
      if (!src) { resolve(null); return; }
      var img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('400 72px "Instrument Serif"'),
      document.fonts.load('600 28px "Instrument Sans"'),
      document.fonts.load('400 26px "Instrument Sans"'),
      document.fonts.load('500 22px "IBM Plex Mono"')
    ]).catch(function () {});
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Draw img to cover (dx,dy,dw,dh), keeping the region of interest
     roi = {x,y,w,h} (0–1 of the image) in view and centred. */
  function drawCover(ctx, img, dx, dy, dw, dh, roi) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var aspect = dw / dh;
    var r = roi || { x: 0, y: 0, w: 1, h: 1 };
    var rx = r.x * iw, ry = r.y * ih, rw = r.w * iw, rh = r.h * ih;
    var sw, sh;
    if (rw / rh > aspect) { sw = rw; sh = rw / aspect; } else { sh = rh; sw = rh * aspect; }
    if (sw > iw) { sw = iw; sh = sw / aspect; }
    if (sh > ih) { sh = ih; sw = sh * aspect; }
    var sx = rx + rw / 2 - sw / 2, sy = ry + rh / 2 - sh / 2;
    sx = Math.max(0, Math.min(iw - sw, sx));
    sy = Math.max(0, Math.min(ih - sh, sy));
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function chip(ctx, text, x, y, opts) {
    opts = opts || {};
    var size = opts.size || 18;
    ctx.font = "500 " + size + "px " + MONO;
    var padX = size * 0.75, h = size * 2;
    var w = ctx.measureText(text).width + padX * 2;
    if (opts.align === "right") x -= w;
    rr(ctx, x, y, w, h, opts.radius != null ? opts.radius : h / 2);
    ctx.fillStyle = opts.bg || "rgba(15,14,12,0.78)";
    ctx.fill();
    if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = opts.color || C.bone;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(text, x + padX, y + h / 2 + 1);
    return w;
  }

  function wrap(ctx, text, maxW, maxLines) {
    var words = String(text).split(/\s+/), lines = [], line = "";
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line); line = words[i];
        if (lines.length === maxLines) break;
      } else line = test;
    }
    if (lines.length < maxLines && line) lines.push(line);
    if (lines.length === maxLines && (lines.join(" ").length < String(text).length)) {
      var last = lines[maxLines - 1];
      while (ctx.measureText(last + "…").width > maxW && last.length) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/[\s,;:.]+$/, "") + "…";
    }
    return lines;
  }

  function logo(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 64, s / 64);
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.bone;
    ctx.beginPath(); ctx.arc(32, 32, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(32, 9); ctx.lineTo(32, 18); ctx.moveTo(32, 46); ctx.lineTo(32, 55);
    ctx.moveTo(9, 32); ctx.lineTo(18, 32); ctx.moveTo(46, 32); ctx.lineTo(55, 32);
    ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = C.accent;
    ctx.beginPath(); ctx.moveTo(22, 42); ctx.lineTo(42, 22); ctx.stroke();
    ctx.restore();
  }

  function drawQR(ctx, text, x, y, size) {
    if (!root.qrcode || !text) return false;
    var q;
    try { q = root.qrcode(0, "L"); q.addData(text); q.make(); } catch (e) { return false; }
    var n = q.getModuleCount();
    var quiet = 4;
    var cell = (size - 8) / (n + quiet * 2);       // fractional, snapped per module edge
    var ox = x + 4 + quiet * cell, oy = y + 4 + quiet * cell;
    rr(ctx, x, y, size, size, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.fillStyle = "#000000";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (!q.isDark(r, c)) continue;
      var x0 = Math.round(ox + c * cell), y0 = Math.round(oy + r * cell);
      ctx.fillRect(x0, y0, Math.round(ox + (c + 1) * cell) - x0, Math.round(oy + (r + 1) * cell) - y0);
    }
    return true;
  }

  function panel(ctx, img, x, y, w, h, opts) {
    ctx.save();
    rr(ctx, x, y, w, h, 26);
    ctx.clip();
    ctx.fillStyle = opts.bg || C.ink3;
    ctx.fillRect(x, y, w, h);
    if (img) {
      if (opts.contain) {
        var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        var s = Math.min(w / iw, h / ih) * 0.92;
        ctx.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
      } else drawCover(ctx, img, x, y, w, h, opts.roi);
    } else {
      ctx.fillStyle = C.muted;
      ctx.font = "400 26px " + SANS;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(opts.empty || "No photo", x + w / 2, y + h / 2);
    }
    // gentle bottom shade so labels stay legible
    var g = ctx.createLinearGradient(0, y + h * 0.6, 0, y + h);
    g.addColorStop(0, "rgba(15,14,12,0)");
    g.addColorStop(1, "rgba(15,14,12,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y + h * 0.6, w, h * 0.4);
    ctx.restore();
    ctx.strokeStyle = C.line; ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 26); ctx.stroke();
    chip(ctx, opts.label, x + 18, y + 18, { size: 17, bg: opts.labelBg || "rgba(15,14,12,0.8)", color: opts.labelColor || C.bone });
    if (opts.badge) chip(ctx, opts.badge, x + 18, y + h - 54, { size: 15, bg: opts.badgeBg || "rgba(15,14,12,0.82)", color: opts.badgeColor || C.boneDim });
    if (opts.credit) {
      ctx.font = "400 14px " + MONO; ctx.fillStyle = "rgba(243,238,227,0.75)";
      ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
      ctx.fillText(opts.credit, x + w - 16, y + h - 18);
    }
  }

  function render(o) {
    var L = LAYOUTS[o.layout] || LAYOUTS.post;
    var cv = document.createElement("canvas");
    cv.width = L.w; cv.height = L.h;
    var ctx = cv.getContext("2d");
    var after = o.after || {};
    return Promise.all([
      fontsReady(),
      loadImage(o.before, false),
      loadImage(after.src, !!after.cors)
    ]).then(function (res) {
      if (res[2] || !after.fallback) return res;
      // reference photo unavailable: use the spec drawing instead
      after = { src: after.fallback, kind: "svg", label: after.label, badge: "SPEC VIEW" };
      return loadImage(after.src, false).then(function (img) { res[2] = img; return res; });
    }).then(function (res) {
      var beforeImg = res[1], afterImg = res[2];
      var W = L.w, P = L.pad;

      // background
      ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, L.h);
      var bg = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 1.1);
      bg.addColorStop(0, "#2a2015"); bg.addColorStop(1, "rgba(15,14,12,0)");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, L.h);

      // header
      logo(ctx, P - 6, L.headY - 8, 56);
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      ctx.fillStyle = C.bone; ctx.font = "600 34px " + SANS;
      ctx.fillText("TrueCut", P + 58, L.headY + 26);
      ctx.fillStyle = C.muted; ctx.font = "500 15px " + MONO;
      ctx.fillText("BY VELOSAFE", P + 60, L.headY + 48);
      chip(ctx, o.path === "keep" ? "KEEP MY CUT" : "FIND MY MATCH", W - P, L.headY - 2, { size: 18, align: "right", bg: C.accent, color: C.ink });

      // panels
      var gap = 24, pw = (W - P * 2 - gap) / 2;
      panel(ctx, beforeImg, P, L.panelY, pw, L.panelH, {
        roi: o.beforeRoi, label: o.path === "keep" ? "FRONT" : "YOU TODAY", empty: "Your photo"
      });
      panel(ctx, afterImg, P + pw + gap, L.panelY, pw, L.panelH, {
        roi: after.roi, bg: C.ink3,
        label: after.label || "YOUR MATCH", labelBg: o.path === "keep" ? "rgba(15,14,12,0.8)" : C.accent,
        labelColor: o.path === "keep" ? C.bone : C.ink,
        badge: after.badge, badgeBg: after.kind === "ai" ? "#2f6fed" : null, badgeColor: after.kind === "ai" ? "#ffffff" : null,
        credit: after.credit
      });
      // arrow between panels
      var ax = P + pw + gap / 2, ay = L.panelY + L.panelH / 2;
      ctx.beginPath(); ctx.arc(ax, ay, 30, 0, Math.PI * 2);
      ctx.fillStyle = o.path === "keep" ? C.bone : C.accent; ctx.fill();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath();
      if (o.path === "keep") { // lock glyph
        ctx.strokeRect(ax - 10, ay - 2, 20, 15);
        ctx.beginPath(); ctx.arc(ax, ay - 4, 7, Math.PI, 0); ctx.stroke();
      } else {
        ctx.moveTo(ax - 11, ay); ctx.lineTo(ax + 11, ay);
        ctx.moveTo(ax + 3, ay - 8); ctx.lineTo(ax + 11, ay); ctx.lineTo(ax + 3, ay + 8);
        ctx.stroke();
      }
      ctx.lineCap = "butt";

      // title
      var y = L.titleY, maxW = W - P * 2;
      var size = 78;
      ctx.font = "400 " + size + "px " + SERIF;
      while (ctx.measureText(o.title).width > maxW && size > 52) { size -= 4; ctx.font = "400 " + size + "px " + SERIF; }
      var tl = wrap(ctx, o.title, maxW, 2);
      ctx.fillStyle = C.bone; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      tl.forEach(function (t, i) { ctx.fillText(t, P, y + i * size * 0.98); });
      y += (tl.length - 1) * size * 0.98 + 50;

      if (o.subline) {
        ctx.font = "500 23px " + MONO; ctx.fillStyle = C.accent;
        ctx.fillText(o.subline.toUpperCase(), P, y);
        y += 26;
      }

      // spec chips
      if (o.spec && o.spec.length) {
        var cx = P; y += 18;
        o.spec.forEach(function (s) {
          ctx.font = "500 19px " + MONO;
          var w = ctx.measureText(s).width + 30;
          if (cx + w > W - P) { cx = P; y += 50; }
          chip(ctx, s, cx, y, { size: 19, bg: C.ink3, border: C.line, color: C.boneDim, radius: 10 });
          cx += w + 10;
        });
        y += 40;
      }

      // reasons
      if (o.reasons && o.reasons.length) {
        y += 34;
        ctx.font = "400 26px " + SANS;
        o.reasons.slice(0, o.layout === "story" ? 3 : 2).forEach(function (r) {
          var lines = wrap(ctx, r, maxW - 30, 1);
          ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(P + 7, y - 9, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = C.boneDim; ctx.fillText(lines[0], P + 28, y);
          y += 42;
        });
      }

      // footer: QR + stamp
      var qs = L.qr, qy = L.h - P - qs;
      ctx.strokeStyle = C.line; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(P, qy - 28); ctx.lineTo(W - P, qy - 28); ctx.stroke();
      var hasQR = drawQR(ctx, o.link, P, qy, qs);
      var tx = hasQR ? P + qs + 36 : P;
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = C.bone; ctx.font = "600 32px " + SANS;
      ctx.fillText(o.path === "keep" ? "Stylist? Scan to cut it" : "Stylist? Scan for my", tx, qy + 52);
      ctx.fillText(o.path === "keep" ? "exactly like this." : "exact spec sheet.", tx, qy + 92);
      ctx.fillStyle = C.muted; ctx.font = "400 22px " + SANS;
      ctx.fillText("Lengths, guards and fade, in millimetres.", tx, qy + 132);
      // stamp
      var sy = qy + qs - 46;
      var sw = chip(ctx, "MADE WITH TRUECUT", tx, sy, { size: 17, bg: "transparent", border: C.accent, color: C.accent, radius: 8 });
      if (o.site) {
        ctx.font = "500 17px " + MONO; ctx.fillStyle = C.faint;
        ctx.textBaseline = "middle";
        var site = o.site;
        while (ctx.measureText(site).width > W - P - (tx + sw + 16) && site.length > 8) site = site.slice(0, -2);
        if (site !== o.site) site = site.replace(/.$/, "…");
        ctx.fillText(site, tx + sw + 16, sy + 18);
      }
      return cv;
    });
  }

  function toBlob(cv) {
    return new Promise(function (resolve) { cv.toBlob(function (b) { resolve(b); }, "image/png"); });
  }

  function download(cv, name) {
    return toBlob(cv).then(function (blob) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (name || "truecut-look-card") + ".png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      return "downloaded";
    });
  }

  function share(cv, name, text) {
    return toBlob(cv).then(function (blob) {
      var file = new File([blob], (name || "truecut-look-card") + ".png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: "My TrueCut look", text: text || "My TrueCut look card" })
          .then(function () { return "shared"; })
          .catch(function (e) { if (e && e.name === "AbortError") return "cancelled"; return download(cv, name); });
      }
      return download(cv, name);
    });
  }

  /* A maps search for barbers or salons near the user. Location stays with
     the user's own maps app: TrueCut never asks for or stores it. */
  function findBarberUrl(style, texture) {
    var fem = style && style.gender_presentation === "fem";
    var coily = /^4/.test(texture || "") || texture === "3C";
    var q;
    if (style && /braid|loc|twist|cornrow|knot/i.test((style.name || "") + " " + (style.category || ""))) q = "braiding and natural hair salon";
    else if (coily) q = fem ? "natural hair salon" : (style && style.gender_presentation === "masc" ? "barber shop afro hair" : "natural hair salon or barber");
    else q = fem ? "hair salon" : (style && style.gender_presentation === "masc" ? "barber shop" : "hair salon or barber");
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q + " near me");
  }

  root.TrueCutLookCard = { render: render, share: share, download: download, findBarberUrl: findBarberUrl };
})(window);
