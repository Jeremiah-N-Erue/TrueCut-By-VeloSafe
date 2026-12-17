# TrueCut — product site + universal style engine

A single-page marketing site for **TrueCut**, the mobile app that ends bad haircuts caused by miscommunication: 360° head scan → realistic try-on on your own face → technical stylist spec sheet → salon match and booking → shareable Style Match Badge.

Built for every hair type, from 1A to 4C, and for any barber anywhere — no launch-city restriction, and no claim on the page that the product cannot yet back up.

## What's in here

```
index.html                     the page (hero → gap → flow → style library → spec → salons → pricing → loop → coverage)
styles.css                     design system, layout, library + modal + print styles
app.js                         page interactions (reveal, nav, tilt, waitlist, pseudo-QR)

data/style-schema.json         the record contract for one style (JSON Schema 2020-12)
data/styles.json               the library — 140 styles, canonical machine-readable form
data/styles.js                 the same library wrapped as window.TRUECUT_STYLES (generated)

engine.js                      universal style engine: search, recommend, spec sheets, custom spec
library.js                     the Style Library UI (search, filters, modals, deep links, print)

scripts/build_styles.py        generates the three data files from one authored source
scripts/validate.js            the validation suite (37 checks, exit code 1 on failure)

assets/tryon-afro.jpg          try-on / badge imagery
assets/afro.jpg                full-size source of the same photo
.github/workflows/pages.yml    auto-deploy to GitHub Pages on push to main
.nojekyll                      keep Pages from running Jekyll
```

Fonts (Instrument Serif, Instrument Sans, IBM Plex Mono) load from Google Fonts; everything else is local and offline-safe. The library ships as `data/styles.js` as well as JSON so the page also works straight from `file://` with no fetch and no build step.

## Credibility rules

The site only states what is true today:

- No country, currency, continent or language counts anywhere on the page.
- Coverage copy is: *join the waitlist from anywhere*, *built for every hair type*, *try-on and spec sheets work with any barber, anywhere*, and *salon booking opens city by city*.
- Pricing is shown as planned (booking commission, Verified Style Pro, Cut Pass, affiliate). Payment-rail detail is stated as rolling out with booking.
- The salon ranking card is labelled **SAMPLE DATA** and always will be until real verified bookings exist.
- Try-on feasibility is stated per style (`realistic` / `approximate` / `not_supported`) rather than implying every style renders perfectly.

## Universal style engine

Every haircut, beard shape and line-up is a record in the library. Each record carries:

`id` · `name` · `aliases` (regional names, slang, common misspellings) · `category` · `gender_presentation` · `suitable_textures` · `unsuitable_textures` (each with a stated reason) · `minimum_length_cm` per zone · `growth_weeks_needed` per zone · `tools` · `spec` (guard mm per zone, US + UK guard numbers, fade type, fade start landmark, taper, blend method, parting, line-up, layering angle, texture technique, finish products, per-angle notes) · `face_shape_fit` scores · `maintenance_interval_weeks` · `salon_skill_tags` · `cultural_origin` (region + respectful note) · `try_on_feasibility` (status + reason) · `barber_notes` · `consumer_description`.

### Library composition (140 styles)

| Dimension | Coverage |
|---|---|
| Categories | 16, all populated: fades 10 · tapers 3 · short cuts 14 · classic/pompadour 11 · bobs 12 · pixies 6 · long layers 12 · bangs 6 · shag & wolf 6 · afro shapes 11 · coils & twists 18 · locs 8 · braids 9 · waves 3 · beard shapes 8 · line-ups 3 |
| Texture groups | straight 82 · wavy 88 · curly 104 · coily 78 |
| Gender presentation | any / masc / fem across all categories |

Named coverage includes afro-textured work (taper with sponge twists, 360 waves, high-top, flat-top, TWA, tapered afro, Bantu knots, box braids, cornrows, two-strand twists, starter and freeform locs), East and Southeast Asian cuts (two-block, comma hair, see-through bangs, wolf cut, hime cut), Latin and US barbershop (burst fade, mohawk, Edgar, drop fade), European classics (crew cut, Ivy League, French crop, textured crop, quiff, pompadour, slick back, bob, lob, pixie, shag, curtain bangs, long layers), plus beard shapes and line-ups.

