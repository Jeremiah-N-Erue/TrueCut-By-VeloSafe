/* ============================================================
   TrueCut by VeloSafe — prototype
   Two promises:
     · Find my match — face shape (estimated on-device) + hair
       texture + current length → ranked styles with reasons.
     · Keep my cut   — capture the cut you already wear, zone by
       zone, lock what must never change.
   Both end in a spec sheet a barber opens by link (#spec=…), and a
   shareable Look Card (before / after + QR to the spec sheet).
   Auto mode: two taps after the photo, then the best cut and its card.
   Photos never leave the device; links carry measurements only.
   ============================================================ */

const engine = window.TrueCutEngine.createEngine(window.TRUECUT_STYLES);
const ZONES = engine.zones; // top, sides, back, nape, fringe, crown
const ZONE_NAMES = { top: "Top", sides: "Sides", back: "Back", nape: "Nape", fringe: "Fringe", crown: "Crown" };
const FACE_SHAPES = ["oval", "round", "square", "heart", "oblong", "diamond", "triangle"];
const GROUPS = {
  straight: { label: "Straight", note: "1A–1C", subs: { "1A": "Fine, very straight", "1B": "Straight with some body", "1C": "Straight, coarse, slight bend" } },
  wavy: { label: "Wavy", note: "2A–2C", subs: { "2A": "Loose S-waves", "2B": "Defined S-waves", "2C": "Deep waves, some frizz" } },
  curly: { label: "Curly", note: "3A–3C", subs: { "3A": "Loose, glossy curls", "3B": "Springy ringlets", "3C": "Tight corkscrews" } },
  coily: { label: "Coily", note: "4A–4C", subs: { "4A": "Defined, tight coils", "4B": "Z-pattern coils", "4C": "Tightest coils, most shrinkage" } }
};
const GROUP_ICONS = {
  straight: '<path d="M14 6v28M20 6v28M26 6v28" />',
  wavy: '<path d="M12 6c4 4-4 8 0 12s-4 8 0 12M20 6c4 4-4 8 0 12s-4 8 0 12M28 6c4 4-4 8 0 12s-4 8 0 12" />',
  curly: '<path d="M14 6c6 0 6 6 0 6s-6 6 0 6 6 6 0 6-6 6 0 6M26 6c6 0 6 6 0 6s-6 6 0 6 6 6 0 6-6 6 0 6" />',
  coily: '<path d="M12 8l6 3-6 3 6 3-6 3 6 3-6 3 6 3M24 8l6 3-6 3 6 3-6 3 6 3-6 3 6 3" />'
};

/* ---------------- state ---------------- */
const state = {
  path: null,               // "match" | "keep"
  photos: {},               // front/side/back → dataURL (local only)
  shot: "front",
  landmarks: null,          // normalised face landmarks of the front photo
  frontSize: null,          // {w,h}
  faceGuess: null,
  faceShape: null,
  group: null,
  texture: null,
  lengths: { top: 4, sides: 1.5, back: 2 },
  gender: "",
  mode: "manual",           // "auto" | "manual"
  hairLen: null,            // auto mode: "short" | "medium" | "long"
  lastPayload: null,        // payload of the sheet on screen
  keepStyle: null,
  keepCustom: false,
  locked: new Set(),
  history: []
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function store(key, value) { try { localStorage.setItem("truecut:" + key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ } }

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------------- navigation ---------------- */
const PROGRESS = { "s-home": 0, "s-capture": 1, "s-profile": 2, "s-keep": 2, "s-results": 3, "s-tune": 3, "s-sheet": 4 };
function show(id, push = true) {
  const current = $(".screen.active");
  if (current && push && current.id !== id) state.history.push(current.id);
  $$(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
  const step = PROGRESS[id] || 0;
  $$("#progress span").forEach((s, i) => s.classList.toggle("on", i < step));
  window.scrollTo({ top: 0, behavior: "smooth" });
  const h = $("#" + id + " h1, #" + id + " h2");
  if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  if (id !== "s-capture") stopCamera();
}
$$("[data-back]").forEach((b) => b.addEventListener("click", () => {
  const prev = state.history.pop();
  show(prev || "s-home", false);
}));

/* ---------------- home ---------------- */
$$("[data-path]").forEach((b) => b.addEventListener("click", () => {
  state.path = b.dataset.path;
  setupCapture();
  show("s-capture");
}));

/* ---------------- capture ---------------- */
let stream = null;
const video = $("#video");
const photo = $("#photo");
const overlay = $("#overlay");

function setupCapture() {
  const keep = state.path === "keep";
  $("#cap-eyebrow").textContent = "Step 1 · " + (keep ? "Your cut today" : "Your photo");
  $("#h-capture").textContent = keep ? "Photograph your cut." : "Face the camera.";
  $("#cap-lead").textContent = keep
    ? "Go round your head: front, left, right and back, so your barber sees exactly what to repeat. The front photo also reads your face shape."
    : "Go round your head: front, left, right and back, in good light with your hair visible. The front reads your face shape; the other angles show your texture, hairline and length.";
  $("#shots").hidden = false;
  $("#modePick").hidden = keep;
  $("#capNext").hidden = !keep;
  $("#capSkip").textContent = keep ? "Skip the photos and describe my cut" : "Skip the photo and choose by hand";
  state.shot = "front";
  refreshShots();
  updateCapNext();
}

function refreshShots() {
  $$(".shot").forEach((s) => {
    const k = s.dataset.shot;
    s.classList.toggle("done", !!state.photos[k]);
    s.classList.toggle("current", state.shot === k);
    s.style.backgroundImage = state.photos[k] ? `url(${state.photos[k]})` : "";
    s.setAttribute("aria-label", `${k} photo${state.photos[k] ? ", taken" : ""}${state.shot === k ? ", selected" : ""}`);
  });
  const done = SHOTS.filter((k) => state.photos[k]).length;
  $("#shotHint").textContent = done === SHOTS.length
    ? "360° view complete. TrueCut can see your hair from every side."
    : done ? `${done} of 4 angles taken. ${SHOT_TIPS[state.shot]}`
    : "360° view: front, left, right and back. Only the front is needed, but every extra angle helps TrueCut read your hair.";
}
const SHOTS = ["front", "left", "right", "back"];
const SHOT_TIPS = {
  front: "Face the camera, face inside the outline.",
  left: "Turn your head to the right so the camera sees your left side and ear.",
  right: "Turn your head to the left so the camera sees your right side and ear.",
  back: "Ask someone to photograph the back of your head, or skip it."
};
const facingFor = (shot) => (shot === "back" ? "environment" : "user");
$$(".shot").forEach((s) => s.addEventListener("click", () => {
  const prev = state.shot;
  state.shot = s.dataset.shot;
  refreshShots();
  if (state.photos[state.shot]) drawPhoto(state.photos[state.shot]);
  else if (stream && facingFor(prev) !== facingFor(state.shot)) { stopCamera(); startCamera(); }
  else if (stream) { photo.hidden = true; video.hidden = false; clearOverlay(); status(SHOT_TIPS[state.shot]); }
}));

function updateCapNext() {
  const ready = !!state.photos.front;
  $("#capNext").disabled = !ready;
  $("#capAuto").disabled = !ready;
  $("#capManual").disabled = !ready;
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    status("This browser can’t open the camera. Upload a photo instead.");
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facingFor(state.shot), width: { ideal: 1280 }, height: { ideal: 1280 } },
      audio: false
    });
    video.srcObject = stream;
    video.classList.toggle("mirror", facingFor(state.shot) === "user");
    video.hidden = false; photo.hidden = true;
    $("#camEmpty").hidden = true; $("#camGuide").hidden = state.shot !== "front";
    $("#camStart").hidden = true; $("#camSnap").hidden = false;
    clearOverlay();
    status(state.shot === "front" ? "Line your face up with the outline, then take the photo." : SHOT_TIPS[state.shot]);
  } catch (err) {
    status("Camera unavailable or permission declined. You can upload a photo instead.");
  }
}
function stopCamera() {
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  video.hidden = true;
  $("#camSnap").hidden = true;
  $("#camStart").hidden = false;
  $("#camGuide").hidden = true;
}
function status(text, html) {
  const el = $("#camStatus");
  el.hidden = !text;
  if (html) el.innerHTML = text; else el.textContent = text || "";
}

