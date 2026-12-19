# TrueCut by VeloSafe — product site + universal style engine

A single-page marketing site for **TrueCut by VeloSafe**, the mobile app that ends bad haircuts caused by miscommunication: 360° head scan → realistic try-on on your own face → technical stylist spec sheet → salon match and booking → shareable Style Match Badge.

Built for every hair type, from 1A to 4C, and for any barber anywhere — no launch-city restriction, and no claim on the page that the product cannot yet back up.

Owner: **VeloSafe Technologies Ltd.** TrueCut is a VeloSafe product.

## What's in here

```
index.html                     the page (hero → investors → gap → flow → style library
                               → spec → salons → pricing → loop → launch → access)
privacy.html, terms.html       legal drafts (same design system, footer + form links)
404.html                       Not Found page served by GitHub Pages
styles.css                     design system, layout, library + modal + print + legal styles
config.js                      Supabase URL / publishable key / contact email  ← edit this
forms.js                       all form behaviour; posts to Supabase; replaces [data-contact-email]
app.js                         page interactions (reveal, nav, tilt, pseudo-QR, year)

data/style-schema.json         the record contract for one style (JSON Schema 2020-12)
data/styles.json               the library — 140 styles, canonical machine-readable form
data/styles.js                 the same library wrapped as window.TRUECUT_STYLES (generated)

engine.js                      universal style engine: search, recommend, spec sheets, custom spec
library.js                     the Style Library UI (search, filters, modals, deep links, print)

scripts/build_styles.py        generates the three data files from one authored source
scripts/validate.js            the validation suite (37 checks, exit code 1 on failure)
scripts/og-image.html          source for the 1200×630 social card

assets/tryon-afro.jpg          try-on / badge imagery
assets/afro.jpg                full-size source of the same photo

favicon.svg / favicon-32.png / apple-touch-icon.png     icons
og-image.png                   1200×630 Open Graph / Twitter card
robots.txt / sitemap.xml       crawler files (pointing at the live GitHub Pages origin)
.github/workflows/pages.yml    deploys an allowlisted copy of the site to GitHub Pages
.nojekyll                      keep Pages from running Jekyll
```

Fonts (Instrument Serif, Instrument Sans, IBM Plex Mono) load from Google Fonts; everything else is local and offline-safe. The library ships as `data/styles.js` as well as JSON so the page also works straight from `file://` with no fetch and no build step.

## Waitlist backend (Supabase)

Every form on the site — customer early access, salon verification, investor deck request — is a real write. There is no fake success path left anywhere: a visitor only ever sees a success message after the API returns **201**.

`config.js` is the only file you need to touch:

```js
window.TRUECUT_CONFIG = {
  SUPABASE_URL: "https://<project-ref>.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_…",   // safe to ship in a browser
  CONTACT_EMAIL: "velosafetechnologies@gmail.com", // footer, legal pages, form errors
  FOUNDER_LINKEDIN: "https://www.linkedin.com/in/jeremiah-ndidi-erue"
};
```

`CONTACT_EMAIL` is the live address: one edit in `config.js` updates the footer, both legal pages and every form error message, because those nodes carry `data-contact-email`.

`FOUNDER_LINKEDIN` is the founder's live profile. The link beside the founder name in the investor section opens in a new tab with `rel="noopener noreferrer"` and a descriptive `aria-label` ("Jeremiah Ndidi Erue on LinkedIn (opens in a new tab)"). It stays hidden entirely while the value is empty or is not an `http(s)` URL, so the page can never ship a dead profile link.

What `forms.js` sends for any `form[data-waitlist]`:

```
POST {SUPABASE_URL}/rest/v1/waitlist
apikey: <publishable key>
Content-Type: application/json
Prefer: return=minimal

{ "email": "…", "role": "customer | salon | investor", "source": "…", "consent": true }
```

- `role` comes from `data-role` on the form (customer / salon / investor).
- `source` is `?utm_source=` when present, otherwise the form's `data-source` label (section name), trimmed to 120 characters.
- Response handling: **201** → success; **409** → "You're already on the list"; network failure → "nothing was saved", form re-enabled; anything else → retry message with the contact address.
- Guard rails: email format check, required consent checkbox linked to `privacy.html`, a hidden honeypot field (`company_website`) that silently blocks bots, a disabled "Sending…" state, and `aria-busy` / focus handling on the status line.

### Table + policies

```sql
create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  role text not null default 'customer',
  source text,
  consent boolean not null default false,
  created_at timestamptz not null default now(),
  constraint waitlist_email_key unique (email)
);

alter table public.waitlist enable row level security;

-- Anonymous visitors may insert only; nothing may be read back from the browser.
create policy "anon can join the waitlist"
  on public.waitlist for insert to anon with check (true);

grant insert on public.waitlist to anon;
```

The publishable key is designed to be public, but it can only insert — reads are denied (`permission denied for table waitlist`), so the list is never exposed by the site. Check signups in the Supabase dashboard, or export from the SQL editor.

## Form coverage

| Form | Section | `data-role` | Default `source` |
|---|---|---|---|
| Early access | `#access` | `customer` | `Early access` |
| Verified salon list | `#salon-form` | `salon` | `Salons — verified list` |
| Request the investor deck | `#deck` | `investor` | `Investors — deck request` |

