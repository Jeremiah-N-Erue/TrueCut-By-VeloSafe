#!/usr/bin/env node
/* ============================================================
   TrueCut — style library validator
   ------------------------------------------------------------
   node scripts/validate.js

   Checks, in order:
     1. every record against data/style-schema.json
     2. no duplicate ids, and no duplicate names or aliases
     3. at least 25 styles per texture group (straight/wavy/curly/coily)
     4. every category in the schema is populated
     5. reasonable balance across the four texture groups
     6. every style produces a spec sheet with mm + US + UK guards
     7. texture is a hard filter in recommend()
     8. 30 sample searches (names, slang, misspellings, unknowns) resolve as expected
     9. data/styles.js is byte-identical in content to data/styles.json

   Exit code 0 = all green, 1 = at least one failure.
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const { createEngine } = require(path.join(__dirname, "..", "engine.js"));

const ROOT = path.join(__dirname, "..");
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "data/style-schema.json"), "utf8"));
const library = JSON.parse(fs.readFileSync(path.join(ROOT, "data/styles.json"), "utf8"));
const engine = createEngine(library);

let pass = 0;
const failures = [];
function ok(label, detail) { pass++; if (detail) console.log("  \u2713 " + label + " — " + detail); else console.log("  \u2713 " + label); }
function fail(label, detail) { failures.push(label + (detail ? " — " + detail : "")); console.log("  \u2717 " + label + (detail ? " — " + detail : "")); }
function section(title) { console.log("\n" + title); }
function head(title) { console.log("\n\u2500\u2500 " + title); }

/* ---------------------------------------------------------------- 1. schema */
/* A deliberately small JSON Schema subset: type, required, properties,
   additionalProperties:false, enum, items, minItems, uniqueItems, pattern,
   minimum, maximum, minLength, maxLength. Enough for this contract, no deps. */
function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (Number.isInteger(v)) return "integer";
  return typeof v;
}
function validate(node, sch, at, errs) {
  if (!sch || typeof sch !== "object") return;
  if (sch.type) {
    const types = Array.isArray(sch.type) ? sch.type : [sch.type];
    const actual = typeOf(node);
    const compatible = types.some((t) => t === actual || (t === "number" && actual === "integer"));
    if (!compatible) { errs.push(`${at}: expected ${types.join("|")}, got ${actual}`); return; }
  }
  if (sch.enum && !sch.enum.some((e) => e === node)) errs.push(`${at}: "${node}" not in enum`);
  if (typeof node === "string") {
    if (sch.minLength != null && node.length < sch.minLength) errs.push(`${at}: shorter than ${sch.minLength}`);
    if (sch.maxLength != null && node.length > sch.maxLength) errs.push(`${at}: longer than ${sch.maxLength}`);
    if (sch.pattern && !new RegExp(sch.pattern).test(node)) errs.push(`${at}: does not match ${sch.pattern}`);
  }
  if (typeof node === "number") {
    if (sch.minimum != null && node < sch.minimum) errs.push(`${at}: below minimum ${sch.minimum}`);
    if (sch.maximum != null && node > sch.maximum) errs.push(`${at}: above maximum ${sch.maximum}`);
  }
  if (Array.isArray(node)) {
    if (sch.minItems != null && node.length < sch.minItems) errs.push(`${at}: fewer than ${sch.minItems} items`);
    if (sch.uniqueItems && new Set(node.map((v) => JSON.stringify(v))).size !== node.length) errs.push(`${at}: duplicate items`);
    if (sch.items) node.forEach((v, i) => validate(v, sch.items, `${at}[${i}]`, errs));
  }
  if (typeOf(node) === "object") {
    (sch.required || []).forEach((k) => { if (!(k in node)) errs.push(`${at}: missing required "${k}"`); });
    Object.keys(node).forEach((k) => {
      if (sch.properties && !(k in sch.properties)) {
        if (sch.additionalProperties === false) errs.push(`${at}: unexpected property "${k}"`);
      } else if (sch.properties && sch.properties[k]) {
        validate(node[k], sch.properties[k], `${at}.${k}`, errs);
      }
    });
    if (sch.properties) {
      Object.keys(sch.properties).forEach((k) => {
        if (sch.properties[k].required === true) return;
        if (!(k in node) && (sch.required || []).includes(k)) return;
      });
    }
  }
}