$("#camStart").addEventListener("click", startCamera);
$("#camSnap").addEventListener("click", () => {
  if (!video.videoWidth) return;
  const c = document.createElement("canvas");
  const scale = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight));
  c.width = Math.round(video.videoWidth * scale);
  c.height = Math.round(video.videoHeight * scale);
  const ctx = c.getContext("2d");
  if (video.classList.contains("mirror")) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, 0, 0, c.width, c.height);
  acceptPhoto(c.toDataURL("image/jpeg", 0.88));
});
$("#fileInput").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const scale = Math.min(1, 900 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      acceptPhoto(c.toDataURL("image/jpeg", 0.88)); // re-encoding drops the photo's location metadata
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

function drawPhoto(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      photo.width = img.width; photo.height = img.height;
      photo.getContext("2d").drawImage(img, 0, 0);
      overlay.width = img.width; overlay.height = img.height;
      photo.hidden = false; video.hidden = true;
      $("#camEmpty").hidden = true; $("#camGuide").hidden = true;
      clearOverlay();
      resolve(img);
    };
    img.src = url;
  });
}
function clearOverlay() { overlay.getContext("2d").clearRect(0, 0, overlay.width, overlay.height); }

async function acceptPhoto(url) {
  const which = state.shot;
  state.photos[which] = url;
  const img = await drawPhoto(url);
  if (which === "front") {
    state.frontSize = { w: img.width, h: img.height };
    status("Reading your face shape on this device…");
    const res = await analyseFace(img);
    if (res) {
      state.landmarks = res.points;
      state.faceGuess = res.shape;
      state.faceShape = state.faceShape || res.shape;
      drawLandmarkHint(res.points);
      status(`<b>Face found.</b> Estimated face shape: ${esc(cap(res.shape))}. You can change it next.`, true);
    } else {
      state.landmarks = null;
      status("We couldn’t read a face in this photo. You can still continue and choose your face shape by hand.");
    }
  } else {
    status(`${cap(which)} photo saved on this device.`);
  }
  // 360°: move on to the next angle not yet taken, keeping the camera on when it can.
  const next = SHOTS.find((k) => !state.photos[k]);
  if (next) {
    const camWas = !!stream;
    const flip = facingFor(which) !== facingFor(next);
    state.shot = next;
    if (camWas) {
      if (flip) { stopCamera(); }
      else {
        setTimeout(() => {
          if (!stream || state.shot !== next) return;
          photo.hidden = true; video.hidden = false; clearOverlay();
          status(`${cap(which)} saved. Next: ${SHOT_TIPS[next]}`);
        }, 1400);
      }
    }
  } else if (stream) stopCamera();
  refreshShots();
  updateCapNext();
  aiPrefetchAnalyse();
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------------- on-device face analysis (MediaPipe) ---------------- */
let landmarkerPromise = null;
function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
      const vision = await import(base + "/vision_bundle.mjs");
      const files = await vision.FilesetResolver.forVisionTasks(base + "/wasm");
      return vision.FaceLandmarker.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "CPU"
        },
        runningMode: "IMAGE",
        numFaces: 1
      });
    })().catch((err) => { landmarkerPromise = null; throw err; });
  }
  return landmarkerPromise;
}

async function analyseFace(img) {
  try {
    const lm = await getLandmarker();
    const out = lm.detect(img);
    const pts = out && out.faceLandmarks && out.faceLandmarks[0];
    if (!pts) return null;
    return { points: pts.map((p) => ({ x: p.x, y: p.y })), shape: classifyFace(pts, img.width, img.height) };
  } catch (err) {
    return null;
  }
}

/* Face shape from landmark proportions. A heuristic estimate, always
   shown to the user to confirm or change. */
function classifyFace(p, w, h) {
  const P = (i) => ({ x: p[i].x * w, y: p[i].y * h });
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const length = d(P(10), P(152));
  const cheek = d(P(234), P(454));
  const jaw = d(P(172), P(397));
  const brow = d(P(54), P(284));
  const r = length / cheek;
  const jawR = jaw / cheek, browR = brow / cheek;
  if (r >= 1.36) return "oblong";
  if (r < 1.12) return jawR > 0.86 ? "square" : "round";
  if (browR > jawR * 1.12 && jawR < 0.82) return "heart";
  if (cheek > brow * 1.14 && cheek > jaw * 1.2) return "diamond";
  if (jawR > browR * 1.06) return "triangle";
  if (jawR > 0.88) return "square";
  return "oval";
}