All three are reachable by keyboard, submit on Enter, and announce their result through a status line with `role="status"`.

## Legal pages

`privacy.html` and `terms.html` are drafts, not legal advice. Both carry a visible **Draft, pending legal review** banner and a table of contents, and both are linked from the footer and from every consent checkbox.

- Privacy covers what is collected today (email, role, source, consent time), the biometric data the app will collect later (face scans and photos — explicit consent only, deletable at any time, never used to train models without a separate permission), processors (Supabase, GitHub Pages), retention, rights under GDPR, Nigeria's NDPA and Vietnamese rules, deletion requests, the fact that the site sets no cookies, an 18+ launch stance with no under-16 data, and how changes are announced.
- Terms cover the pre-launch status of the product, IP, acceptable use, disclaimers, limitation of liability, and governing law: the laws of the Federal Republic of Nigeria, with the courts of the Federal Capital Territory, Abuja having exclusive jurisdiction (consumer rights under local mandatory law are preserved).

Both pages state that **VeloSafe Technologies Ltd. is registered in the Federal Capital Territory (FCT), Nigeria**, which is also carried in the site footer and the investor section. Both pages read `CONTACT_EMAIL` from `config.js`, so a single edit updates the site and both policies. The "Draft, pending legal review" banner stays on both until a lawyer signs off.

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

Opening the site from `file://` works for everything except the forms: a browser `POST` from a `file://` origin has a `null` origin and Supabase will reject it. Serve the folder over HTTP to test a real signup.

## Deploy to GitHub Pages

The workflow (`.github/workflows/pages.yml`) does **not** upload the repository root. It stages an allowlist into `_site/` — the HTML pages, CSS, the JS modules, `assets/`, `data/`, the icons and the crawler files — then deletes tooling (`scripts/`, `.github/`, the generated `truecut-preview.html`) before uploading, and fails the build if a required file is missing or the preview artifact leaks in.

1. Push the repo to GitHub (`main`).
2. **Settings → Pages → Source: GitHub Actions.**
3. First deploy takes about a minute; the site lands at `https://<user>.github.io/<repo>/`.

Canonical URLs are already set to **`https://jeremiah-n-erue.github.io/TrueCut-By-VeloSafe/`** — `og:url`, `og:image`, `twitter:image`, the canonical link on all four pages, and the `<loc>` entries in `sitemap.xml`. Every asset reference (`styles.css`, `config.js`, `forms.js`, `engine.js`, `app.js`, `library.js`, `data/styles.js`, `assets/`, icons) is **relative**, so the site works unchanged under that repository subpath. Moving to a custom domain later means editing those absolute URLs in the four `<head>` blocks plus `sitemap.xml`/`robots.txt`; no asset paths need to change.

Still open: a registered street address for the legal pages (the FCT registration is stated; a full street address is not). `<lastmod>` in `sitemap.xml` is set to 2026-12-19 — refresh it whenever the page changes.

`.nojekyll` is committed, so a branch-based deploy (`main` → `/ (root)`) also works if you prefer that.

### Regenerating the social card

`scripts/og-image.html` is a 1200×630 page in the brand style. Screenshot it at exactly 1200×630 to rebuild `og-image.png`:

```bash
npx playwright screenshot --viewport-size=1200,630 scripts/og-image.html og-image.png
```

## Notes

- Salon names, scores and addresses on the page are illustrative, and the ranking card is tagged `SAMPLE DATA`.
- The investor section is deliberately factual: no market-size figures, no traction numbers and no partner logos. The only money figures are the confirmed ones — **Raising: US$250,000 pre-seed** in the "Where we are" block, and the pricing summary (10–20% booking commission, Verified Style Pro $29–99/mo, Consumer Pro $4.99–9.99/mo or $2.99/cut, 10–25% affiliate commission). There is no use-of-funds breakdown and no valuation.
- Custom specs are generated in the browser and never saved server-side.
- Every style record carries a try-on feasibility status rather than implying all styles render perfectly.

## Photography credit

The try-on and badge imagery uses a photo by **Gift Habeshaw** on Unsplash ([_Man facing sideways_](https://unsplash.com/photos/0nNOc6OAwLI)), free to use under the [Unsplash License](https://unsplash.com/license), stored locally in `assets/` (no hotlinking).

TrueCut is a product of VeloSafe Technologies Ltd. Founder & CEO: Jeremiah Ndidi Erue. © 2026 VeloSafe Technologies Ltd.

## Prototype and pitch

- **`try.html`** — the working web prototype. Two paths, **Find my match** (on-device face-shape estimate + hair texture + current length → ranked styles with reasons and a guide overlay on the user's photo) and **Keep my cut** (capture the current cut zone by zone, lock zones the barber must not change). Both end in a spec sheet shared as `try.html#spec=…`, which carries measurements only, never photos. Face analysis uses MediaPipe Face Landmarker in the browser; photos never leave the device.
- **`pitch.html`** — the public investor pitch, slide by slide, linked from the main site's navigation, hero and investor section.