head("1. Schema conformance");
const schemaErrors = [];
validate(library, {
  type: "object",
  required: ["version", "styles", "categories", "count"],
  properties: { version: { type: "string" }, count: { type: "integer" }, styles: { type: "array" }, categories: { type: "array" } }
}, "library", schemaErrors);
library.styles.forEach((style, i) => validate(style, schema, `styles[${i}] (${style.id || "?"})`, schemaErrors));

/* The schema is authoritative: check required-property coverage of the contract. */
const missingContract = (schema.required || []).filter((k) => !(k in schema.properties));
const topLevelDropped = library.styles.filter((s) => (schema.required || []).some((k) => !(k in s)));
if (missingContract.length) fail("schema declares required fields it does not define", missingContract.join(", "));
else ok("schema contract is self-consistent", `${schema.required.length} required fields defined`);
if (topLevelDropped.length) fail("records missing required fields", topLevelDropped.slice(0, 3).map((s) => s.id).join(", "));
else ok("every record carries every required field", `${library.styles.length} records`);
if (schemaErrors.length) fail("schema validation", schemaErrors.slice(0, 6).join(" | ") + (schemaErrors.length > 6 ? ` (+${schemaErrors.length - 6} more)` : ""));
else ok("all records validate against style-schema.json", `${library.styles.length} records, 0 errors`);
if (library.count !== library.styles.length) fail("library.count matches styles", `${library.count} vs ${library.styles.length}`);
else ok("library.count matches styles", String(library.count));

/* ---------------------------------------------------------------- 2. duplicates */
head("2. Unique ids, names and aliases");
const seenId = new Map(), seenName = new Map(), seenAlias = new Map();
const dupes = [];
library.styles.forEach((s) => {
  const id = s.id.toLowerCase();
  if (seenId.has(id)) dupes.push(`id "${s.id}" used twice`);
  seenId.set(id, s.id);
  const nm = engine.helpers.normalise(s.name);
  if (seenName.has(nm)) dupes.push(`name "${s.name}" duplicates ${seenName.get(nm)}`);
  seenName.set(nm, s.id);
  (s.aliases || []).forEach((a) => {
    const key = engine.helpers.normalise(a);
    if (seenAlias.has(key) && seenAlias.get(key) !== s.id) dupes.push(`alias "${a}" shared by ${seenAlias.get(key)} and ${s.id}`);
    if (seenName.has(key) && seenName.get(key) !== s.id) dupes.push(`alias "${a}" collides with the name of ${seenName.get(key)}`);
    seenAlias.set(key, s.id);
  });
});
if (dupes.length) fail("duplicates", dupes.slice(0, 6).join(" | ") + (dupes.length > 6 ? ` (+${dupes.length - 6} more)` : ""));
else ok("no duplicate ids, names or aliases", `${seenId.size} ids, ${seenName.size} names, ${seenAlias.size} aliases`);

/* ---------------------------------------------------------------- 3. texture coverage */
head("3. Texture coverage");
const groupCounts = engine.groups.reduce((acc, g) => { acc[g] = 0; return acc; }, {});
library.styles.forEach((s) => s.texture_groups.forEach((g) => { groupCounts[g] += 1; }));
engine.groups.forEach((g) => {
  if (groupCounts[g] >= 25) ok(`${g}: ${groupCounts[g]} styles`, "minimum 25 met");
  else fail(`${g}: only ${groupCounts[g]} styles`, "needs at least 25");
});

/* Every style must list suitable textures and block the rest with a reason. */
const texProblems = [];
library.styles.forEach((s) => {
  const all = engine.textures;
  const union = new Set([...s.suitable_textures, ...s.unsuitable_textures.map((u) => u.texture)]);
  if (union.size !== all.length) texProblems.push(`${s.id}: texture partition covers ${union.size}/12`);
  s.unsuitable_textures.forEach((u) => { if (s.suitable_textures.includes(u.texture)) texProblems.push(`${s.id}: ${u.texture} both suitable and unsuitable`); });
  if (new Set(s.suitable_textures).size !== s.suitable_textures.length) texProblems.push(`${s.id}: duplicate suitable texture`);
  if (s.texture_groups.length !== new Set(s.suitable_textures.map((t) => t[0] === "1" ? "straight" : t[0] === "2" ? "wavy" : t[0] === "3" ? "curly" : "coily")).size) texProblems.push(`${s.id}: texture_groups out of sync`);
});
if (texProblems.length) fail("texture partition", texProblems.slice(0, 4).join(" | "));
else ok("every style partitions all 12 textures (suitable + blocked with a reason)");