### Engine API

```js
const engine = TrueCutEngine.createEngine(library);      // or window.TRUECUT_STYLES in the browser

engine.search("box bradez");        // -> { type: "fuzzy", results: [{ style, score, matchedOn }] }
engine.search("the rachel");        // -> { type: "fallback", fallback: { category, templateId, message } }
engine.recommend({ texture: "4C", lengths: { top: 6, sides: 1 }, faceShape: "oval", gender: "any" });
                                    // -> { results: [{ style, score, reasons, weeksNeeded }], blocked: [...] }
engine.specSheet(style);            // -> { html, text, zones, number, issued, shareLink }
engine.customSpec({ name, guard_mm: { top: 60, sides: 12, ... } });
                                    // -> a full style record for a cut that is not in the library
engine.guardLabel(9);               // -> { us: "#3 (≈9 mm)", uk: "Grade 3", mm: 9 }
```

Rules:

1. **Texture is a hard filter.** A style is never returned for a texture it does not list, and the blocking reason travels with it so the UI can explain why.
2. **Search resolves anything typed.** Exact id/name/alias → token partial → Damerau-Levenshtein fuzzy (typos, swapped letters) → nearest-category fallback that opens the Custom Spec builder.
3. **Any haircut can still produce a spec sheet.** If it is not in the library, the custom builder sets guard length per zone and converts to US/UK guard numbers automatically.

Specs are written in barber terminology: zone lengths in millimetres, US clipper guards (1/8" steps) and UK metric grades side by side, fade type and start landmark, taper ratio, blend method, parting, line-up, layering angle, texture technique, finish products and five per-angle notes. Spec sheets print (browser print → PDF) and share by link (`#s=<style-id>` opens the same sheet for a stylist with no account).

Growth figures assume 0.29 cm per week (1.25 cm per month) and are guidance, not a guarantee. Face-shape and try-on scores are heuristic, not measurements.

## Run and validate

```bash
python3 -m http.server 8080          # open http://localhost:8080

python3 scripts/build_styles.py     # regenerate data/style-schema.json, styles.json, styles.js
node scripts/validate.js            # 37 checks: schema, duplicates, texture coverage,
                                    # categories, balance, spec sheets, hard filter,
                                    # 30 sample searches, generated-bundle parity
```

`scripts/validate.js` exits non-zero if any check fails, so it can run in CI.

## Push this to your GitHub and go live

No GitHub app is connected to this workspace and no git remote or credentials exist here, so the push has to happen from your machine — it takes about a minute.

```bash
git init
git add .
git commit -m "TrueCut — style library, engine, spec sheets"
git branch -M main
git remote add origin https://github.com/<your-username>/truecut-site.git
git push -u origin main
```

Then on GitHub open **Settings → Pages** and set **Source** to **GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) deploys on every push to `main`; first deploy takes ~1 minute and the site lands at `https://<your-username>.github.io/truecut-site/`. Prefer branch deploys? Set Source to **Deploy from a branch → main → / (root)** — `.nojekyll` is already there.

### Later edits

```bash
python3 scripts/build_styles.py && node scripts/validate.js
git add -A && git commit -m "Style library update" && git push
```

## Notes

- Salon names, scores and addresses on the page are illustrative, and the ranking card is tagged `SAMPLE DATA`.
- Pricing on the page matches the product summary: 10–20% booking commission, Verified Style Pro $29–99/mo, Cut Pass $4.99–9.99/mo or $2.99/cut, 10–25% affiliate commission.
- The waitlist form stores the email in `localStorage` only — wire it to a backend or form service (e.g. Formspree) when ready.
- Custom specs are generated in the browser and never saved server-side.

## Photography credit

The try-on and badge imagery uses a photo by **Gift Habeshaw** on Unsplash ([_Man facing sideways_](https://unsplash.com/photos/0nNOc6OAwLI)), free to use under the [Unsplash License](https://unsplash.com/license), stored locally in `assets/` (no hotlinking).

Product concept — @Jeremiah · 2026