function drawLandmarkHint(points) {
  const ctx = overlay.getContext("2d");
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  ctx.fillStyle = "rgba(255,90,42,0.9)";
  const outline = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  ctx.strokeStyle = "rgba(255,90,42,0.75)";
  ctx.lineWidth = Math.max(2, overlay.width / 300);
  ctx.beginPath();
  outline.forEach((i, n) => {
    const x = points[i].x * overlay.width, y = points[i].y * overlay.height;
    if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
}

$("#capNext").addEventListener("click", () => { buildKeep(); show("s-keep"); applyAnalysis(); });
$("#capAuto").addEventListener("click", () => { state.mode = "auto"; buildProfile(); show("s-profile"); applyAnalysis(); });
$("#capManual").addEventListener("click", () => { state.mode = "manual"; buildProfile(); show("s-profile"); applyAnalysis(); });
$("#capSkip").addEventListener("click", () => {
  if (state.path === "match") { state.mode = "manual"; buildProfile(); show("s-profile"); }
  else { buildKeep(); show("s-keep"); }
});

/* ---------------- profile (match) ---------------- */
const LEN_PRESETS = {
  short: { top: 4, sides: 1.5, back: 2 },
  medium: { top: 15, sides: 10, back: 12 },
  long: { top: 35, sides: 30, back: 32 }
};

function applyMode() {
  const auto = state.mode === "auto";
  const sec = $("#s-profile");
  sec.classList.toggle("auto", auto);
  sec.classList.toggle("has-face", !!state.faceGuess);
  $("#profileEyebrow").textContent = auto ? "Step 2 · Two quick taps" : "Step 2 · About you";
  $("#h-profile").textContent = auto ? "Tell us about your hair." : "Your face and hair.";
  $("#autoLead").textContent = state.faceGuess
    ? `We read your face shape from your photo (${state.faceGuess}). Two quick taps and we’ll pick your best cut.`
    : "Pick your face shape and hair type, and we’ll pick your best cut.";
  $("#toResults").textContent = auto ? "Show my best look" : "Show my matches";
  validateProfile();
}
$("#toManual").addEventListener("click", () => { state.mode = "manual"; applyMode(); });
$$("#lenChips .chip").forEach((c) => c.addEventListener("click", () => {
  state.hairLen = c.dataset.len;
  state.lengths = Object.assign({}, LEN_PRESETS[state.hairLen]);
  $$("#lenChips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
  ["top", "sides", "back"].forEach((z) => {
    const i = $("#len-" + z); if (i) { i.value = state.lengths[z]; $("#out-" + z).textContent = state.lengths[z] + " cm"; }
  });
  validateProfile();
}));

function buildProfile() {
  const est = $("#faceEstimate");
  if (state.faceGuess) {
    est.hidden = false;
    $("#faceGuess").textContent = cap(state.faceGuess);
    $("#faceWhy").textContent = "Estimated from your face’s proportions: length against cheekbone, jaw and brow width.";
  } else est.hidden = true;

  $("#faceChips").innerHTML = FACE_SHAPES.map((f) =>
    `<button class="chip" type="button" data-face="${f}" aria-pressed="${(state.faceShape || state.faceGuess) === f}">${cap(f)}</button>`).join("");
  $$("#faceChips .chip").forEach((c) => c.addEventListener("click", () => {
    state.faceShape = c.dataset.face;
    $$("#faceChips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    validateProfile();
  }));
  if (state.mode === "auto" && state.faceGuess && !state.faceShape) state.faceShape = state.faceGuess;

  renderTexturePicker($("#groupGrid"), $("#subChips"), $("#subHint"), validateProfile);

  $("#lengthSliders").innerHTML = ["top", "sides", "back"].map((z) => `
    <div class="slider-row">
      <label for="len-${z}">${ZONE_NAMES[z].toUpperCase()}</label>
      <input type="range" id="len-${z}" min="0" max="40" step="0.5" value="${state.lengths[z]}">
      <output for="len-${z}" id="out-${z}">${state.lengths[z]} cm</output>
    </div>`).join("");
  ["top", "sides", "back"].forEach((z) => {
    const input = $("#len-" + z);
    input.addEventListener("input", () => {
      state.lengths[z] = Number(input.value);
      $("#out-" + z).textContent = input.value + " cm";
    });
  });
  applyMode();
}

function renderTexturePicker(grid, subs, hint, onChange) {
  grid.innerHTML = Object.keys(GROUPS).map((g) => `
    <button class="tex" type="button" data-group="${g}" aria-pressed="${state.group === g}">
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${GROUP_ICONS[g]}</svg>
      <span><b>${GROUPS[g].label}</b><span>${GROUPS[g].note}</span></span>
    </button>`).join("");
  const renderSubs = () => {
    if (!state.group) { subs.innerHTML = ""; hint.textContent = "Pick the closest group, then the type."; return; }
    const s = GROUPS[state.group].subs;
    subs.innerHTML = Object.keys(s).map((k) =>
      `<button class="chip" type="button" data-tex="${k}" aria-pressed="${state.texture === k}">${k} · ${s[k]}</button>`).join("");
    hint.textContent = "Not sure? Pick the middle one. Texture decides which cuts are safe to suggest.";
    $$("[data-tex]", subs).forEach((c) => c.addEventListener("click", () => {
      state.texture = c.dataset.tex;
      $$("[data-tex]", subs).forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
      onChange();
    }));
  };
  $$("[data-group]", grid).forEach((b) => b.addEventListener("click", () => {
    state.group = b.dataset.group;
    if (!state.texture || !GROUPS[state.group].subs[state.texture]) state.texture = Object.keys(GROUPS[state.group].subs)[1];
    $$("[data-group]", grid).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderSubs();
    onChange();
  }));
  renderSubs();
}

function validateProfile() {
  const needLen = state.mode === "auto" && !state.hairLen;
  $("#toResults").disabled = !(state.faceShape && state.texture) || needLen;
}
$$("#genderChips .chip").forEach((c) => c.addEventListener("click", () => {
  state.gender = c.dataset.gender;
  $$("#genderChips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
}));

/* ---------------- results (match) ---------------- */
$("#toResults").addEventListener("click", () => {
  const top = renderResults();
  show("s-results");
  if (state.mode === "auto" && top) setTimeout(() => openLookCard({ style: top.style, result: top }), 350);
});

function fullLengths() {
  const l = state.lengths;
  return { top: l.top, sides: l.sides, back: l.back, nape: Math.max(0, l.back * 0.8), fringe: l.top, crown: l.top };
}

function renderResults() {
  const rec = engine.recommend({
    texture: state.texture,
    faceShape: state.faceShape,
    lengths: fullLengths(),
    gender: state.gender || null,
    limit: 200
  });
  // Haircut matches only: beard shapes are grooming add-ons, not a cut to match a face to.
  let list = rec.results.filter((r) => r.style.category !== "beard");
  // "Show me" is a filter, not a score: keep the chosen range plus unisex cuts.
  if (state.gender) list = list.filter((r) => r.style.gender_presentation === state.gender || r.style.gender_presentation === "any");
  list.forEach((r) => { r.reasons = r.reasons.filter((x) => !/^Catalogued as/.test(x)); });
  if (state.mode === "manual" && $("#lowMaint").checked) list = list.filter((r) => r.maintenance >= 6);
  if (state.mode === "manual" && $("#readyNow").checked) list = list.filter((r) => r.weeksNeeded === 0);
  const top = list.slice(0, 6);
  store("lastMatch", { texture: state.texture, face: state.faceShape, ids: top.map((r) => r.style.id) });

  $("#resultsLead").textContent = top.length
    ? `Ranked for a ${state.faceShape} face and ${state.texture} hair, from ${rec.total} styles that suit your texture.`
    : "Nothing fits every filter. Try turning off one of the preferences.";
  $("#blockedNote").textContent = rec.blockedCount
    ? `${rec.blockedCount} styles were left out because they don’t work on ${state.texture} hair. TrueCut never suggests them.`
    : "";

  lastResults = top;
  $("#results").innerHTML = top.map((r, i) => {
    const s = r.style;
    const circ = 2 * Math.PI * 27;
    const ready = r.weeksNeeded === 0;
    return `
    <article class="result${i === 0 ? " top-pick" : ""}">
      <div class="result-top">
        <div class="score" aria-label="Match score ${r.score} out of 100">
          <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="rgba(243,238,227,.12)" stroke-width="5"/><circle cx="32" cy="32" r="27" fill="none" stroke="#ff5a2a" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(circ * r.score / 100).toFixed(1)} ${circ.toFixed(1)}"/></svg>
          <b>${r.score}</b>
        </div>
        <div>
          <p class="meta">#${i + 1} · ${esc(s.category_label)}</p>
          <h3>${esc(s.name)}</h3>
        </div>
      </div>
      <ul>${r.reasons.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <span class="pill ${ready ? "ready" : ""}">${ready ? "Ready now" : "Grow " + r.weeksNeeded + " wk" + (r.weeksNeeded === 1 ? "" : "s")}</span><span class="pill">Trim every ${r.maintenance} wks</span>
      <div class="row">
        <button class="btn btn-card" type="button" data-card="${i}">Look card</button>
        ${state.landmarks ? `<button class="btn" type="button" data-preview="${esc(s.id)}">Preview on me</button>` : ""}
        <button class="btn btn-primary" type="button" data-sheet="${esc(s.id)}">Spec sheet</button>
      </div>
    </article>`;
  }).join("");

  $$("[data-preview]").forEach((b) => b.addEventListener("click", () => openPreview(engine.byId[b.dataset.preview])));
  $$("[data-sheet]").forEach((b) => b.addEventListener("click", () => openMatchSheet(engine.byId[b.dataset.sheet])));
  $$("[data-card]").forEach((b) => b.addEventListener("click", () => {
    const r = lastResults[Number(b.dataset.card)];
    if (r) openLookCard({ style: r.style, result: r });
  }));
  return top[0] || null;
}
let lastResults = [];

$("#toKeepFromResults").addEventListener("click", () => { state.path = "keep"; buildKeep(); show("s-keep"); });

/* ---------------- guide preview on the user's photo ---------------- */
let previewStyle = null;
async function openPreview(style) {
  previewStyle = style;
  $("#previewTitle").textContent = style.name;
  const c = $("#previewCanvas");
  const img = new Image();
  img.onload = () => {
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    drawGuide(ctx, style, img.width, img.height);
  };
  img.src = state.photos.front;
  $("#previewDialog").showModal();
}
$("#previewClose").addEventListener("click", () => $("#previewDialog").close());
$("#previewSheet").addEventListener("click", () => { $("#previewDialog").close(); if (previewStyle) openMatchSheet(previewStyle); });

function drawGuide(ctx, style, w, h) {
  const p = state.landmarks;
  const P = (i) => ({ x: p[i].x * w, y: p[i].y * h });
  const top = P(10), chin = P(152), L = P(234), R = P(454), brow = P(105), nose = P(2);
  const H = chin.y - top.y;                 // landmark face height
  const mm = H / 165;                       // ≈ px per mm (forehead landmark to chin ≈ 165 mm)
  const cx = (L.x + R.x) / 2;
  const halfW = (R.x - L.x) / 2;
  const hairline = top.y - H * 0.06;
  const skull = top.y - H * 0.42;
  const g = style.spec.guard_mm;
  const fade = style.spec.fade_type;
  const lw = Math.max(2, w / 260);
  const font = Math.max(13, Math.round(w / 34));

  ctx.save();
  ctx.lineWidth = lw;
  ctx.font = `500 ${font}px "IBM Plex Mono", monospace`;
  ctx.textBaseline = "middle";

  const label = (text, x, y, color, align = "left") => {
    ctx.textAlign = align;
    const pad = font * 0.4;
    const tw = ctx.measureText(text).width;
    const bx = align === "left" ? x : align === "right" ? x - tw - pad * 2 : x - tw / 2 - pad;
    ctx.fillStyle = "rgba(15,14,12,0.82)";
    ctx.fillRect(bx, y - font * 0.75, tw + pad * 2, font * 1.5);
    ctx.fillStyle = color;
    ctx.fillText(text, align === "left" ? x + pad : align === "right" ? x - pad : x, y);
  };
  const legend = [];

  // Sides / fade line
  const fadeY = {
    none: null, taper: nose.y, low: brow.y + H * 0.04, drop: brow.y + H * 0.02, burst: brow.y,
    temple: brow.y - H * 0.06, mid: brow.y - H * 0.1, skin: brow.y - H * 0.1, high: brow.y - H * 0.24
  }[fade];
  const sideL = L.x - halfW * 0.28, sideR = R.x + halfW * 0.28;
  if (fadeY != null) {
    ctx.fillStyle = "rgba(255,90,42,0.18)";
    ctx.fillRect(sideL, fadeY, L.x - sideL + halfW * 0.06, nose.y + H * 0.1 - fadeY);
    ctx.fillRect(R.x - halfW * 0.06, fadeY, sideR - R.x + halfW * 0.06, nose.y + H * 0.1 - fadeY);
    ctx.setLineDash([lw * 4, lw * 3]);
    ctx.strokeStyle = "#ff5a2a";
    ctx.beginPath(); ctx.moveTo(sideL, fadeY); ctx.lineTo(L.x + halfW * 0.1, fadeY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R.x - halfW * 0.1, fadeY); ctx.lineTo(sideR, fadeY); ctx.stroke();
    ctx.setLineDash([]);
    label(`${fade.toUpperCase()} FADE`, sideR, fadeY - font, "#ff5a2a", "right");
    legend.push(["#ff5a2a", `${cap(fade)} fade starts here: ${style.spec.fade_start_landmark}.`]);
  }
  label(`SIDES ${g.sides} mm`, sideL, (fadeY || brow.y) + H * 0.12, "#f3eee3");
  legend.push(["#f3eee3", `Sides cut to ${g.sides} mm (${style.spec.guard_numbers.sides.us} US / ${style.spec.guard_numbers.sides.uk} UK).`]);

  // Top length bracket
  const topPx = Math.min(H * 0.55, g.top * mm);
  const headTop = skull;
  ctx.strokeStyle = "#b3e88a";
  ctx.beginPath();
  ctx.moveTo(cx - halfW * 0.5, headTop); ctx.lineTo(cx + halfW * 0.5, headTop);
  ctx.moveTo(cx - halfW * 0.5, headTop - topPx); ctx.lineTo(cx + halfW * 0.5, headTop - topPx);
  ctx.moveTo(cx, headTop); ctx.lineTo(cx, headTop - topPx);
  ctx.stroke();
  label(`TOP ${g.top} mm`, cx + halfW * 0.55, headTop - topPx / 2, "#b3e88a");
  legend.push(["#b3e88a", `Top left at ${g.top} mm${g.top > 25 ? ", scissor cut" : ""}.`]);

  // Fringe
  if (g.fringe >= 30) {
    const fy = Math.min(brow.y, hairline + g.fringe * mm * 0.6);
    ctx.strokeStyle = "#e9c46a";
    ctx.setLineDash([lw * 2, lw * 2]);
    ctx.beginPath(); ctx.moveTo(cx - halfW * 0.7, fy); ctx.lineTo(cx + halfW * 0.7, fy); ctx.stroke();
    ctx.setLineDash([]);
    label(`FRINGE ${g.fringe} mm`, cx - halfW * 0.72, fy, "#e9c46a", "right");
    legend.push(["#e9c46a", `Fringe falls to about here at ${g.fringe} mm.`]);
  }
  ctx.restore();

  $("#previewLegend").innerHTML = legend.map(([c, t]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join("");
}

/* ---------------- keep my cut ---------------- */
function buildKeep() {
  const input = $("#keepSearch");
  input.value = state.keepStyle ? state.keepStyle.name : "";
  renderKeepResults(input.value);
  const tex = engine.textures;
  $("#keepTexture").innerHTML = tex.map((t) =>
    `<button class="chip" type="button" data-ktex="${t}" aria-pressed="${state.texture === t}">${t}</button>`).join("");
  $$("[data-ktex]").forEach((c) => c.addEventListener("click", () => {
    state.texture = c.dataset.ktex;
    $$("[data-ktex]").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
  }));
  validateKeep();
}
$("#keepSearch").addEventListener("input", (e) => renderKeepResults(e.target.value));

function renderKeepResults(q) {
  const box = $("#keepResults");
  if (!q.trim()) { box.innerHTML = '<p class="small">Start typing to see matches.</p>'; return; }
  const res = engine.search(q, { limit: 5 });
  let html = "";
  if (res.type === "fallback" && res.fallback) {
    html += `<p class="notice">No exact match. Closest ${esc(res.fallback.categoryLabel)} styles are below, or build it from scratch.</p>`;
  }
  html += res.results.slice(0, 5).map((r) => `
    <button class="search-item" type="button" data-kid="${esc(r.id)}" aria-pressed="${state.keepStyle && state.keepStyle.id === r.id}">
      <span><b>${esc(r.style.name)}</b><span>${esc(r.style.category_label)} · ${esc(r.style.suitable_textures[0])}–${esc(r.style.suitable_textures[r.style.suitable_textures.length - 1])}</span></span>
      <em>${r.score}% match</em>
    </button>`).join("");
  box.innerHTML = html;
  $$("[data-kid]", box).forEach((b) => b.addEventListener("click", () => {
    state.keepStyle = engine.byId[b.dataset.kid];
    state.keepCustom = false;
    $$("[data-kid]", box).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    validateKeep();
  }));
}
function validateKeep() { $("#toTune").disabled = !state.keepStyle; }

$("#toTune").addEventListener("click", () => { buildTune(); show("s-tune"); });
$("#keepCustom").addEventListener("click", () => { state.keepStyle = null; state.keepCustom = true; buildTune(); show("s-tune"); });

function buildTune() {
  const base = state.keepStyle;
  const g = base ? base.spec.guard_mm : { top: 30, sides: 6, back: 6, nape: 3, fringe: 25, crown: 28 };
  state.guard = Object.assign({}, g);
  $("#cutName").value = base ? "My " + base.name.toLowerCase() : "My usual cut";
  $("#tuneLead").textContent = base
    ? `Starting from “${base.name}”. Adjust each zone to match your cut today, and lock the zones a barber must never change.`
    : "Set each zone to match your cut today, and lock the zones a barber must never change.";
  $("#fadeType").value = base ? (base.spec.fade_type || "none") : "none";
  if (!$("#fadeType").value) $("#fadeType").value = "none";
  $("#guardSliders").innerHTML = ZONES.map((z) => `
    <div class="slider-row${state.locked.has(z) ? " locked" : ""}" id="row-${z}">
      <label for="g-${z}" data-lock="${z}" role="button" tabindex="0" aria-pressed="${state.locked.has(z)}" title="Tap to lock this zone">${ZONE_NAMES[z].toUpperCase()}</label>
      <input type="range" id="g-${z}" min="0" max="${z === "sides" || z === "nape" || z === "back" ? 60 : 300}" step="0.5" value="${g[z]}">
      <output id="go-${z}"></output>
    </div>`).join("");
  ZONES.forEach((z) => {
    const input = $("#g-" + z);
    const sync = () => {
      state.guard[z] = Number(input.value);
      const gl = engine.guardLabel(state.guard[z]);
      $("#go-" + z).innerHTML = `${state.guard[z]} mm<small>${gl.us === "scissor over comb" ? "scissor" : esc(gl.us) + " · " + esc(gl.uk)}</small>`;
    };
    input.addEventListener("input", sync);
    sync();
  });
  $$("[data-lock]").forEach((l) => {
    const toggle = (e) => {
      e.preventDefault();
      const z = l.dataset.lock;
      if (state.locked.has(z)) state.locked.delete(z); else state.locked.add(z);
      l.setAttribute("aria-pressed", String(state.locked.has(z)));
      $("#row-" + z).classList.toggle("locked", state.locked.has(z));
      toast(state.locked.has(z) ? `${ZONE_NAMES[z]} locked: your stylist must not change it.` : `${ZONE_NAMES[z]} unlocked.`);
    };
    l.addEventListener("click", toggle);
    l.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); });
  });
}

$("#buildKeep").addEventListener("click", () => {
  const payload = {
    v: 1, k: "keep",
    id: state.keepStyle ? state.keepStyle.id : null,
    n: ($("#cutName").value || "My usual cut").slice(0, 60),
    g: state.guard,
    f: $("#fadeType").value,
    p: $("#parting").value,
    l: $("#lineUp").value,
    t: state.texture,
    lk: Array.from(state.locked),
    b: $("#neverChange").value.slice(0, 400)
  };
  // Shorter links (and easier QR codes): leave out values that are the defaults.
  if (payload.p === "none") delete payload.p;
  if (payload.l === "natural hairline, no line-up") delete payload.l;
  if (!payload.lk.length) delete payload.lk;
  if (!payload.b) delete payload.b;
  if (!payload.id) delete payload.id;
  if (!payload.t) delete payload.t;
  store("lastKeep", payload);
  renderSheet(payload, false);
  show("s-sheet");
});

/* ---------------- spec sheets & links ---------------- */
function openMatchSheet(style) {
  const payload = { v: 1, k: "match", id: style.id, t: state.texture, fs: state.faceShape };
  renderSheet(payload, false);
  show("s-sheet");
}

function encode(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decode(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
let currentLink = "";

function buildKeepStyle(pl) {
  const zones = {};
  ZONES.forEach((z) => {
    const v = Number(pl.g && pl.g[z]);
    zones[z] = Number.isFinite(v) ? Math.max(0, Math.min(400, v)) : 12;
  });
  const lockedNames = (pl.lk || []).filter((z) => ZONES.includes(z)).map((z) => ZONE_NAMES[z].toLowerCase());
  const notes = [];
  notes.push("CLIENT’S OWN CUT: repeat exactly as written; do not restyle.");
  if (lockedNames.length) notes.push("LOCKED, do not change: " + lockedNames.join(", ") + ".");
  if (pl.b) notes.push("In the client’s words: “" + String(pl.b).slice(0, 400) + "”");
  const base = pl.id && engine.byId[pl.id];
  if (base && base.barber_notes) notes.push("Reference style notes: " + base.barber_notes);
  const style = engine.customSpec({
    templateId: base ? base.id : undefined,
    name: String(pl.n || "My usual cut").slice(0, 60),
    guard_mm: zones,
    fade_type: pl.f || "none",
    parting: pl.p || undefined,
    line_up: pl.l || undefined,
    texture: pl.t || undefined,
    barber_notes: notes.join(" "),
    consumer_description: "The client’s current cut, captured zone by zone so any barber can repeat it exactly."
  });
  style.category_label = "Keep my cut";
  style.cultural_origin = {
    region: "The client’s own cut",
    note: base ? "Starts from the library’s “" + base.name + "”, adjusted zone by zone to the cut the client wears today." : "Written from scratch: every zone was set by the client."
  };
  return style;
}

function specLink(pl) { return location.href.split("#")[0] + "#spec=" + encode(pl); }
function renderSheet(pl, barberView) {
  state.lastPayload = pl;
  currentLink = specLink(pl);
  let style, sheet;
  if (pl.k === "keep") {
    style = buildKeepStyle(pl);
  } else {
    style = engine.byId[pl.id];
    if (!style) { $("#sheetWrap").innerHTML = '<p class="notice">This spec sheet link is incomplete. Ask the client to share it again.</p>'; return; }
  }
  sheet = engine.specSheet(style, { link: "OPEN BY LINK · TRUECUT BY VELOSAFE" });
  let html = sheet.html
    .replace("<span>PROVISIONAL · CUSTOM</span>", "<span>CLIENT’S OWN CUT</span>")
    .replace('<span class="sp-stamp">CUSTOM SPEC</span>', '<span class="sp-stamp">KEEP MY CUT</span>');
  $("#sheetWrap").innerHTML = html;

  const photos = $("#keepPhotos");
  const shots = ["front", "left", "right", "side", "back"].filter((k) => state.photos[k]);
  if (!barberView && pl.k === "keep" && shots.length) {
    photos.hidden = false;
    photos.innerHTML = shots.map((k) => `<img src="${state.photos[k]}" alt="Your cut, ${k} view (kept on this device)">`).join("");
  } else photos.hidden = true;

  $("#barberBanner").hidden = !barberView;
  $("#shareSheet").hidden = barberView;
  $("#copySheet").hidden = barberView;
  $("#progress").style.visibility = barberView ? "hidden" : "visible";
  $("#sheetEyebrow").textContent = barberView ? "Spec sheet" : (pl.k === "keep" ? "Keep my cut · spec sheet" : "Your spec sheet");
  $("#h-sheet").innerHTML = barberView ? "Cut it <em>exactly</em> like this." : "Hand this to <em>any</em> stylist.";
  $("#restart").textContent = barberView ? "Try TrueCut yourself" : "Start again";
  $("#ctaCard").hidden = false;
  $("#sheetCard").hidden = barberView;
  $("#findCard").hidden = barberView;
  $("#findBarber").href = window.TrueCutLookCard ? window.TrueCutLookCard.findBarberUrl(style, pl.t || state.texture) : $("#findBarber").href;
  sheetStyle = style;
  document.title = style.name + " — TrueCut spec sheet";
}

let sheetStyle = null;
$("#sheetCard").addEventListener("click", () => {
  const pl = state.lastPayload;
  if (!pl || !sheetStyle) return;
  if (pl.k === "keep") openLookCard({ style: sheetStyle, keep: pl });
  else openLookCard({ style: sheetStyle });
});

$("#shareSheet").addEventListener("click", async () => {
  if (navigator.share) {
    try { await navigator.share({ title: "My TrueCut spec sheet", text: "Here’s exactly how I want my cut:", url: currentLink }); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  copyLink();
});
$("#copySheet").addEventListener("click", copyLink);
async function copyLink() {
  try { await navigator.clipboard.writeText(currentLink); toast("Link copied. Send it to your stylist or barber."); }
  catch (e) { window.prompt("Copy this link for your barber:", currentLink); }
}
$("#printSheet").addEventListener("click", () => window.print());
$("#restart").addEventListener("click", () => {
  if (location.hash) history.replaceState(null, "", location.pathname);
  document.title = "Try the prototype — TrueCut by VeloSafe";
  state.history = [];
  $("#shareSheet").hidden = false;
  $("#copySheet").hidden = false;
  $("#progress").style.visibility = "visible";
  show("s-home", false);
});

/* ---------------- Look Card ---------------- */
let cardState = null;
let cardCanvas = null;

function faceRoi() {
  const p = state.landmarks;
  if (!p) return null;
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
  p.forEach((q) => { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
  const fw = x1 - x0, fh = y1 - y0;
  // widen for hair and shoulders: hair sits above the forehead landmark
  return { x: x0 - fw * 0.35, y: y0 - fh * 0.55, w: fw * 1.7, h: fh * 1.85 };
}

function shortSpec(style) {
  const g = style.spec.guard_mm, gn = style.spec.guard_numbers || {};
  const f = style.spec.fade_type;
  const fmt = (mm) => mm >= 100 ? (mm / 10).toFixed(0) + " cm" : (Math.round(mm * 10) / 10) + " mm";
  const out = [];
  const sidesNum = gn.sides && gn.sides.us && !/scissor/.test(gn.sides.us) ? ` (${gn.sides.us.replace(/\s*\(.*\)/, "")})` : "";
  out.push(`SIDES ${fmt(g.sides)}${sidesNum}`);
  out.push(`TOP ${fmt(g.top)}`);
  if (f && f !== "none") out.push(`${f.toUpperCase()} FADE`);
  else if (g.fringe >= 30) out.push(`FRINGE ${fmt(g.fringe)}`);
  return out;
}

const svgFile = (svg) => svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="524" ');
/* The "after" panel always shows the same person: the user's own photo with
   the cut drawn on it (zone lengths and fade line). Never another person. */
function guideOnPhoto(style) {
  return new Promise((resolve) => {
    if (!state.photos.front || !state.landmarks) { resolve(null); return; }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      try { drawGuide(ctx, style, img.width, img.height); } catch (e) { /* draw what we can */ }
      resolve(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => resolve(null);
    img.src = state.photos.front;
  });
}

function afterVisual(style) {
  const V = window.TrueCutVisual;
  const p = V && V.photo(style);
  const fallback = V ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgFile(V.svg(style))) : null;
  const v = afterVisualRaw(style, V, p);
  if (v.kind !== "svg") v.fallback = fallback;
  return v;
}
function afterVisualRaw(style, V, p) {
  if (p && !p.ai) {
    const id = V.photos[style.id][0];
    return {
      src: `https://images.unsplash.com/photo-${id}?w=720&h=900&fit=crop&crop=faces,edges&q=80`,
      cors: true, kind: "photo", badge: "REFERENCE LOOK", credit: `Photo: ${p.credit} / Unsplash`, roi: { x: 0.08, y: 0.05, w: 0.84, h: 0.8 }
    };
  }
  if (p && p.ai) return { src: p.url, kind: "ai", badge: "AI IMAGE", credit: "AI-generated example" };
  if (V) return { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgFile(V.svg(style))), kind: "svg", badge: "SPEC VIEW" };
  return {};
}

async function matchAfter(style) {
  const g = await guideOnPhoto(style);
  if (g) return { src: g, kind: "own", label: "YOUR MATCH", badge: "CUT GUIDE ON YOU", roi: faceRoi() };
  const V = window.TrueCutVisual;
  return { src: V ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgFile(V.svg(style))) : null, kind: "svg", label: "YOUR MATCH", badge: "SPEC VIEW" };
}

/* ---------------- AI: hair reading + after photo (opt-in) ----------------
   Only with the "Make my AI after photo" box ticked. Photos go to TrueCut's
   server step, which passes them to the image model and keeps nothing. */
const CFG = window.TRUECUT_CONFIG || {};
const AI = { url: CFG.SUPABASE_URL ? CFG.SUPABASE_URL + "/functions/v1/truecut-ai" : null, off: false, cache: new Map(), analysis: null, analysing: null, analysedKey: "" };
const aiOn = () => !!(AI.url && !AI.off && $("#aiConsent") && $("#aiConsent").checked);
$("#aiConsent").addEventListener("change", () => { if (aiOn()) aiPrefetchAnalyse(); });

function shrink(url, max = 1024, q = 0.86) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
async function aiImages(max) {
  const out = {};
  for (const k of ["front", "left", "right", "back"]) if (state.photos[k]) out[k] = await shrink(state.photos[k], max);
  return out;
}
async function aiCall(body) {
  const r = await fetch(AI.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_PUBLISHABLE_KEY || "" },
    body: JSON.stringify(Object.assign({ consent: true }, body))
  });
  const data = await r.json().catch(() => ({}));
  if (data.error === "not_configured") AI.off = true;
  if (!r.ok || !data.ok) throw Object.assign(new Error(data.message || "AI step failed"), { code: data.error });
  return data;
}
const photoKey = () => ["front", "left", "right", "back"].map((k) => (state.photos[k] ? state.photos[k].length + ":" + state.photos[k].slice(-24) : "-")).join("|");

function aiPrefetchAnalyse() {
  if (!aiOn() || !state.photos.front) return;
  const key = photoKey();
  if (AI.analysedKey === key && (AI.analysis || AI.analysing)) return;
  AI.analysedKey = key; AI.analysis = null;
  const p = aiImages(768).then((images) => aiCall({ action: "analyse", images }))
    .then((d) => { if (AI.analysedKey === key) AI.analysis = d.analysis; return d.analysis; })
    .catch(() => null)
    .finally(() => { if (AI.analysing === p) AI.analysing = null; applyAnalysis(); });
  AI.analysing = p;
}
const groupOf = (t) => (t ? { 1: "straight", 2: "wavy", 3: "curly", 4: "coily" }[t[0]] : null);
function applyAnalysis() {
  const note = $("#aiHairNote");
  if (!note) return;
  const onProfile = $("#s-profile").classList.contains("active") || !$("#s-profile").hidden;
  if (!aiOn() || !state.photos.front) { note.hidden = true; return; }
  if (AI.analysing && !AI.analysis) { note.hidden = false; note.innerHTML = "<b>Reading your hair from your photos…</b> You can carry on; we’ll fill in what we find."; return; }
  const a = AI.analysis;
  if (!a) { note.hidden = true; return; }
  if (AI.appliedKey !== AI.analysedKey) {
    AI.appliedKey = AI.analysedKey;
    if (a.texture && engine.textures.includes(a.texture)) { state.texture = a.texture; state.group = groupOf(a.texture); }
    const L = a.lengths_cm || {};
    ["top", "sides", "back"].forEach((z) => { if (Number.isFinite(L[z])) state.lengths[z] = L[z]; });
    if (Number.isFinite(L.top)) {
      const longest = Math.max(L.top || 0, L.back || 0);
      state.hairLen = longest >= 25 ? "long" : longest >= 9 ? "medium" : "short";
      $$("#lenChips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.len === state.hairLen)));
    }
    if (onProfile) {
      renderTexturePicker($("#groupGrid"), $("#subChips"), $("#subHint"), validateProfile);
      ["top", "sides", "back"].forEach((z) => { const i = $("#len-" + z); if (i) { i.value = state.lengths[z]; $("#out-" + z).textContent = state.lengths[z] + " cm"; } });
      validateProfile();
    }
    $$("[data-ktex]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.ktex === state.texture)));
  }
  const bits = [];
  if (a.texture) bits.push(`${a.texture} texture`);
  const L = a.lengths_cm || {};
  if (Number.isFinite(L.top)) bits.push(`top ${L.top} cm, sides ${L.sides} cm, back ${L.back} cm`);
  if (a.hairline) bits.push(`hairline ${String(a.hairline).toLowerCase()}`);
  note.hidden = false;
  note.innerHTML = `<b>From your photos:</b> ${esc(bits.join(" · "))}.${a.notes ? " " + esc(a.notes) : ""} Change anything that looks wrong.`;
}

async function aiAfter(style, keepPl) {
  const mode = keepPl ? "keep" : "match";
  const key = `${mode}|${style.id || "custom"}|${keepPl ? (keepPl.lk || []).join(",") : ""}|${photoKey()}`;
  if (AI.cache.has(key)) return AI.cache.get(key);
  const p = (async () => {
    const images = await aiImages(1024);
    const g = style.spec && style.spec.guard_mm;
    const spec = shortSpec(style).join(", ").toLowerCase() + (g ? `; top ${g.top} mm, sides ${g.sides} mm, back ${g.back} mm, nape ${g.nape} mm, fringe ${g.fringe} mm` : "");
    const d = await aiCall({
      action: "after", mode, images, texture: state.texture || "",
      locked: keepPl ? (keepPl.lk || []).map((z) => ZONE_NAMES[z]) : [],
      style: { name: style.name, description: style.consumer_description || "", spec, notes: keepPl && keepPl.b ? String(keepPl.b).slice(0, 180) : "" }
    });
    return d.image;
  })();
  AI.cache.set(key, p);
  p.catch(() => AI.cache.delete(key));
  return p;
}

function setCardAi(text, showBtn, busy) {
  const box = $("#cardAi");
  box.hidden = !text && !showBtn;
  $("#cardAiStatus").textContent = text || "";
  const b = $("#cardAiBtn");
  b.hidden = !showBtn; b.disabled = !!busy;
}
async function runCardAi() {
  if (!cardState || !state.photos.front) return;
  const cs = cardState;
  setCardAi(cs.pl.k === "keep" ? "Making your fresh-cut photo… about 10–20 seconds." : `Making your after photo with the ${cs.style.name}… about 10–20 seconds.`, false, true);
  try {
    const src = await aiAfter(cs.style, cs.pl.k === "keep" ? cs.pl : null);
    if (cardState !== cs) return;
    cs.o.after = { src, kind: "ai", label: cs.pl.k === "keep" ? "FRESH CUT" : "YOUR NEW CUT", badge: "AI PREVIEW", roi: { x: 0.04, y: 0.02, w: 0.92, h: 0.8 } };
    cs.aiDone = true;
    setCardAi("AI preview of you with this cut. Your photos were not stored.", false);
    $("#cardNote").textContent = "The right-hand panel is an AI preview made from your own photos: same face, only the hair changed. The QR code opens the spec sheet for your stylist or barber.";
    drawCard();
  } catch (e) {
    if (cardState !== cs) return;
    const msg = e.code === "not_configured" ? "AI previews are being switched on. For now the card shows the cut marked on your photo."
      : (e.message || "We couldn’t make your preview.") + " The card shows the cut marked on your photo instead.";
    setCardAi(msg, e.code !== "not_configured" && e.code !== "rate_limited", false);
  }
}
$("#cardAiBtn").addEventListener("click", () => {
  const box = $("#aiConsent");
  if (box && !box.checked) box.checked = true; // the button says what happens: tapping it is the opt-in
  runCardAi();
});

async function openLookCard(opts) {
  if (!window.TrueCutLookCard) { toast("The look card couldn’t load. Try again."); return; }
  const style = opts.style;
  let pl, o;
  if (opts.keep) {
    pl = opts.keep;
    const lockedNames = (pl.lk || []).map((z) => ZONE_NAMES[z]).filter(Boolean);
    const second = ["left", "right", "side", "back"].find((k) => state.photos[k]) || null;
    o = {
      path: "keep",
      before: state.photos.front || null,
      beforeRoi: faceRoi(),
      after: second
        ? { src: state.photos[second], kind: "own", label: second.toUpperCase(), badge: "MY CUT TODAY" }
        : { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgFile(window.TrueCutVisual.svg(style))), kind: "svg", label: "MY SPEC", badge: "SPEC VIEW" },
      title: pl.n || style.name,
      subline: lockedNames.length ? `Locked: ${lockedNames.join(", ")}` : "Repeat exactly · any barber",
      spec: shortSpec(style),
      reasons: pl.b ? [`“${String(pl.b).slice(0, 90)}”`] : ["Captured zone by zone, so no barber changes it."]
    };
  } else {
    pl = { v: 1, k: "match", id: style.id, t: state.texture, fs: state.faceShape };
    const r = opts.result || (lastResults.find((x) => x.style.id === style.id));
    const sub = [];
    if (r) sub.push(`${r.score}% match`);
    if (state.faceShape) sub.push(`${state.faceShape} face`);
    if (state.texture) sub.push(`${state.texture} hair`);
    o = {
      path: "match",
      before: state.photos.front || null,
      beforeRoi: faceRoi(),
      after: await matchAfter(style),
      title: style.name,
      subline: sub.join(" · "),
      spec: shortSpec(style),
      reasons: r ? r.reasons.slice(0, 3) : [style.consumer_description]
    };
  }
  o.link = specLink(pl);
  // Keep the QR easy to scan: the client's own words are printed on the card,
  // so a long note is left out of the QR link (the shared link keeps it).
  if (o.link.length > 480 && pl.b) o.link = specLink(Object.assign({}, pl, { b: "" }));
  o.site = location.host + location.pathname.replace(/\/[^/]*$/, "/");
  cardState = { o, style, pl, layout: "post" };
  $("#cardTitle").textContent = opts.keep ? "Your keep card" : "Your look card";
  $("#cardFind").href = window.TrueCutLookCard.findBarberUrl(style, pl.t || state.texture);
  $$("#cardLayout .chip").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.layout === "post")));
  const note = o.path === "match" && o.after.kind === "own" ? " The right-hand panel is your own photo with the cut marked on it: where the fade starts and how long each zone stays." : "";
  $("#cardNote").textContent = "Made on your device. Your photo is never uploaded. The QR code opens the spec sheet for your stylist or barber." + note;
  if (!$("#cardDialog").open) $("#cardDialog").showModal();
  drawCard();
  if (!state.photos.front) setCardAi("", false);
  else if (aiOn()) runCardAi();
  else if (AI.url && !AI.off) setCardAi("See yourself with this cut: TrueCut’s AI edits only your hair on your own photo. Your photos are sent securely and not stored.", true);
  else setCardAi("", false);
}

async function drawCard() {
  if (!cardState) return;
  const frame = $("#cardFrame");
  frame.innerHTML = '<p class="small">Making your card…</p>';
  try {
    cardCanvas = await window.TrueCutLookCard.render(Object.assign({}, cardState.o, { layout: cardState.layout }));
    let url;
    try { url = cardCanvas.toDataURL("image/jpeg", 0.9); }
    catch (e) { // a reference photo blocked export: fall back to the spec drawing
      cardState.o.after = { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgFile(window.TrueCutVisual.svg(cardState.style))), kind: "svg", badge: "SPEC VIEW" };
      cardCanvas = await window.TrueCutLookCard.render(Object.assign({}, cardState.o, { layout: cardState.layout }));
      url = cardCanvas.toDataURL("image/jpeg", 0.9);
    }
    frame.innerHTML = `<img src="${url}" alt="Look card: ${esc(cardState.o.title)}, before and after, with a QR code to the spec sheet">`;
  } catch (e) {
    frame.innerHTML = '<p class="small">The card couldn’t be drawn on this device.</p>';
  }
}
const cardName = () => "truecut-" + (cardState ? cardState.style.id || "look" : "look") + "-" + (cardState ? cardState.layout : "post");
$$("#cardLayout .chip").forEach((c) => c.addEventListener("click", () => {
  if (!cardState) return;
  cardState.layout = c.dataset.layout;
  $$("#cardLayout .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
  drawCard();
}));
$("#cardClose").addEventListener("click", () => $("#cardDialog").close());
$("#cardShare").addEventListener("click", async () => {
  if (!cardCanvas) return;
  const r = await window.TrueCutLookCard.share(cardCanvas, cardName(), "My TrueCut look. Scan the code for my exact spec.");
  if (r === "downloaded") toast("Card saved. Share it from your photos.");
});
$("#cardSave").addEventListener("click", async () => {
  if (!cardCanvas) return;
  await window.TrueCutLookCard.download(cardCanvas, cardName());
  toast("Card saved.");
});
$("#cardSheet").addEventListener("click", () => {
  if (!cardState) return;
  $("#cardDialog").close();
  if (cardState.pl.k === "match") openMatchSheet(cardState.style);
  else { renderSheet(cardState.pl, false); show("s-sheet"); }
});

/* ---------------- barber view: open a shared link ---------------- */
function openFromHash() {
  const m = location.hash.match(/^#spec=([A-Za-z0-9_-]+)$/);
  if (!m) return false;
  try {
    const pl = decode(m[1]);
    if (!pl || pl.v !== 1 || (pl.k !== "keep" && pl.k !== "match")) throw new Error("bad link");
    renderSheet(pl, true);
    show("s-sheet", false);
    return true;
  } catch (e) {
    toast("That spec sheet link couldn’t be read.");
    return false;
  }
}
window.addEventListener("hashchange", openFromHash);
openFromHash();

/* Warm up the face model once the person picks a path, so analysis is quick. */
$$("[data-path]").forEach((b) => b.addEventListener("click", () => { getLandmarker().catch(() => {}); }, { once: true }));