/* ---------------------------------------------------------------- 4. categories */
head("4. Category coverage");
const catCounts = {};
library.styles.forEach((s) => { catCounts[s.category] = (catCounts[s.category] || 0) + 1; });
schema.properties.category.enum.forEach((cat) => {
  if (catCounts[cat]) ok(`${cat}: ${catCounts[cat]} styles`);
  else fail(`${cat}: empty`);
});
const strayCats = Object.keys(catCounts).filter((c) => !schema.properties.category.enum.includes(c));
if (strayCats.length) fail("categories outside the schema enum", strayCats.join(", "));

/* ---------------------------------------------------------------- 5. balance */
head("5. Texture-group balance");
const counts = engine.groups.map((g) => groupCounts[g]);
const spread = Math.max(...counts) / Math.min(...counts);
if (spread <= 1.45) ok("groups are balanced", `${Math.min(...counts)}–${Math.max(...counts)} styles (ratio ${spread.toFixed(2)})`);
else fail("groups are unbalanced", `ratio ${spread.toFixed(2)}`);

/* ---------------------------------------------------------------- 6. spec sheets */
head("6. Spec sheets");
const specProblems = [];
library.styles.forEach((s) => {
  const sheet = engine.specSheet(s, { issueDate: "2026-12-17", number: "TC-TEST" });
  ["mm", "US", "UK"].forEach((needle) => { if (!sheet.html.includes(needle)) specProblems.push(`${s.id}: missing ${needle}`); });
  if (sheet.zones.length !== 6) specProblems.push(`${s.id}: ${sheet.zones.length} zones`);
  sheet.zones.forEach((z) => {
    if (!z.us || !z.uk) specProblems.push(`${s.id}: ${z.zone} missing a guard number`);
    if (!(z.mm >= 0)) specProblems.push(`${s.id}: ${z.zone} bad mm`);
  });
  ["front", "left", "right", "back", "top"].forEach((a) => {
    if (!s.spec.per_angle_notes[a] || s.spec.per_angle_notes[a].length < 6) specProblems.push(`${s.id}: angle ${a} empty`);
  });
  if (s.growth_weeks_max !== Math.max(...Object.values(s.growth_weeks_needed))) specProblems.push(`${s.id}: growth_weeks_max mismatch`);
  Object.keys(s.minimum_length_cm).forEach((z) => {
    const expected = Math.max(0, Math.ceil((s.minimum_length_cm[z] - 1) / 0.29));
    if (s.growth_weeks_needed[z] !== expected) specProblems.push(`${s.id}: ${z} growth weeks ${s.growth_weeks_needed[z]} != ${expected}`);
  });
});
if (specProblems.length) fail("spec sheet generation", specProblems.slice(0, 5).join(" | "));
else ok("all spec sheets generate with mm + US + UK guards, 6 zones and 5 angle notes", `${library.styles.length} sheets`);
const sample = engine.specSheet(library.styles[0], { issueDate: "2026-12-17", number: "TC-0001" });
ok("plain-text sheet renders", sample.text.split("\n")[0].slice(0, 60) + "…");

/* ---------------------------------------------------------------- 7. hard filter */
head("7. Texture is a hard filter");
const textureTests = ["1A", "2B", "3C", "4C"];
let filterPass = true;
textureTests.forEach((t) => {
  const rec = engine.recommend({ texture: t, lengths: {}, faceShape: "oval" });
  const leaks = rec.results.filter((r) => !r.style.suitable_textures.includes(t));
  if (leaks.length) { filterPass = false; fail(`${t} filter`, `${leaks.length} unsuitable styles returned`); }
  else ok(`${t}: ${rec.results.length} compatible, ${rec.blockedCount} blocked`, "no unsuitable style returned");
});
if (!filterPass) fail("hard filter holds for every texture");
const reasonCheck = engine.recommend({ texture: "1A" }).blocked.every((b) => typeof b.reason === "string" && b.reason.length > 20);
if (reasonCheck) ok("every blocked style returns a stated reason");
else fail("blocked styles missing a reason");

/* ---------------------------------------------------------------- 8. search */
head("8. Sample searches (30)");
const SEARCH_CASES = [
  // [query, expected id or null for fallback, note]
  ["taper fade", "taper-fade", "exact name"],
  ["two block", "two-block", "exact alias"],
  ["comma hair", "comma-hair", "Korean style"],
  ["see through bangs", "see-through-bangs", "no-hyphen spacing"],
  ["wolf cut", "wolf-cut", "exact"],
  ["hime cut", "hime-cut", "Japanese classic"],
  ["burst fade", "burst-fade", "Latin barbershop"],
  ["mohawk", "mohawk", "exact"],
  ["edgar", "edgar", "slang-shaped short cut"],
  ["drop fade", "drop-fade", "exact"],
  ["crew cut", "crew-cut", "European classic"],
  ["ivy league", "ivy-league", "exact"],
  ["french crop", "french-crop", "exact"],
  ["pompadour", "pompadour", "exact"],
  ["pompador", "pompadour", "misspelling"],
  ["mowhawk", "mohawk", "misspelling"],
  ["two blok", "two-block", "misspelling"],
  ["box bradez", "box-braids", "misspelling"],
  ["corn rolls", "cornrows", "slang / phonetic"],
  ["canerows", "cornrows", "Caribbean name"],
  ["360 waves", "360-waves", "exact"],
  ["36o waves", "360-waves", "typo"],
  ["twa", "twa", "acronym"],
  ["bantu knot", "bantu-knots", "singular of a plural name"],
  ["starter locs", "starter-locs", "exact"],
  ["freeform dreads", "freeform-locs", "slang name"],
  ["passion twist", "passion-twists", "singular"],
  ["jellyfish cut", "jellyfish-cut", "trend name"],
  ["line up", "line-up", "spaced form of a hyphenated id"],
  ["the rachel", null, "not in library → nearest category + custom spec"]
];
let searchPass = 0;
SEARCH_CASES.forEach(([q, expected, note]) => {
  const res = engine.search(q);
  const top = res.results[0];
  const got = top ? top.style.id : null;
  if (expected === null) {
    if (res.type === "fallback" && res.fallback && res.fallback.category && res.fallback.templateId) {
      searchPass++; console.log(`  \u2713 "${q}" → fallback/${res.fallback.category} + custom spec  (${note})`);
    } else fail(`search "${q}"`, `expected fallback, got ${res.type}`);
  } else if (got === expected) {
    searchPass++; console.log(`  \u2713 "${q}" → ${expected}  [${res.type}]  (${note})`);
  } else {
    fail(`search "${q}"`, `expected ${expected}, got ${got} [${res.type}]`);
  }
});
ok(`sample searches resolved`, `${searchPass}/${SEARCH_CASES.length}`);

/* Custom spec builder must accept a name that is not in the library. */
const custom = engine.customSpec({
  name: "The Rachel",
  guard_mm: { top: 60, sides: 12, back: 14, nape: 6, fringe: 55, crown: 58 },
  fade_type: "taper",
  texture: "2B"
});
const customSheet = engine.specSheet(custom);
const customOk = custom.custom && customSheet.html.includes("CUSTOM SPEC") && customSheet.zones.length === 6 &&
  custom.spec.guard_numbers.top.us.length > 0;
if (customOk) ok("custom spec builder produces a full sheet for an unlisted cut", custom.spec.guard_numbers.top.us);
else fail("custom spec builder");

/* ---------------------------------------------------------------- 9. generated bundle */
head("9. Generated browser bundle");
const js = fs.readFileSync(path.join(ROOT, "data", "styles.js"), "utf8");
const jsonPart = js.slice(js.indexOf("{"), js.lastIndexOf("}") + 1);
let bundleOk = false;
try { bundleOk = JSON.stringify(JSON.parse(jsonPart)) === JSON.stringify(library); } catch (e) { bundleOk = false; }
if (bundleOk) ok("data/styles.js matches data/styles.json", `${(js.length / 1024).toFixed(0)} KB bundle`);
else fail("data/styles.js is out of date — run python3 scripts/build_styles.py");

/* ---------------------------------------------------------------- summary */
console.log("\n" + "=".repeat(64));
console.log(`PASS ${pass}   FAIL ${failures.length}`);
if (failures.length) {
  console.log("\nFailures:");
  failures.forEach((f) => console.log(" - " + f));
  process.exit(1);
}
console.log(`Library: ${library.styles.length} styles · ${Object.keys(catCounts).length} categories · ` +
  `groups ${engine.groups.map((g) => g + " " + groupCounts[g]).join(", ")}`);
console.log("All checks passed.");
