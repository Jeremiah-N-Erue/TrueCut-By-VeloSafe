#!/usr/bin/env python3
"""
TrueCut — style library builder.

Single source of truth for the universal style engine. Running this script
regenerates:
  data/style-schema.json   the record contract
  data/styles.json         the library (canonical, machine readable)
  data/styles.js           browser bundle (window.TRUECUT_STYLES) — same data,
                           wrapped so the site works from file:// and Pages alike

Nothing in the site may hand-edit the generated files; edit this script.

Hair growth assumption: 1.25 cm per month = 0.29 cm per week (avg. scalp hair).
Growth figures are guidance, not a guarantee.
"""

import json
import math
import hashlib
from collections import Counter, OrderedDict

TEXTURES = ["1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B", "3C", "4A", "4B", "4C"]
GROUP_OF = {t: ("straight" if t[0] == "1" else "wavy" if t[0] == "2" else "curly" if t[0] == "3" else "coily") for t in TEXTURES}
GROUPS = ["straight", "wavy", "curly", "coily"]
ZONES = ["top", "sides", "back", "nape", "fringe", "crown"]
FACES = ["oval", "round", "square", "heart", "oblong", "diamond", "triangle"]
GROWTH_CM_PER_WEEK = 0.29
GROWTH_BASELINE_CM = 1.0  # weeks are measured from a 1 cm starting length

CATEGORIES = [
    ("fade", "Fades"),
    ("taper", "Tapers"),
    ("short", "Short cuts"),
    ("classic", "Classic & pompadour"),
    ("bob", "Bobs"),
    ("pixie", "Pixies"),
    ("layers", "Long layers"),
    ("bangs", "Bangs"),
    ("shag", "Shag & wolf"),
    ("afro", "Afro shapes"),
    ("coils", "Coils & twists"),
    ("locs", "Locs"),
    ("braids", "Braids"),
    ("waves", "Waves"),
    ("beard", "Beard shapes"),
    ("line-up", "Line-ups"),
]
CAT_KEYS = [c for c, _ in CATEGORIES]
CAT_LABELS = dict(CATEGORIES)

# Clipper guard reference. US = 1/8" step (Wahl/Andis), UK = metric grades.
US_GUARDS = [(0.8, "#0"), (1.5, "#0.5"), (3, "#1"), (5, "#1.5"), (6, "#2"),
             (10, "#3"), (13, "#4"), (16, "#5"), (19, "#6"), (22, "#7"), (25, "#8")]
UK_GUARDS = [(0.8, "Grade 0"), (1.5, "Grade 0.5"), (3, "Grade 1"), (4.8, "Grade 1.5"),
             (6, "Grade 2"), (9.5, "Grade 3"), (13, "Grade 4"), (16, "Grade 5"),
             (19, "Grade 6"), (22, "Grade 7"), (25, "Grade 8")]


def nearest(table, mm):
    best = table[0]
    for entry in table:
        if abs(entry[0] - mm) < abs(best[0] - mm):
            best = entry
    return best


def guard_label(mm):
    """Convert a millimetre length into US + UK guard terminology."""
    mm = float(mm)
    if mm > 25.5:
        return {"us": "scissor over comb", "uk": "scissor over comb", "mm": mm}
    us = nearest(US_GUARDS, mm)
    uk = nearest(UK_GUARDS, mm)
    us_lbl = us[1] if abs(us[0] - mm) < 0.6 else "%s (≈%.0f mm)" % (us[1], mm)
    uk_lbl = uk[1] if abs(uk[0] - mm) < 0.6 else "%s (≈%.1f mm)" % (uk[1], mm)
    return {"us": us_lbl, "uk": uk_lbl, "mm": round(mm, 1)}


def stable(*parts):
    h = hashlib.md5("|".join(str(p) for p in parts).encode()).hexdigest()
    return int(h[:8], 16)


def growth_weeks(min_cm):
    need = (float(min_cm) - GROWTH_BASELINE_CM) / GROWTH_CM_PER_WEEK
    return max(0, int(math.ceil(need)))


# ---------------------------------------------------------------- families
# Per-category defaults. Each style can override any of these.
F = {
    "fade": dict(
        bonds=dict(top=25, sides=3, back=3, nape=1.5, fringe=20, crown=22),
        fade="mid", blend="clipper-over-comb", maint=4,
        parting="none — no hard part, natural growth pattern",
        lineup="crisp edge-up, razor detail at temple and nape",
        layer="90° elevation through the top, graduated down the sides",
        tech="clipper work only; no texturising on the top",
        finish=["matte clay", "styling powder"],
        tools=["clippers", "razor"],
        feas=("realistic", "Clipper geometry and guard lengths render accurately on the user's own portrait."),
    ),
    "taper": dict(
        bonds=dict(top=32, sides=6, back=6, nape=3, fringe=26, crown=28),
        fade="taper", blend="freehand", maint=5,
        parting="none — natural hairline",
        lineup="soft natural edge, light razor clean-up",
        layer="low elevation, 45° at the sideburn",
        tech="freehand taper, ears and nape scissor-finished",
        finish=["light pomade", "matte cream"],
        tools=["clippers", "scissors", "razor"],
        feas=("realistic", "Taper lengths are measurable, so the try-on can show the exact transition."),
    ),
    "short": dict(
        bonds=dict(top=16, sides=6, back=6, nape=3, fringe=12, crown=14),
        fade="none", blend="clipper-over-comb", maint=5,
        parting="none — follows natural crown direction",
        lineup="light clean-up on the natural hairline",
        layer="uniform length, minimal elevation",
        tech="one-length clipper work, scissor-finished at the fringe",
        finish=["matte paste", "sea-salt spray"],
        tools=["clippers", "scissors"],
        feas=("realistic", "Short uniform lengths are the easiest thing for the renderer to place accurately."),
    ),
    "classic": dict(
        bonds=dict(top=45, sides=10, back=12, nape=6, fringe=40, crown=42),
        fade="none", blend="scissor-over-comb", maint=5,
        parting="side part, 3 mm comb part from the left temple to the crown",
        lineup="clean natural edge, no hard line",
        layer="90° on top, 45° at the sides for weight control",
        tech="blow-dry direction set before finishing",
        finish=["pomade", "blow-dry lotion"],
        tools=["scissors", "clippers"],
        feas=("realistic", "Direction and volume are modelled from the scan, so the sweep reads correctly."),
    ),
    "bob": dict(
        bonds=dict(top=130, sides=100, back=110, nape=95, fringe=120, crown=125),
        fade="none", blend="scissor-over-comb", maint=8,
        parting="centre part, weaved 2 cm each side",
        lineup="blunt, squared baseline at the nape",
        layer="0° falling line at the perimeter, 45° in the interior",
        tech="tension blow-dry, flat-iron finish on the ends",
        finish=["smoothing serum", "light oil"],
        tools=["scissors"],
        feas=("realistic", "Perimeter length and baseline density are visible in the rear scan."),
    ),
    "pixie": dict(
        bonds=dict(top=40, sides=20, back=22, nape=15, fringe=35, crown=38),
        fade="none", blend="scissor-over-comb", maint=5,
        parting="none — piecey, worked from the crown",
        lineup="clean but soft, no razor line",
        layer="90° crown, 45° sides, point-cut ends",
        tech="point-cutting for movement, no thinning on fine hair",
        finish=["texture paste", "dry shampoo"],
        tools=["scissors", "clippers"],
        feas=("approximate", "Pixie silhouettes are short and volumetric — the render is close, not exact."),
    ),
    "layers": dict(
        bonds=dict(top=200, sides=160, back=180, nape=150, fringe=160, crown=190),
        fade="none", blend="scissor-over-comb", maint=10,
        parting="off-centre part, 1 cm from centre",
        lineup="soft, natural perimeter",
        layer="180° elevation at the crown, sliding to 90° at the face",
        tech="slide-cutting for movement, no razor on the ends",
        finish=["leave-in conditioner", "light oil on ends"],
        tools=["scissors"],
        feas=("realistic", "Long length is scanned at the back and sides, so the fall line is trustworthy."),
    ),
    "bangs": dict(
        bonds=dict(top=170, sides=150, back=160, nape=140, fringe=110, crown=165),
        fade="none", blend="scissor-over-comb", maint=5,
        parting="centre part with 2 cm fringe section",
        lineup="natural perimeter, no hard line",
        layer="fringe cut at 0° under the brow, interior 90°",
        tech="dry-cut the fringe — never cut wet, shrinkage will shorten it",
        finish=["smoothing serum"],
        tools=["scissors"],
        feas=("realistic", "The fringe sits in the front scan and renders precisely."),
    ),
    "shag": dict(
        bonds=dict(top=140, sides=95, back=115, nape=85, fringe=110, crown=130),
        fade="none", blend="scissor-over-comb", maint=9,
        parting="middle or freely thrown, no fixed part",
        lineup="soft, point-cut perimeter",
        layer="180° crown, 90° at the sides, razor-cut ends",
        tech="razor or point-cut for a lived-in edge",
        finish=["sea-salt spray", "texture cream"],
        tools=["scissors", "razor"],
        feas=("approximate", "Layered movement is rendered as volume bands rather than individual strands."),
    ),
    "afro": dict(
        bonds=dict(top=80, sides=20, back=30, nape=15, fringe=60, crown=75),
        fade="none", blend="freehand", maint=5,
        parting="none — shaped by pick, natural growth pattern",
        lineup="clean natural hairline, no razor line",
        layer="rounded silhouette, 90° at the crown for height",
        tech="pick-out or sponge for definition; no heat",
        finish=["shea butter", "leave-in cream", "hair oil"],
        tools=["clippers", "scissors"],
        feas=("approximate", "Coily volume is simulated — density and shape read well, individual coils less so."),
    ),
    "coils": dict(
        bonds=dict(top=60, sides=15, back=20, nape=10, fringe=40, crown=55),
        fade="none", blend="freehand", maint=6,
        parting="none — sectioned by eye into 4 cm squares",
        lineup="soft taper at temple and nape",
        layer="uniform top length, tapered sides",
        tech="two-strand or sponge technique on damp hair with cream",
        finish=["twisting cream", "hair oil"],
        tools=["clippers", "twisting"],
        feas=("approximate", "Twist definition is rendered as texture, not strand-by-strand geometry."),
    ),
    "locs": dict(
        bonds=dict(top=100, sides=25, back=40, nape=20, fringe=60, crown=90),
        fade="none", blend="freehand", maint=8,
        parting="grid of 4 cm sections, drawn from the crown",
        lineup="tapered, cleaned with clippers only",
        layer="uniform loc length, retwisted at the root",
        tech="palm-roll retwist at the roots, no wax on the scalp",
        finish=["loc gel", "scalp oil"],
        tools=["clippers", "locking"],
        feas=("approximate", "Loc count and length are honoured; individual loc placement is illustrative."),
    ),
    "braids": dict(
        bonds=dict(top=120, sides=30, back=60, nape=25, fringe=80, crown=110),
        fade="none", blend="freehand", maint=8,
        parting="parting pattern shown on the top and sides, 2 cm clean parts",
        lineup="clean hairline, no braid tension at the temples",
        layer="flat, close to the scalp, no bulk",
        tech="three-strand braid, consistent tension; no gel on the scalp",
        finish=["braid sheen spray", "scalp oil"],
        tools=["clippers", "braiding"],
        feas=("approximate", "Braid patterns are drawn as linework over the portrait — good for placement, not exact strands."),
    ),
    "waves": dict(
        bonds=dict(top=15, sides=3, back=3, nape=1.5, fringe=10, crown=13),
        fade="none", blend="clipper-over-comb", maint=2,
        parting="none — wave crown established at the natural whorl",
        lineup="sharp line-up, 1 mm razor",
        layer="one length with a taper at the temple and nape",
        tech="brush work for 360 waves, no product build-up",
        finish=["wave pomade", "durag"],
        tools=["clippers", "razor"],
        feas=("realistic", "Wave fields read accurately at this length; brush pattern is cosmetic."),
    ),
    "beard": dict(
        bonds=dict(top=5, sides=25, back=10, nape=8, fringe=30, crown=10),
        fade="none", blend="freehand", maint=3,
        parting="none",
        lineup="razor-clean cheek line and neckline",
        layer="scissor-over-comb to even density",
        tech="beard length graded by comb, cheek line cut to the jaw angle",
        finish=["beard oil", "beard balm"],
        tools=["clippers", "razor", "scissors"],
        feas=("approximate", "Beard geometry is placed on the render; density varies by person."),
    ),
    "line-up": dict(
        bonds=dict(top=20, sides=5, back=5, nape=3, fringe=15, crown=18),
        fade="none", blend="clipper-over-comb", maint=2,
        parting="none",
        lineup="razor-sharp edge-up across the forehead, temples and nape",
        layer="hair left as-is, edges only",
        tech="razor edge work — no clipper guard above the hairline",
        finish=["edge control", "razor gel"],
        tools=["razor", "clippers"],
        feas=("realistic", "Edge lines are 2D geometry on the portrait, so they render exactly."),
    ),
}

# Per-texture reason shown when a texture is unsuitable for a style.
UNSUITABLE_REASON = {
    "straight": "Straight 1-type hair holds too little volume for this shape — it will collapse or read as flat.",
    "wavy": "Wavy 2-type hair will not hold this geometry without daily heat styling.",
    "curly": "Curly 3-type hair shrinks 10–25% and fights this line; the finished shape will be shorter and rounder than the spec.",
    "coily": "Coily 4-type hair shrinks 40–70% and holds this shape unevenly — it would need relaxing or a blow-out to read as intended.",
}

STYLE = []  # filled by the style blocks below


def s(sid, name, aliases, cat, gender, tex, best, weak, desc, notes, **kw):
    """Register one style. Sparse authoring; everything else is derived."""
    rec = dict(id=sid, name=name, aliases=aliases, cat=cat, gender=gender, tex=tex,
               best=best, weak=weak, desc=desc, notes=notes)
    rec.update(kw)
    STYLE.append(rec)


# ================================================================
# BLOCK 1 — afro-textured, locs, braids, coils, waves
# ================================================================
s("taper-sponge-twists", "Taper with sponge twists",
  ["tapered sponge twists", "sponge twist taper", "twist taper", "sponge twists with taper"],
  "coils", "any", "4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "Short twisted top with a clean taper through the sides and nape — defined coils without the length.",
  "Taper starts at the temple and finishes at the nape. Sponge on damp hair, never on dry.",
  guards=dict(top=40, sides=4.5, back=6, nape=3, fringe=35, crown=38),
  fade="temple", land="temple corner, sweeping to the nape at the hairline",
  blend="freehand", tech="sponge twists on 2 cm sections with twisting cream",
  finish=["twisting cream", "hair oil"], maint=5,
  tags=["coily-specialist", "sponge-technique", "taper"], origin=("Pan-African / diaspora barbershop", "Sponge-twist styling is everyday practice across West, East and Southern Africa and the diaspora. Credit the technique, not a costume."),
  L=dict(top=3, sides=0.5, back=0.6, nape=0.5, fringe=2.5, crown=3))

s("360-waves", "360 waves",
  ["360 wave", "waves", "wave up", "spinning waves", "360s", "wave check"],
  "waves", "masc", "4A 4B 4C", ["oval", "round", "square"], ["oblong", "triangle"],
  "Brush-trained waves that wrap the whole crown, kept sharp with a fresh line-up.",
  "Do not cut against the wave pattern. Light taper only, no guard lines through the wave field.",
  guards=dict(top=15, sides=3, back=3, nape=1.5, fringe=10, crown=13),
  fade="taper", land="temple and nape only — wave field untouched",
  lineup="razor line-up, 1 mm, sharp corners at the temple", maint=2,
  finish=["wave pomade", "durag", "brush"], tags=["wave-specialist", "brush-work", "line-up"],
  origin=("African-American barbershop tradition", "360 waves grew out of US Black barbershop and hip-hop culture in the 1990s and remain a craft with its own brush and durag ritual."),
  feas=("realistic", "Wave fields read accurately at this length; the brush pattern itself is cosmetic."))

s("high-top-fade", "High-top fade",
  ["high top fade", "hi-top fade", "high top", "box fade", "high top box"],
  "afro", "masc", "4A 4B 4C", ["oval", "oblong", "square"], ["round", "heart"],
  "Tall squared-off top with a hard fade underneath — the defining silhouette of late-80s hip-hop.",
  "Build the box with the clippers before the top is touched. Corners must be square, not rounded.",
  guards=dict(top=100, sides=3, back=3, nape=1.5, fringe=85, crown=95),
  fade="high", land="parietal ridge, about 60 mm above the top of the ear",
  blend="clipper-over-comb", layer="square box build, flat plane on top",
  tech="pick-out, then flat-plane cut with clippers and comb", maint=4,
  finish=["pomade", "pick"], tags=["high-top", "box-shape", "fade"],
  origin=("African-American barbershop tradition", "Popularised in Black US communities in the 1980s and 90s; still a statement cut with regional variations."),
  L=dict(top=7.5, sides=0.5, back=0.5, nape=0.5, fringe=6, crown=7))

s("flat-top", "Flat top",
  ["flat top", "flattop", "box top", "square top", "butch flat"],
  "afro", "masc", "4A 4B 4C", ["oval", "oblong", "triangle"], ["round", "heart"],
  "Perfectly level top plane with tight tapered sides — geometry you can check with a spirit level.",
  "Cut dry. Check the top plane from the front and from above; a flat top that leans reads as a mistake.",
  guards=dict(top=65, sides=6, back=6, nape=3, fringe=55, crown=62),
  fade="taper", land="temple, tapering into the nape",
  layer="dead-flat top plane, 90° sides", tech="clipper-flat top, comb-checked dry", maint=4,
  finish=["pomade", "flat-top comb"], tags=["flat-top", "geometry", "taper"],
  origin=("African-American barbershop tradition", "A fixture of Black US barbershops since the mid-20th century, later a hip-hop signature."),
  L=dict(top=5, sides=0.6, back=0.6, nape=0.5, fringe=4, crown=4.5))

s("twa", "Teeny weeny afro (TWA)",
  ["twa", "teeny weeny afro", "short natural", "wash and go short", "baby fro"],
  "afro", "any", "3C 4A 4B 4C", ["oval", "heart", "diamond"], ["oblong", "triangle"],
  "The shortest natural shape — wash, condition, go. Under 5 cm of coily hair, rounded at the edges.",
  "No lines, no taper unless asked. Respect the hairline; over-edging short natural hair thins it.",
  guards=dict(top=32, sides=18, back=20, nape=12, fringe=28, crown=30),
  layer="rounded silhouette following the skull", tech="finger-shaped on wet hair, no product weight", maint=4,
  finish=["curl cream", "leave-in conditioner"], tags=["natural-hair", "short-natural", "wash-and-go"],
  origin=("Pan-African / diaspora", "The TWA carries meaning for many wearers as a first natural cut; treat it as a choice, never a default."),
  L=dict(top=2.5, sides=1.5, back=1.5, nape=1, fringe=2, crown=2.5))

s("tapered-afro", "Tapered afro",
  ["taper afro", "afro taper", "tapered fro", "fro taper", "taper fade afro"],
  "afro", "any", "4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "Rounded afro with a soft taper at the temples and nape — keeps the shape without the width.",
  "Keep the top round and full. The taper should disappear into the shape, not cut a visible line.",
  guards=dict(top=75, sides=10, back=12, nape=6, fringe=60, crown=70),
  fade="taper", land="temple and nape, 20 mm below the parietal ridge",
  tech="pick-out to shape, then taper with clippers", maint=5,
  finish=["shea butter", "pick"], tags=["afro", "taper", "natural-hair"],
  origin=("Pan-African / diaspora", "The tapered afro is a core natural-hair shape across Africa and the diaspora."),
  L=dict(top=6, sides=1, back=1.2, nape=0.6, fringe=5, crown=5.5))

s("bantu-knots", "Bantu knots",
  ["bantu knot", "zulu knots", "bantu knots updo", "zulu knot out"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "heart", "diamond"], ["oblong", "square"],
  "Hair sectioned and twisted into small knots that sit close to the scalp — worn as a finished style or released for a knot-out.",
  "Keep sections even or the silhouette looks lumpy. Never pull tight enough to pull at the hairline.",
  guards=dict(top=50, sides=20, back=25, nape=15, fringe=45, crown=48),
  tech="two-strand twist coiled into a knot, secured with a pin or band", maint=6,
  finish=["styling cream", "scalp oil", "bobby pins"], tags=["protective-style", "knots", "textured-styling"],
  origin=("Southern and East Africa", "Bantu knots are a longstanding practice across Bantu-speaking communities of Southern and East Africa. The name refers to the language family — wear it as styling, not costume."),
  L=dict(top=8, sides=1.5, back=2, nape=1, fringe=7, crown=8))

s("two-strand-twists", "Two-strand twists",
  ["two strand twists", "twists", "double strand twists", "twist out base", "protective twists"],
  "coils", "any", "3C 4A 4B 4C", ["oval", "heart", "oblong"], ["square", "triangle"],
  "Rope-like twists that can be worn as-is or unravel for a defined twist-out.",
  "Twist direction matters — keep it consistent. Do not twist wet hair with heavy wax.",
  guards=dict(top=60, sides=15, back=20, nape=10, fringe=45, crown=55),
  tech="two-strand twist on damp hair, 2 cm sections, cream only", maint=6,
  finish=["twisting cream", "hair oil"], tags=["protective-style", "twists", "natural-hair"],
  origin=("Pan-African / diaspora", "Two-strand twisting is common protective practice across Africa and the diaspora; it is also the base for locs."),
  L=dict(top=6, sides=1.5, back=2, nape=1, fringe=5, crown=5.5))

s("finger-coils", "Finger coils",
  ["finger coils", "comb coils", "coil out", "spiral coils"],
  "coils", "any", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "Small uniform spirals twisted by hand or with a comb — tight, defined and close to the scalp.",
  "Section small and even. Coils set as they dry, so no touching mid-set.",
  guards=dict(top=45, sides=12, back=15, nape=8, fringe=35, crown=42),
  tech="comb-coil each section from root to tip, dry undisturbed", maint=6,
  finish=["coil cream", "light oil"], tags=["coils", "definition", "natural-hair"],
  origin=("Pan-African / diaspora", "Comb and finger coiling is a standard natural-hair technique across the diaspora."),
  L=dict(top=4, sides=1, back=1.2, nape=0.8, fringe=3.5, crown=3.5))

s("sponge-twists", "Sponge twists",
  ["sponge curls", "sponge twist out", "sponge", "sponge curl top"],
  "coils", "masc", "4A 4B 4C", ["oval", "round", "square"], ["oblong", "triangle"],
  "A sponge and a cream turn a short coily top into tight, even curls in minutes.",
  "Damp, not wet. Two passes max — a third pass frizzes the curl.",
  guards=dict(top=30, sides=4.5, back=6, nape=3, fringe=25, crown=28),
  fade="temple", blend="freehand", tech="sponge pass on damp hair, no comb-out", maint=4,
  finish=["curl cream", "sponge"], tags=["sponge-technique", "coily-specialist"],
  origin=("Pan-African / diaspora barbershop", "Sponge styling is everyday practice in Black barbershops and salons across Africa and the diaspora."),
  L=dict(top=2.5, sides=0.5, back=0.6, nape=0.5, fringe=2, crown=2.5))

s("afro-puff", "Afro puff",
  ["afro puff", "puff", "high puff", "pineapple puff", "puff updo"],
  "afro", "fem", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "diamond"],
  "Hair gathered up and out into a rounded puff, framed by a smooth or tapered hairline.",
  "Gather with a band, never a tight elastic at the hairline. Edge control only, no glue.",
  guards=dict(top=90, sides=15, back=30, nape=8, fringe=70, crown=85),
  L=dict(top=9, sides=1.5, back=3, nape=0.8, fringe=8, crown=9),
  tech="band the puff, smooth the hairline with a soft brush", maint=4,
  finish=["edge control", "hair oil"], tags=["natural-hair", "updo", "puff"],
  origin=("Pan-African / diaspora", "The puff is a staple protective and everyday style for coily hair."))

s("frohawk", "Frohawk",
  ["fro hawk", "afro mohawk", "curly mohawk", "mohawk fro"],
  "afro", "any", "3C 4A 4B 4C", ["oval", "oblong", "diamond"], ["round", "triangle"],
  "A narrow strip of coily volume up the centre with the sides cut close — mohawk energy, natural texture.",
  "Keep the centre strip 5–7 cm wide and even; narrow strips flop.",
  guards=dict(top=70, sides=3, back=4, nape=1.5, fringe=55, crown=65),
  fade="high", land="parietal ridge either side of the centre strip",
  tech="pick the strip out, then clipper the sides to a high fade", maint=4,
  finish=["shea butter", "pick"], tags=["mohawk", "natural-hair", "high-volume"],
  origin=("Pan-African / diaspora", "A modern natural-hair take on the mohawk, popular across the diaspora."),
  L=dict(top=5.5, sides=0.5, back=0.5, nape=0.5, fringe=4.5, crown=5))

s("starter-locs", "Starter locs",
  ["starter locs", "baby locs", "two strand twist locs", "loc starters", "loc journey start"],
  "locs", "any", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "The first stage of locs: two-strand twists or coils left to bud, usually 3–8 cm of growth.",
  "Explain the budding stage honestly — months 1 to 4 look untidy and that is normal. No wax on the scalp.",
  guards=dict(top=45, sides=15, back=20, nape=8, fringe=35, crown=42),
  L=dict(top=4, sides=1, back=1.5, nape=0.8, fringe=3, crown=3.5),
  tech="two-strand twist or comb coil left to bud, retwist every 4–6 weeks", maint=5,
  finish=["loc gel", "scalp oil"], tags=["locs", "starter-locs", "protective-style"],
  origin=("Pan-African / diaspora", "Locs have deep roots in Rastafari culture and in historical African and global traditions. Respect the wearer's reason for locking, not just the look."))

s("freeform-locs", "Freeform locs",
  ["freeform locs", "freeform dreads", "natural dreads", "neglect locs", "organic locs"],
  "locs", "any", "3C 4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "Locs left to form on their own — washed, separated, and otherwise untouched.",
  "Only separate at the root. No retwist, no gel, no combing out unless the client asks.",
  guards=dict(top=90, sides=25, back=40, nape=20, fringe=60, crown=85),
  L=dict(top=8, sides=2, back=4, nape=1.5, fringe=5, crown=8),
  tech="root separation by hand, wash and condition only", maint=8,
  finish=["residue-free shampoo", "scalp oil"], tags=["locs", "freeform", "low-maintenance"],
  origin=("Rastafari and Pan-African traditions", "Freeform locs carry spiritual and cultural meaning for many wearers, particularly within Rastafari. Do not call them unkempt in front of a client."))

s("micro-locs", "Micro locs",
  ["micro locs", "microlocs", "sisterlocks", "small locs", "mini locs"],
  "locs", "any", "3C 4A 4B 4C", ["oval", "heart", "diamond"], ["square", "triangle"],
  "Very fine locs, roughly 4–6 mm at the root, installed and maintained section by section.",
  "This is a many-hour appointment. Quote it honestly and never rush the grid.",
  guards=dict(top=80, sides=20, back=30, nape=12, fringe=50, crown=75),
  L=dict(top=7, sides=1.5, back=3, nape=1, fringe=4, crown=7),
  tech="micro-loc install on a precise grid, interlocked at the root", maint=6,
  finish=["loc gel", "scalp oil"], tags=["locs", "micro-locs", "precision-grid", "long-appointment"],
  origin=("Pan-African / diaspora", "Micro-loc methods (including branded systems such as Sisterlocks) come from Black hair practice; avoid using trademarked names as generic terms."))

s("loc-retwist-taper", "Tapered locs with retwist",
  ["tapered locs", "loc taper", "retwist and taper", "loc fade", "tapered dreads"],
  "locs", "masc", "4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "Established locs with a tapered temple and nape and a fresh palm-roll retwist.",
  "Taper is clipper-only. Never run a guard through a loc.",
  guards=dict(top=90, sides=6, back=8, nape=4, fringe=60, crown=85),
  fade="taper", land="temple down into the nape, 25 mm below the loc line",
  tech="palm-roll retwist at the root, clipper taper on skin", maint=6,
  finish=["loc gel", "scalp oil"], tags=["locs", "taper", "retwist"],
  origin=("Pan-African / diaspora", "Retwist-and-taper is a modern barbershop standard for loc wearers."))

s("loc-bob", "Loc bob",
  ["loc bob", "bob locs", "short loc bob", "shoulder loc bob"],
  "locs", "fem", "3C 4A 4B 4C", ["oval", "heart", "oblong"], ["square", "triangle"],
  "Locs cut to a jaw-length bob with a clean baseline — structured, low-movement, high-impact.",
  "Cut locs dry and in sections. Re-check the baseline on the client, not on the floor.",
  guards=dict(top=140, sides=110, back=120, nape=95, fringe=130, crown=135),
  layer="blunt baseline at the jaw, no interior layering", tech="dry section-cut locs to a level baseline", maint=8,
  finish=["loc sheen spray", "scalp oil"], tags=["locs", "bob", "precision-baseline"],
  origin=("Pan-African / diaspora", "A contemporary loc shape; the blunt baseline is the whole cut."))

s("box-braids", "Box braids",
  ["box braids", "box braid", "po box braids", "jumbo box braids", "jumbo braids"],
  "braids", "any", "3C 4A 4B 4C", ["oval", "round", "heart"], ["oblong", "triangle"],
  "Square-section braids hanging free, sized small to jumbo, with a clean parting grid.",
  "Keep tension off the hairline. Braids should never pull the temple skin.",
  guards=dict(top=120, sides=30, back=60, nape=25, fringe=80, crown=110),
  L=dict(top=10, sides=2, back=5, nape=1.5, fringe=6, crown=10),
  tech="three-strand braid on a square grid, consistent tension", maint=8,
  finish=["braid sheen spray", "scalp oil"], tags=["braids", "protective-style", "grid-parting"],
  origin=("Africa and the diaspora", "Box braiding draws on braiding traditions across West and Southern Africa; the box-braid grid as a named style is a diaspora standard."))

s("cornrows", "Cornrows",
  ["cornrow", "corn rows", "canerows", "straight back cornrows", "cornrow braids", "rows"],
  "braids", "any", "3C 4A 4B 4C", ["oval", "oblong", "square"], ["round", "heart"],
  "Braids worked flat against the scalp in parallel rows, front to back.",
  "Rows should be evenly spaced and never lift the hairline. No gel on the scalp.",
  guards=dict(top=110, sides=25, back=50, nape=20, fringe=70, crown=100),
  L=dict(top=8, sides=2, back=4, nape=1.5, fringe=5, crown=8),
  tech="underhand braid flat to the scalp, consistent tension", maint=7,
  finish=["braid sheen spray", "scalp oil"], tags=["braids", "protective-style", "cornrows"],
  origin=("Africa and the diaspora", "Cornrowing is centuries old across West, East and Southern Africa. In the Caribbean and US South it is known as canerows — both names are correct."))

s("knotless-braids", "Knotless braids",
  ["knotless", "knotless box braids", "feed in braids", "knotless braids with curls"],
  "braids", "fem", "3C 4A 4B 4C", ["oval", "round", "heart"], ["oblong", "triangle"],
  "Braids started with a feed-in so there is no knot at the root — flatter, softer, kinder to the hairline.",
  "Feed the extension in gradually. A knotless root that bulges has defeated the point.",
  guards=dict(top=120, sides=30, back=60, nape=25, fringe=80, crown=110),
  L=dict(top=10, sides=2, back=5, nape=1.5, fringe=6, crown=10),
  tech="feed-in braid from the root, featherweight tension", maint=8,
  finish=["braid sheen spray", "scalp oil"], tags=["braids", "knotless", "protective-style"],
  origin=("West Africa and the diaspora", "Feed-in braiding comes from West African technique and is now a global salon standard."))

s("zigzag-cornrows", "Zigzag cornrows",
  ["zigzag braids", "criss cross cornrows", "zig zag cornrows", "patterned cornrows"],
  "braids", "any", "3C 4A 4B 4C", ["oval", "diamond", "oblong"], ["round", "heart"],
  "Cornrows routed in a zigzag or criss-cross pattern — the parting is the design.",
  "Map the pattern with a comb before braiding. Re-routing mid-row shows.",
  guards=dict(top=100, sides=25, back=45, nape=20, fringe=65, crown=95),
  L=dict(top=8, sides=2, back=4, nape=1.5, fringe=5, crown=8),
  tech="pattern mapped then underhand braided flat", maint=7,
  finish=["braid sheen spray", "scalp oil"], tags=["braids", "pattern-work", "cornrows"],
  origin=("Africa and the diaspora", "Patterned cornrowing is a visual language in many African cultures; designs carry meaning, so ask before improvising."))

s("cornrow-fade", "Cornrows with fade",
  ["braided fade", "taper cornrows", "braids with fade", "fade and cornrows"],
  "braids", "masc", "4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "Straight-back cornrows on top with a clipper taper through the sides and nape.",
  "Braids first, fade second. Keep clipper work 5 mm clear of the first row.",
  guards=dict(top=90, sides=4.5, back=6, nape=3, fringe=60, crown=85),
  fade="taper", land="temple corner, finishing 10 mm below the first braid row",
  tech="straight-back cornrows, then clipper taper around them", maint=6,
  finish=["braid sheen spray", "scalp oil"], tags=["braids", "fade", "cornrows"],
  origin=("Africa and the diaspora", "Braids-plus-fade is a modern barbershop hybrid, common across Africa, the Caribbean and the diaspora."),
  L=dict(top=7, sides=0.5, back=0.6, nape=0.5, fringe=4, crown=7))

s("flat-twists", "Flat twists",
  ["flat twists", "two strand flat twists", "flat twist rows", "cornrow twists"],
  "coils", "any", "3C 4A 4B 4C", ["oval", "heart", "oblong"], ["square", "triangle"],
  "Two-strand twists worked flat against the scalp in rows — softer than cornrows, more definition.",
  "Twist flat to the scalp with no lift at the root. Rows 2 cm apart.",
  guards=dict(top=70, sides=20, back=30, nape=12, fringe=55, crown=65),
  L=dict(top=6, sides=1.5, back=2.5, nape=1, fringe=4, crown=6),
  tech="two-strand flat twist, cream only, no wax", maint=6,
  finish=["twisting cream", "scalp oil"], tags=["twists", "protective-style", "flat-twists"],
  origin=("Africa and the diaspora", "Flat twisting is a long-standing protective technique across the continent and diaspora."))

s("mini-twists", "Mini twists",
  ["mini twists", "small twists", "mini two strand twists", "fine twists"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "heart", "diamond"], ["square", "oblong"],
  "Very small two-strand twists worn long — fine, flexible and able to go up or out.",
  "Small sections, long appointment. Do not over-cream or the twists slip.",
  guards=dict(top=80, sides=20, back=30, nape=12, fringe=55, crown=75),
  L=dict(top=7, sides=1.5, back=2.5, nape=1, fringe=5, crown=7),
  tech="two-strand twist in 1 cm sections, cream only", maint=7,
  finish=["twisting cream", "hair oil"], tags=["twists", "protective-style", "long-appointment"],
  origin=("Pan-African / diaspora", "Mini twists are a modern protective standard for coily hair."))

s("passion-twists", "Passion twists",
  ["passion twist", "passion twists with curls", "boho twists", "water wave twists"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "heart", "round"], ["triangle", "square"],
  "Two-strand twists using a soft wavy extension for a looser, boho finish.",
  "Use the right extension — a straight braid hair reads wrong. Seal ends with hot water only if agreed.",
  guards=dict(top=110, sides=25, back=50, nape=20, fringe=75, crown=105),
  L=dict(top=8, sides=2, back=4, nape=1.5, fringe=5, crown=8),
  tech="two-strand twist with wavy extension, dipped ends", maint=8,
  finish=["twisting cream", "light mousse"], tags=["twists", "extensions", "protective-style"],
  origin=("Caribbean and African-American salon practice", "A recent diaspora style built on the two-strand twist; credit the technique rather than an invented ancestor."))

s("wave-taper", "Wave taper",
  ["taper waves", "low fade waves", "wave cut", "waves with taper"],
  "waves", "masc", "3C 4A 4B 4C", ["oval", "round", "oblong"], ["triangle", "diamond"],
  "Wave field kept on top with a low taper in front of the ear and around the nape.",
  "Cut with the grain. A wave field thrives on consistency — same taper every visit.",
  guards=dict(top=15, sides=4.5, back=4.5, nape=1.5, fringe=10, crown=13),
  fade="taper", land="top of the ear, wrapping the nape",
  lineup="razor line-up, 1 mm, no taper above the temple", maint=2,
  finish=["wave pomade", "brush"], tags=["waves", "taper", "brush-work"],
  origin=("African-American barbershop tradition", "Waves and their taper variations come from US Black barbershop culture."),
  L=dict(top=1, sides=0.4, back=0.4, nape=0.3, fringe=0.8, crown=1))


# ================================================================
# BLOCK 2 — East & Southeast Asian, Latin / US barbershop, European classics
# ================================================================
s("two-block", "Two-block cut",
  ["two block", "two block cut", "tú block", "two block hair", "korean two block"],
  "classic", "masc", "1A 1B 1C 2A 2B 2C", ["oval", "oblong", "heart"], ["round", "triangle"],
  "A short clippered back and sides left visibly separate from a longer top — the disconnect is the point.",
  "The block line must be crisp and level all the way round. Hide the guard line by setting it in a natural shadow.",
  guards=dict(top=85, sides=9, back=9, nape=6, fringe=75, crown=80),
  fade="none", land="occipital ridge — a hard disconnect, no fade",
  blend="clipper-over-comb", layer="top left long and weighty, no graduation",
  parting="side part optional, 3 mm comb part", maint=5,
  finish=["matte cream", "sea-salt spray"], tags=["two-block", "disconnected", "korean-style"],
  origin=("South Korea", "A staple of Korean men's salon work, now widely worn across East and Southeast Asia."),
  L=dict(top=7, sides=1, back=1, nape=0.6, fringe=6, crown=6.5))

s("comma-hair", "Comma hair",
  ["comma hair", "comma fringe", "comma style", "korean comma hair", "c shape fringe"],
  "classic", "masc", "1A 1B 1C 2A 2B", ["oval", "heart", "diamond"], ["round", "square"],
  "A fringe that curves inward like a comma, paired with soft sides — the K-drama silhouette.",
  "This is a styling cut as much as a cut. Teach the client the blow-dry or it will not hold.",
  guards=dict(top=90, sides=15, back=18, nape=10, fringe=85, crown=80),
  layer="long fringe, 90° crown, blended sides", parting="off-centre, 2 cm from centre",
  tech="round-brush blow-dry to bend the fringe inward", maint=5,
  finish=["soft wax", "blow-dry serum"], tags=["korean-style", "fringe", "blow-dry"],
  origin=("South Korea", "Popularised by Korean pop culture and salon technique in the 2010s."),
  L=dict(top=8, sides=2, back=2, nape=1, fringe=8, crown=7.5))

s("see-through-bangs", "See-through bangs",
  ["see through bangs", "see through fringe", "air bangs", "wispy bangs", "korean bangs"],
  "bangs", "fem", "1A 1B 1C 2A 2B", ["oval", "heart", "oblong"], ["square", "round"],
  "Feather-light fringe with visible forehead through it — airy, not solid.",
  "Cut dry, and take less than you think. Two centimetres too wide and it becomes a curtain.",
  guards=dict(top=150, sides=140, back=150, nape=130, fringe=95, crown=150),
  layer="fringe point-cut at 0° under the brow, interior untouched", maint=5,
  finish=["light serum", "dry shampoo"], tags=["bangs", "korean-style", "point-cut"],
  origin=("South Korea", "A Korean salon signature that spread through K-pop and K-drama styling."),
  L=dict(top=12, sides=10, back=11, nape=9, fringe=7, crown=12))

s("wolf-cut", "Wolf cut",
  ["wolf cut", "wolf haircut", "korean wolf cut", "soft wolf cut"],
  "shag", "any", "1C 2A 2B 2C 3A", ["oval", "heart", "diamond"], ["square", "oblong"],
  "Shag and mullet crossed: short choppy layers up top, longer disconnected back, curtain-ish fringe.",
  "The whole cut lives in the top layers. Do not thin the perimeter or it collapses.",
  guards=dict(top=115, sides=85, back=110, nape=80, fringe=100, crown=110),
  layer="heavy 180° top layers, disconnected nape", maint=9,
  finish=["texture spray", "sea-salt spray"], tags=["shag", "wolf-cut", "layered"],
  origin=("South Korea and Japan, via the 1970s shag", "Built on the Western shag and mullet, reshaped by East Asian salon work in the 2020s."))

s("hime-cut", "Hime cut",
  ["hime cut", "princess cut", "hime", "japanese princess cut", "blunt side locks"],
  "classic", "fem", "1A 1B 1C 2A", ["oval", "oblong", "heart"], ["round", "square"],
  "Blunt cheek-length side locks, a straight fringe, and long hair behind — a Japanese court silhouette.",
  "The side locks must be blunt and level on both sides. Measure twice, they are unforgiving.",
  guards=dict(top=170, sides=120, back=160, nape=150, fringe=110, crown=165),
  layer="zero layering — blunt perimeter and blunt side locks", maint=8,
  finish=["straightening serum", "shine spray"], tags=["blunt-cut", "japanese-style", "precision-baseline"],
  origin=("Japan", "Associated with Heian-period court women, revived in anime and street fashion. It is a costume reference in Japan, so treat it as styling, not heritage dress-up."))

s("korean-dandy-perm", "Dandy perm cut",
  ["dandy perm", "korean perm", "curly perm", "dandy cut", "soft perm men"],
  "classic", "masc", "1A 1B 1C 2A 2B", ["oval", "heart", "oblong"], ["square", "round"],
  "Soft waved top with neat sides, cut to hold a light perm and a side-swept fringe.",
  "Cut for the perm, not for the current length — shrinkage under a rod is 20%.",
  guards=dict(top=95, sides=12, back=15, nape=8, fringe=85, crown=88),
  tech="perm-rod direction set to the side, blended sides", maint=6,
  finish=["curl cream", "diffuser"], tags=["perm", "korean-style", "wavy-top"],
  origin=("South Korea", "Part of the Korean men's salon repertoire, common across East and Southeast Asia."),
  L=dict(top=9, sides=1.5, back=2, nape=1, fringe=8, crown=8))

s("bowl-cut", "Bowl cut",
  ["bowl cut", "mushroom cut", "pot cut", "pudding bowl"],
  "bob", "any", "1A 1B 2A", ["oval", "round", "heart"], ["oblong", "square"],
  "A level, rounded fringe cut that traces a clean bowl line above the ears and across the brow.",
  "Cut to the head shape, not to a literal bowl. The line must be level on both sides.",
  guards=dict(top=110, sides=90, back=100, nape=85, fringe=95, crown=105),
  layer="zero elevation, blunt round baseline", maint=7,
  finish=["smoothing serum"], tags=["blunt-cut", "retro", "level-baseline"],
  origin=("Europe, then East Asia", "A European 1960s cut that East Asian salons kept and refined; still a deliberate style choice."))

s("layered-medium-korean", "Layered medium cut",
  ["korean layered cut", "medium layered hair", "c-curl layers", "shoulder layers"],
  "layers", "fem", "1B 1C 2A 2B", ["oval", "round", "heart"], ["oblong", "triangle"],
  "Shoulder-length layers turned under in a soft C so the ends hug the neck.",
  "Layer from the chin down, never above. Blow-dry under to keep the C shape.",
  guards=dict(top=185, sides=160, back=175, nape=145, fringe=150, crown=180),
  layer="90° at the chin, sliding to 45° at the ends", maint=9,
  finish=["smoothing cream", "round brush"], tags=["layers", "korean-style", "shoulder-length"],
  origin=("South Korea", "A Korean salon standard for medium-length hair."))

s("burst-fade", "Burst fade",
  ["burst fade", "bust fade", "mohawk burst fade", "burst fade mohawk", "ear fade"],
  "fade", "masc", "1B 1C 2A 2B 2C 3A 3B", ["oval", "oblong", "heart"], ["square", "triangle"],
  "A fade that arcs around the ear and leaves a longer island of hair above it.",
  "The burst must arc, not climb. Keep both ears symmetrical or it reads as a mistake.",
  guards=dict(top=55, sides=3, back=6, nape=1.5, fringe=45, crown=50),
  fade="burst", land="temple, arcing around the ear to the occipital",
  blend="clipper-over-comb", maint=4,
  finish=["matte clay", "styling powder"], tags=["fade", "burst-fade", "curly-barbering"],
  origin=("Latin American and US barbershop", "A barbershop staple in Latin America and the US, now common worldwide."),
  L=dict(top=4.5, sides=0.5, back=0.6, nape=0.5, fringe=3.5, crown=4))

s("mohawk", "Mohawk",
  ["mohawk", "mohican", "mohawk cut", "center strip", "centre strip"],
  "short", "any", "1A 1B 1C 2A 2B 3A", ["oval", "oblong", "diamond"], ["round", "square"],
  "Sides cut short with a strip left up the centre, styled up or worn flat.",
  "Strip width is a proportion decision: 5–7 cm max. Ask before you go narrower.",
  guards=dict(top=60, sides=2, back=3, nape=1.5, fringe=50, crown=55),
  fade="high", land="parietal ridge either side of the strip", maint=4,
  finish=["strong pomade", "hairspray"], tags=["mohawk", "statement-cut", "fade"],
  origin=("Global street culture", "Named after the Mohawk people of North America, though the cut has no direct link to them. Prefer 'centre strip' if a client dislikes the name."),
  L=dict(top=5, sides=0.4, back=0.4, nape=0.4, fringe=4, crown=4.5))

s("edgar", "Edgar cut",
  ["edgar", "edgar cut", "edgar haircut", "bowl fringe edgar", "cuh cut"],
  "short", "masc", "1A 1B 1C 2A 3A", ["oval", "round", "square"], ["oblong", "heart"],
  "A short, blunt, perfectly straight fringe with tight sides — unbothered and precise.",
  "The fringe is the whole cut. Cut it blunt, dry and level, and no texturising.",
  guards=dict(top=45, sides=3, back=3, nape=1.5, fringe=40, crown=42),
  fade="mid", land="temple line, squared off", maint=4,
  finish=["matte paste", "edge control"], tags=["edgar", "blunt-fringe", "fade"],
  origin=("Mexican-American and US Chicano barbershop", "Known as the Edgar in US barbershop culture with Chicano roots; regional names vary, so ask what the client calls it."),
  L=dict(top=4, sides=0.5, back=0.5, nape=0.5, fringe=3.5, crown=3.8))

s("drop-fade", "Drop fade",
  ["drop fade", "dropped fade", "curved fade", "drop fade with curls"],
  "fade", "masc", "1B 1C 2A 2B 3A 3B 4A", ["oval", "round", "square"], ["oblong", "diamond"],
  "A fade whose baseline drops behind the ear instead of running level — it changes the head's silhouette.",
  "Mark the drop point behind the ear first. Both sides must land at the same height.",
  guards=dict(top=35, sides=3, back=4, nape=1.5, fringe=28, crown=32),
  fade="drop", land="drops behind the ear, ending at the occipital bone", maint=4,
  finish=["matte cream", "styling powder"], tags=["fade", "drop-fade", "silhouette"],
  origin=("US barbershop", "A modern US barbershop standard, adopted worldwide."),
  L=dict(top=3, sides=0.5, back=0.5, nape=0.5, fringe=2.5, crown=2.8))

s("high-fade", "High fade",
  ["high fade", "high skin fade", "high bald fade", "hi fade"],
  "fade", "masc", "1B 1C 2A 2B 3A 3B 4A 4B", ["oval", "oblong", "round"], ["heart", "diamond"],
  "The fade starts high on the head and finishes at skin, leaving a compact top.",
  "Do not creep above the parietal ridge or the top looks stranded. Keep the line-up honest.",
  guards=dict(top=30, sides=1.5, back=1.5, nape=0.8, fringe=25, crown=28),
  fade="high", land="parietal ridge, roughly 50 mm above the ear", maint=3,
  finish=["matte clay"], tags=["fade", "skin-fade", "high-fade"],
  origin=("US barbershop", "Part of the standard fade family developed in US Black and Latino barbershops."),
  L=dict(top=2.5, sides=0.3, back=0.3, nape=0.3, fringe=2, crown=2.5))

s("mid-fade", "Mid fade",
  ["mid fade", "medium fade", "middle fade", "mid skin fade"],
  "fade", "masc", "1B 1C 2A 2B 3A 3B 4A 4B", ["oval", "square", "round"], ["heart", "triangle"],
  "The balanced fade: starts just above the ear, so it flatters nearly every head shape.",
  "The safest fade to recommend. Keep the transition band even and the top proportional.",
  guards=dict(top=30, sides=3, back=3, nape=1.5, fringe=25, crown=28),
  fade="mid", land="mid ear, 25 mm above the top of the ear", maint=4,
  finish=["matte clay", "pomade"], tags=["fade", "mid-fade", "versatile"],
  origin=("US barbershop", "A standard of the global fade family."),
  L=dict(top=2.5, sides=0.4, back=0.4, nape=0.4, fringe=2, crown=2.5))

s("low-fade", "Low fade",
  ["low fade", "low skin fade", "low drop fade", "gentleman fade"],
  "fade", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B 4C", ["oval", "square", "triangle"], ["round", "oblong"],
  "A short, discreet fade that hugs the hairline — conservative enough for any workplace.",
  "Keep the transition tight; a low fade with a sloppy blend just looks grown out.",
  guards=dict(top=35, sides=4.5, back=4.5, nape=1.5, fringe=28, crown=32),
  fade="low", land="hairline, 10 mm above the ear", maint=5,
  finish=["light pomade", "matte cream"], tags=["fade", "low-fade", "workplace"],
  origin=("US barbershop", "The most conservative member of the fade family."),
  L=dict(top=3, sides=0.4, back=0.4, nape=0.4, fringe=2.5, crown=2.8))

s("taper-fade", "Taper fade",
  ["taper fade", "taper", "semi fade", "taper cut"],
  "taper", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "A short taper at the temples and nape with the rest left soft — grown-in, never severe.",
  "Taper only where the hairline asks for it. Blend freehand, not with a guard line.",
  guards=dict(top=40, sides=6, back=6, nape=3, fringe=32, crown=36),
  fade="taper", land="temple and nape only", maint=5,
  finish=["matte cream", "light pomade"], tags=["taper", "low-maintenance", "fade"],
  origin=("Global barbershop", "Tapering is the oldest finishing technique in barbering; no single origin."),
  L=dict(top=3.5, sides=0.6, back=0.6, nape=0.4, fringe=2.5, crown=3))

s("shadow-fade", "Shadow fade",
  ["shadow fade", "zero fade", "no guard fade", "shadow line fade"],
  "fade", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B", ["oval", "square", "round"], ["heart", "triangle"],
  "Skin at the bottom with the faintest shadow above it — the softest version of a skin fade.",
  "Shadow work is a light-hand skill. Cut it in daylight, not under one hard lamp.",
  guards=dict(top=30, sides=0.8, back=0.8, nape=0.5, fringe=25, crown=28),
  fade="skin", land="hairline, blended up to 25 mm", maint=3,
  finish=["matte clay"], tags=["fade", "skin-fade", "light-hand"],
  origin=("US barbershop", "A refinement of the skin fade within US barbershop craft."),
  L=dict(top=2.5, sides=0.3, back=0.3, nape=0.3, fringe=2, crown=2.5))

s("line-up", "Line-up (edge-up)",
  ["line up", "lineup", "edge up", "hairline line up", "edge up cut"],
  "line-up", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B 4C", ["oval", "square", "round"], ["heart", "oblong"],
  "No length taken — just the hairline, temples and nape razored into a clean edge.",
  "Follow the natural hairline. A line-up that invents a hairline is a two-week mistake.",
  guards=dict(top=20, sides=5, back=5, nape=3, fringe=15, crown=18),
  lineup="razor edge across the forehead, temples and nape", maint=2,
  finish=["edge control", "razor gel"], tags=["line-up", "edge-work", "quick-service"],
  origin=("US Black and Latino barbershop", "Edge work is a signature of US Black and Chicano barbershop culture."))

s("bald-fade", "Bald fade",
  ["bald fade", "skin bald fade", "bald taper", "zero bald fade"],
  "fade", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B", ["oval", "square", "oblong"], ["round", "heart"],
  "Clippered to skin from the hairline up to the ridge, with a hard clean top edge.",
  "Blade work only at the bottom. Protect the blade line with a fresh blade and a light hand.",
  guards=dict(top=25, sides=0.5, back=0.5, nape=0.5, fringe=20, crown=22),
  fade="skin", land="hairline to the parietal ridge, blended at the very top", maint=3,
  finish=["shave balm", "matte clay"], tags=["fade", "bald-fade", "razor"],
  origin=("US barbershop", "The bald fade is a standard in Black and Latino barbershops."),
  L=dict(top=2, sides=0.2, back=0.2, nape=0.2, fringe=1.5, crown=2))

s("hard-part", "Hard part",
  ["hard part", "hard part fade", "razor part", "carved part"],
  "fade", "masc", "1A 1B 1C 2A 2B", ["oval", "square", "oblong"], ["round", "heart"],
  "A razored parting line cut into the fade — a deliberate architectural detail.",
  "The part is permanent until it grows out. Place it on the natural parting first.",
  guards=dict(top=40, sides=3, back=3, nape=1.5, fringe=35, crown=38),
  fade="mid", land="temple, 20 mm above the ear",
  parting="razor part, 2 mm wide, left temple to crown", maint=4,
  finish=["pomade", "edge control"], tags=["fade", "hard-part", "razor-detail"],
  origin=("US barbershop", "A modern detail cut, popular worldwide."),
  L=dict(top=3.5, sides=0.5, back=0.5, nape=0.5, fringe=3, crown=3.4))

s("crew-cut", "Crew cut",
  ["crew cut", "crew", "college cut", "short back and sides tidy"],
  "short", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "oblong", "square"], ["round", "heart"],
  "Short clipper sides with a slightly longer top, combed forward to the hairline.",
  "Keep a little weight at the front. A crew cut flat all over is a military cut, not this.",
  guards=dict(top=20, sides=6, back=6, nape=3, fringe=16, crown=18),
  blend="clipper-over-comb", finish=["matte cream", "light pomade"], maint=4,
  finish_note="A small amount of front lift is what separates it from a buzz.",
  finish_products=["matte cream"], tags=["short-back-and-sides", "classic", "low-maintenance"],
  origin=("Europe and North America", "A 20th-century collegiate and military cut, now a global classic."),
  L=dict(top=1.8, sides=0.6, back=0.6, nape=0.4, fringe=1.5, crown=1.8))

s("ivy-league", "Ivy League",
  ["ivy league", "ivy cut", "ivy league haircut", "harvard cut", "princeton"],
  "short", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "oblong", "heart"], ["round", "square"],
  "Short tapered sides and a fringe left long enough to sweep to one side — collegiate, not military.",
  "The front is everything: leave 3 cm and push it sideways. Never cut the fringe blunt.",
  guards=dict(top=30, sides=6, back=6, nape=3, fringe=28, crown=28),
  fade="taper", blend="scissor-over-comb",
  parting="side part, hard or soft", tech="scissor-cut top, pushed to the side and dried in",
  finish=["light pomade", "matte clay"], tags=["ivy-league", "side-part", "preppy"],
  origin=("North American universities", "Named for the US Ivy League colleges in the mid-20th century."),
  L=dict(top=2.8, sides=0.6, back=0.6, nape=0.4, fringe=2.5, crown=2.6))

s("french-crop", "French crop",
  ["french crop", "crop", "crop top", "short crop", "caesar crop"],
  "short", "masc", "1A 1B 1C 2A 2B 3A 3B", ["oval", "round", "square"], ["oblong", "heart"],
  "A blunt fringe with short sides — simple, sharp and the most requested crop going.",
  "The fringe should be blunt, not blended. Leave 2–3 cm of texture on top.",
  guards=dict(top=30, sides=4.5, back=4.5, nape=1.5, fringe=30, crown=28),
  fade="mid", land="temple, tapering at the nape", maint=4,
  finish=["matte paste", "texture powder"], tags=["crop", "fringe", "fade"],
  origin=("France and wider Europe", "A French peasant-inspired crop turned modern barbershop standard."),
  L=dict(top=2.8, sides=0.5, back=0.5, nape=0.4, fringe=3, crown=2.6))

s("textured-crop", "Textured crop",
  ["textured crop", "textured fringe", "messy crop", "choppy crop", "textured french crop"],
  "short", "masc", "1B 1C 2A 2B 3A 3B 3C", ["oval", "round", "square"], ["oblong", "heart"],
  "Top sliced and point-cut for visible texture, worn forward with a broken fringe.",
  "Texture comes from point-cutting, not thinning shears. Thin it and it frizzes.",
  guards=dict(top=35, sides=3, back=3, nape=1.5, fringe=32, crown=32),
  fade="mid", tech="point-cut and slice the top for visible texture", maint=4,
  finish=["matte paste", "sea-salt spray"], tags=["crop", "texture", "fade"],
  origin=("UK and European barbershop", "Grew out of the French crop with a British barbershop texture focus."),
  L=dict(top=3, sides=0.5, back=0.5, nape=0.5, fringe=3, crown=2.8))

s("quiff", "Quiff",
  ["quiff", "modern quiff", "swept quiff", "front quiff"],
  "classic", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "oblong", "square"], ["round", "heart"],
  "Volume lifted at the front and swept back, with tighter sides to hold the contrast.",
  "The front needs 5–7 cm and proper blow-dry. Cut it and it dies by lunchtime.",
  guards=dict(top=55, sides=10, back=12, nape=6, fringe=55, crown=45),
  layer="90° at the front, dropped to 45° through the crown", maint=6,
  finish=["pomade", "blow-dry lotion", "hairspray"], tags=["quiff", "volume", "blow-dry"],
  origin=("Europe", "A mid-century European style, revived repeatedly since the 1980s."),
  L=dict(top=5, sides=1, back=1.2, nape=0.6, fringe=5, crown=4))

s("pompadour", "Pompadour",
  ["pompadour", "pomp", "pompadour fade", "modern pompadour"],
  "classic", "masc", "1A 1B 1C 2A 2B", ["oval", "oblong", "square"], ["round", "heart"],
  "High front volume swept back over tighter sides — the classic rock-and-roll silhouette.",
  "Front length is non-negotiable: 7 cm minimum. Build it with a round brush, not with wax.",
  guards=dict(top=70, sides=9, back=12, nape=6, fringe=70, crown=55),
  layer="90° front elevation, graduated crown", maint=6,
  finish=["pomade", "blow-dry lotion"], tags=["pompadour", "volume", "classic"],
  origin=("Europe, via 1950s rock and roll", "Named for Madame de Pompadour's 18th-century hairstyle; the men's version arrived through 1950s rockabilly."),
  L=dict(top=6.5, sides=1, back=1.2, nape=0.6, fringe=6.5, crown=5))

s("slick-back", "Slick back",
  ["slick back", "slicked back", "pomade slick back", "wet look slick back"],
  "classic", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "square", "oblong"], ["round", "heart"],
  "All hair combed straight back with a high-shine finish — clean, deliberate, slightly dangerous.",
  "The cut must be level all round. Slicked-back hair exposes every uneven section.",
  guards=dict(top=60, sides=13, back=15, nape=8, fringe=60, crown=55),
  parting="none — all hair directed back", maint=6,
  finish=["high-shine pomade", "grooming cream"], tags=["slick-back", "high-shine", "classic"],
  origin=("Europe and Latin America", "A 1920s–50s standard that never left; still a barbershop staple."),
  L=dict(top=5.5, sides=1.3, back=1.5, nape=0.8, fringe=5.5, crown=5))

s("side-part", "Side part",
  ["side part", "classic side part", "side parting", "gentleman's cut", "old money cut"],
  "classic", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "square", "oblong"], ["round", "heart"],
  "A hard or soft parting with the long side combed over — the most reliable smart cut there is.",
  "Follow the natural parting. Force a part against the growth and it fights back by day two.",
  guards=dict(top=50, sides=10, back=12, nape=6, fringe=48, crown=45),
  fade="taper", maint=5,
  finish=["pomade", "comb"], tags=["side-part", "classic", "taper"],
  origin=("Europe and North America", "A 20th-century business standard, still the reference point for a smart cut."),
  L=dict(top=4.5, sides=1, back=1.2, nape=0.6, fringe=4.5, crown=4))

s("undercut", "Undercut",
  ["undercut", "disconnected undercut", "side sweep undercut", "undercut with long top"],
  "classic", "any", "1A 1B 1C 2A 2B 3A", ["oval", "oblong", "heart"], ["round", "square"],
  "Long top over shaved sides with a hard disconnect — maximum contrast, minimum fuss.",
  "The disconnect is a choice, not an accident. Keep the line level or the whole cut looks sloppy.",
  guards=dict(top=80, sides=4.5, back=6, nape=3, fringe=70, crown=75),
  layer="long weight on top, no graduation", maint=6,
  finish=["pomade", "texture spray"], tags=["undercut", "disconnected", "statement-cut"],
  origin=("Europe, via punk and barbershop", "Rooted in early-20th-century European cuts, repopularised by punk and later barbershop revival."),
  L=dict(top=7, sides=0.6, back=0.6, nape=0.5, fringe=6, crown=6.5))

s("buzz-cut", "Buzz cut",
  ["buzz cut", "buzz", "baldy", "number one all over", "army cut"],
  "short", "any", "1A 1B 1C 2A 2B 3A 3B 3C 4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "One guard, all over, edge cleaned. Fifteen minutes, zero maintenance.",
  "Ask what number before you start. 'Short' means four different things to four people.",
  guards=dict(top=9, sides=9, back=9, nape=6, fringe=8, crown=9),
  blend="clipper-over-comb", layer="single uniform guard", maint=4,
  finish=["scalp moisturiser"], tags=["buzz", "low-maintenance", "uniform"],
  origin=("Global military and barbershop", "A universal short cut with military roots in many countries."),
  L=dict(top=0.8, sides=0.8, back=0.8, nape=0.5, fringe=0.7, crown=0.8))

s("caesar", "Caesar",
  ["caesar", "caesar cut", "julius caesar", "flat fringe crop"],
  "short", "masc", "1A 1B 1C 2A 2B 3A 3B 3C 4A", ["oval", "square", "round"], ["oblong", "heart"],
  "Short all over with a straight, slightly forward fringe — the crop's quieter cousin.",
  "Fringe edge must be blunt and level. Keep it forward, never lifted.",
  guards=dict(top=20, sides=4.5, back=4.5, nape=1.5, fringe=18, crown=18),
  blend="clipper-over-comb", maint=4,
  finish=["matte cream"], tags=["caesar", "crop", "blunt-fringe"],
  origin=("US barbershop", "Named after the Roman emperor's fringe; adopted across US barbershops."),
  L=dict(top=1.8, sides=0.5, back=0.5, nape=0.4, fringe=1.8, crown=1.8))

s("skin-fade-curly-top", "Curly top skin fade",
  ["curly fade", "curly top fade", "skin fade with curls", "curly taper fade"],
  "fade", "masc", "2C 3A 3B 3C 4A", ["oval", "square", "oblong"], ["round", "heart"],
  "Curls left long on top with a skin fade underneath — contrast between texture and blade work.",
  "Cut the top dry, curl by curl. Wet-cut curls end up 4 cm shorter than the client expected.",
  guards=dict(top=50, sides=1.5, back=2, nape=0.8, fringe=45, crown=48),
  fade="skin", land="hairline, blended up 30 mm", tech="dry curl-by-curl shaping on top", maint=4,
  finish=["curl cream", "matte clay"], tags=["fade", "curly", "skin-fade"],
  origin=("Global barbershop", "A modern merge of fade craft and natural curl styling."),
  L=dict(top=4.5, sides=0.3, back=0.3, nape=0.3, fringe=4, crown=4.5))

s("taper-with-beard", "Taper with sculpted beard",
  ["taper and beard", "cut and beard", "taper fade beard", "full service taper"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 4A", ["oval", "square", "oblong"], ["round", "heart"],
  "A clean taper on the hair, matched to a sculpted beard with a razored cheek and neck line.",
  "Match beard length to the taper height. Discuss neckline position before the razor comes out.",
  guards=dict(top=40, sides=6, back=6, nape=3, fringe=32, crown=36),
  beard=dict(length_mm=12, cheek_line_mm=0.8, neck_line_mm=0.5, guard_us="#1", guard_uk="Grade 1"),
  tech="beard shaped with clipper and comb, then razor the lines", maint=3,
  finish=["beard oil", "beard balm"], tags=["beard", "taper", "full-service"],
  origin=("Global barbershop", "Cut-and-beard pairing is a universal modern barbershop service."),
  L=dict(top=3.5, sides=0.6, back=0.6, nape=0.4, fringe=2.5, crown=3))


# ================================================================
# BLOCK 3 — women's shapes, bobs, pixies, layers, bangs, shags, beards
# ================================================================
s("classic-bob", "Classic bob",
  ["bob", "bob cut", "chin length bob", "blunt bob"],
  "bob", "fem", "1A 1B 1C 2A 2B", ["oval", "heart", "oblong"], ["square", "round"],
  "Chin-length, level and blunt, with the ends turned under just enough to hold the line.",
  "Cut it dry or check it twice — a bob that sits uneven at the jaw cannot be hidden.",
  layer="zero elevation to the perimeter, minimal interior texturising", maint=7,
  finish=["smoothing serum", "flat iron"], tags=["bob", "blunt-cut", "precision-baseline"],
  origin=("Europe", "The bob entered fashion in the 1910s and has been reinvented every decade since."),
  L=dict(top=11, sides=9, back=10, nape=8.5, fringe=10, crown=10.5))

s("french-bob", "French bob",
  ["french bob", "short french bob", "jaw bob", "french girl bob"],
  "bob", "fem", "1A 1B 1C 2A 2B 3A", ["oval", "heart", "diamond"], ["oblong", "square"],
  "A shorter bob cut at the jaw with a soft fringe — slightly undone, never stiff.",
  "Keep it above the collarbone and barely layered. Too much texture and it becomes a crop.",
  layer="minimal interior layer, point-cut ends", maint=6,
  finish=["texture spray", "light oil"], tags=["bob", "french", "low-effort"],
  origin=("France", "A Parisian salon standard, popularised globally through film and fashion."),
  L=dict(top=10, sides=8, back=9, nape=7.5, fringe=9, crown=9.5))

s("wavy-lob", "Wavy lob",
  ["lob", "long bob", "wavy long bob", "collarbone lob", "shoulder bob"],
  "bob", "any", "1C 2A 2B 2C 3A", ["oval", "round", "heart"], ["square", "oblong"],
  "A bob that reaches the collarbone, cut to fall in a soft wave rather than a straight line.",
  "Cut for the client's natural wave pattern, not the version in the reference photo.",
  layer="45° interior layering to release the wave", maint=8,
  finish=["wave cream", "sea-salt spray"], tags=["lob", "medium-length", "wavy"],
  origin=("Global salon", "The lob is a modern global salon staple rather than a single-culture style."))

s("graduated-bob", "Graduated bob",
  ["graduated bob", "grad bob", "stacked bob", "back stacked bob"],
  "bob", "fem", "1A 1B 1C 2A 2B", ["oval", "oblong", "square"], ["round", "heart"],
  "Shorter and stacked at the back, longer at the front — it lifts the neckline and adds shape.",
  "Build the graduation slowly at the nape. A hard step reads as an accident.",
  layer="stacked 30° at the nape, 90° through the sides", maint=7,
  finish=["volume mousse", "round brush"], tags=["bob", "graduated", "volume"],
  origin=("European salon", "A classic salon shape, especially popular from the 1960s onwards."),
  L=dict(top=13, sides=11, back=9, nape=7, fringe=11, crown=12))

s("asymmetric-bob", "Asymmetric bob",
  ["asymmetric bob", "asymmetrical bob", "angled bob", "a line bob"],
  "bob", "fem", "1A 1B 1C 2A 2B 3A", ["oval", "heart", "oblong"], ["round", "square"],
  "One side longer than the other, angled from jaw to collarbone — graphic and deliberate.",
  "Pick the short side with the client's parting. Angling against it fights the fall.",
  layer="zero elevation, angled baseline", maint=7,
  finish=["smoothing serum", "flat iron"], tags=["bob", "asymmetric", "graphic"],
  origin=("Global salon", "A 1960s Vidal Sassoon-era idea that became a salon standard."),
  L=dict(top=13, sides=12, back=12, nape=10, fringe=12, crown=12.5))

s("inverted-bob", "Inverted bob",
  ["inverted bob", "inverted lob", "undercut bob", "short back long front bob"],
  "bob", "fem", "1A 1B 1C 2A 2B", ["oval", "oblong", "heart"], ["round", "square"],
  "Short and close at the nape, longer at the jaw — the back does the work.",
  "The nape must be clean and squared. Interior weight is what makes it sit.",
  layer="30° at the nape, 0° at the front", maint=7,
  finish=["smoothing serum", "round brush"], tags=["bob", "nape", "graphic"],
  origin=("Global salon", "A variation of the graduated bob, widely taught in salon training."),
  L=dict(top=13, sides=11, back=8.5, nape=6.5, fringe=11, crown=12))

s("tapered-natural-bob", "Tapered natural bob",
  ["natural bob", "tapered bob natural hair", "afro bob", "coily bob", "rounded natural bob"],
  "bob", "fem", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "Coily hair shaped into a rounded bob with a tapered nape — volume controlled, not flattened.",
  "Shape it dry or it will shrink past the length you agreed on. Taper the nape only.",
  guards=dict(top=110, sides=35, back=50, nape=15, fringe=90, crown=105),
  layer="rounded interior shape, tapered nape", tech="dry shape-cutting with pick and scissors", maint=6,
  finish=["curl cream", "light oil"], tags=["bob", "natural-hair", "shrinkage-aware"],
  origin=("Pan-African / diaspora", "A natural-hair shape that works with shrinkage rather than against it."),
  L=dict(top=11, sides=3.5, back=5, nape=1.5, fringe=9, crown=10.5))

s("twist-out-bob", "Twist-out bob",
  ["twist out bob", "twist out", "twist out curls", "defined twist out"],
  "bob", "any", "3A 3B 3C 4A 4B", ["oval", "heart", "round"], ["oblong", "triangle"],
  "Hair twisted, set, then released into a defined, elongated bob shape.",
  "Set on damp hair with a firm hold, dry fully, then release. Never separate before dry.",
  guards=dict(top=95, sides=30, back=45, nape=20, fringe=80, crown=90),
  tech="set in two-strand twists, dry, then release and shape", maint=6,
  finish=["setting foam", "oil on ends"], tags=["natural-hair", "twist-out", "defined-curl"],
  origin=("Pan-African / diaspora", "Twist-outs are core natural-hair practice across the diaspora."),
  L=dict(top=9, sides=3, back=4.5, nape=2, fringe=7, crown=9))

s("curly-bob", "Curly bob",
  ["curly bob", "curl bob", "rounded curly bob", "short curly cut"],
  "bob", "any", "2C 3A 3B 3C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "A bob built from the curl pattern up — cut dry, curl by curl, so the shape holds without heat.",
  "Cut dry and let each curl sit where it lives. Wet-cutting curls is guesswork.",
  layer="curl-by-curl internal shaping, rounded perimeter", maint=7,
  finish=["curl cream", "gel cast"], tags=["curly", "bob", "dry-cut"],
  origin=("Global curl-specialist salons", "Method cutting for curls was codified by curl-specialist salons from the 2000s."),
  L=dict(top=13, sides=11, back=12, nape=10, fringe=12, crown=12.5))

s("italian-bob", "Italian bob",
  ["italian bob", "shaggy bob", "italian shag bob", "layered shaggy bob"],
  "bob", "fem", "1C 2A 2B 2C 3A", ["oval", "heart", "oblong"], ["square", "round"],
  "A bob with movement cut in — layered, slightly shaggy, best worn a little undone.",
  "Layer through the ends but keep the baseline visible, or it turns into a shag.",
  layer="90° layers through the perimeter, point-cut ends", maint=8,
  finish=["texture spray", "sea-salt spray"], tags=["bob", "layered", "italian"],
  origin=("Italy", "An Italian salon take on the bob, popular worldwide through the 2020s."))

s("pixie-cut", "Pixie cut",
  ["pixie", "short pixie", "classic pixie", "pixie haircut"],
  "pixie", "any", "1A 1B 1C 2A 2B 3A", ["oval", "heart", "diamond"], ["round", "square"],
  "Short, close and shaped to the head with a longer piece at the fringe.",
  "The nape sets the shape. Keep the fringe soft so it can be worn up or down.",
  guards=dict(top=40, sides=18, back=20, nape=10, fringe=38, crown=38),
  blend="scissor-over-comb", tech="point-cut ends, no thinning on fine hair", maint=5,
  finish=["texture paste", "dry shampoo"], tags=["pixie", "short", "low-maintenance"],
  origin=("Europe, via 1950s film and 1960s fashion", "Popularised by Audrey Hepburn and 1960s British styling."),
  L=dict(top=3.5, sides=1.5, back=1.8, nape=1, fringe=3.5, crown=3.5))

s("shaggy-pixie", "Shaggy pixie",
  ["shaggy pixie", "messy pixie", "choppy pixie", "textured pixie"],
  "pixie", "fem", "1C 2A 2B 2C 3A", ["oval", "heart", "square"], ["round", "oblong"],
  "A pixie with visible layers and ragged ends — deliberately unfinished.",
  "Piece it out with paste, and don't over-blend the fringe or it disappears.",
  guards=dict(top=45, sides=16, back=18, nape=9, fringe=40, crown=42),
  layer="90° crown layers, sliced ends", maint=5,
  finish=["texture paste", "sea-salt spray"], tags=["pixie", "texture", "layered"],
  origin=("Global salon", "A modern textured variation on the classic pixie."),
  L=dict(top=4, sides=1.4, back=1.6, nape=0.9, fringe=4, crown=4))

s("curly-pixie", "Curly pixie",
  ["curly pixie", "natural pixie", "curly short cut", "pixie curly hair"],
  "pixie", "any", "2C 3A 3B 3C 4A", ["oval", "heart", "diamond"], ["round", "square"],
  "Short curl shape with the volume left where it grows — cut dry, worn with definition.",
  "Dry cut only. Leave the top longer than instinct says; curls shrink 20–30%.",
  guards=dict(top=55, sides=20, back=22, nape=10, fringe=45, crown=50),
  tech="dry curl-by-curl shaping, tapered nape", maint=5,
  finish=["curl cream", "gel cast"], tags=["pixie", "curly", "dry-cut"],
  origin=("Global curl-specialist salons", "A curl-method short cut rather than a traditional barbershop pixie."),
  L=dict(top=4.5, sides=1.6, back=1.8, nape=1, fringe=4, crown=4.5))

s("bixie", "Bixie",
  ["bixie", "bixie cut", "bob pixie hybrid", "pixie bob"],
  "pixie", "fem", "1B 1C 2A 2B 2C 3A", ["oval", "heart", "oblong"], ["square", "round"],
  "Between a bob and a pixie: bob-length at the front, pixie-short at the back.",
  "Keep the front jaw-length and the back tight. Too much length at the nape kills the shape.",
  guards=dict(top=75, sides=45, back=30, nape=12, fringe=70, crown=70),
  layer="long front, short stacked back", maint=6,
  finish=["texture spray", "matte cream"], tags=["bixie", "hybrid", "medium-short"],
  origin=("Global salon", "A 2020s hybrid shape named by the internet rather than any single tradition."))

s("mixie", "Mixie",
  ["mixie", "mixie cut", "mullet pixie", "mixie haircut"],
  "pixie", "any", "1C 2A 2B 2C 3A", ["oval", "heart", "diamond"], ["round", "oblong"],
  "A mullet cut short: cropped sides, textured top, a little length left at the back.",
  "The tail needs to be a deliberate shape, not what is left over.",
  guards=dict(top=50, sides=14, back=25, nape=35, fringe=42, crown=45),
  layer="heavy top texture, disconnected short tail", maint=6,
  finish=["texture paste", "sea-salt spray"], tags=["mixie", "mullet", "texture"],
  origin=("Global salon", "A 2020s hybrid of the mullet and the pixie."),
  L=dict(top=4.5, sides=1.2, back=2.5, nape=3, fringe=4, crown=4.2))

s("long-layers", "Long layers",
  ["long layers", "layered long hair", "long layered cut", "layers long"],
  "layers", "any", "1A 1B 1C 2A 2B 2C 3A", ["oval", "oblong", "square"], ["round", "heart"],
  "Length kept, weight removed — layers start below the collarbone so the ends still look full.",
  "Start layers no higher than the collarbone. High layers on long hair end up looking thin.",
  layer="180° at the crown, sliding to 90° at the face frame", maint=10,
  finish=["leave-in conditioner", "light oil"], tags=["layers", "long-hair", "low-maintenance"],
  origin=("Global salon", "A universal salon standard for long hair."))

s("face-framing-layers", "Face-framing layers",
  ["face framing layers", "face frame", "money piece layers", "curtain layers"],
  "layers", "fem", "1B 1C 2A 2B 2C 3A", ["oval", "oblong", "heart"], ["square", "round"],
  "Layers that start at the cheekbone and blend back — width where the face needs it.",
  "Map the shortest layer to the cheekbone before cutting anything else.",
  layer="45° from the cheekbone back, 90° at the crown", maint=8,
  finish=["volume spray", "round brush"], tags=["layers", "face-shape", "long-hair"],
  origin=("Global salon", "A technique rather than a single style, taught in every modern salon."))

s("long-u-cut", "Long U-cut",
  ["u cut", "long u cut", "u shape haircut", "round u cut"],
  "layers", "fem", "1A 1B 1C 2A 2B", ["oval", "oblong", "heart"], ["square", "triangle"],
  "Long hair cut so the back forms a soft U instead of a blunt line.",
  "Section cleanly and cut to the U curve, not to a straight baseline.",
  layer="0° baseline shaped to a U, minimal interior layer", maint=10,
  finish=["smoothing serum", "shine spray"], tags=["layers", "long-hair", "curved-baseline"],
  origin=("South and East Asia", "Widely used across Asian and global salons for long straight hair."))

s("butterfly-cut", "Butterfly cut",
  ["butterfly cut", "butterfly haircut", "butterfly layers", "90s layers"],
  "layers", "fem", "1C 2A 2B 2C 3A", ["oval", "heart", "round"], ["square", "oblong"],
  "Short face-framing layers on top with long flowing back sections — width, not length, on show.",
  "The top layer must be short enough to pop and long enough to blend. Check it dry.",
  layer="deep 180° top layer, long disconnected back", maint=9,
  finish=["volume mousse", "round brush"], tags=["layers", "volume", "90s-revival"],
  origin=("1990s North American salon", "A 1990s layered shape that returned via social media in the 2020s."))

s("hush-cut", "Hush cut",
  ["hush cut", "hush haircut", "soft shag layers", "korean hush cut"],
  "layers", "fem", "1B 1C 2A 2B 2C", ["oval", "heart", "oblong"], ["round", "square"],
  "Very fine, soft layers through the front with a longer, quieter back — movement without bulk.",
  "Fine layers, light hands. If the sections are too big it becomes a standard shag.",
  layer="fine 90° layers through the front, blended back", maint=8,
  finish=["texture spray", "light oil"], tags=["layers", "soft-shag", "korean-style"],
  origin=("South Korea", "A recent Korean salon shape, spread through social video."))

s("v-cut", "V-cut",
  ["v cut", "v shape haircut", "deep v cut", "v baseline"],
  "layers", "fem", "1A 1B 1C 2A 2B", ["oval", "oblong", "heart"], ["square", "triangle"],
  "Long hair finished in a V at the back instead of a straight line.",
  "Mark the centre point first, then cut both sides to it. Symmetry is the whole cut.",
  layer="0° baseline cut to a V, light interior layer", maint=10,
  finish=["smoothing serum"], tags=["layers", "long-hair", "v-baseline"],
  origin=("Global salon", "Common where long, straight hair is the standard — particularly across Asia and Latin America."))

s("one-length-long", "Long one-length",
  ["one length", "one length hair", "blunt long hair", "straight across cut"],
  "layers", "any", "1A 1B 1C 2A 2B", ["oval", "oblong", "diamond"], ["round", "square"],
  "No layers, no graduation: one clean baseline across the back.",
  "Cut dry and check it in sections. Any dip in a blunt line is obvious from behind.",
  layer="zero elevation throughout", maint=10,
  finish=["smoothing serum", "shine spray"], tags=["blunt-cut", "long-hair", "precision-baseline"],
  origin=("Global salon", "The oldest and least forgiving cut in hairdressing."))

s("curtain-bangs", "Curtain bangs",
  ["curtain bangs", "curtain fringe", "middle part bangs", "bottleneck bangs"],
  "bangs", "any", "1B 1C 2A 2B 2C 3A", ["oval", "oblong", "heart"], ["square", "round"],
  "A centre-parted fringe that sweeps away from the face on both sides.",
  "Cut the shortest point at the cheekbone and sweep back. Blunt edges ruin the curtain.",
  layer="45° sweep from cheekbone back", maint=6,
  finish=["round brush", "light serum"], tags=["bangs", "curtain-bangs", "face-framing"],
  origin=("Global salon", "A Brigitte Bardot-era fringe that returned in the 2020s."))

s("blunt-fringe", "Blunt fringe",
  ["blunt bangs", "blunt fringe", "straight across bangs", "full fringe"],
  "bangs", "any", "1A 1B 1C 2A 2B", ["oval", "oblong", "heart"], ["round", "square"],
  "A heavy fringe cut straight across, sitting just above the brows.",
  "Cut dry, a millimetre at a time, and keep it level with the brow line on both sides.",
  layer="0° blunt fringe, no point-cutting", maint=4,
  finish=["smoothing serum"], tags=["bangs", "blunt-cut", "fringe"],
  origin=("Global salon", "A classic fringe shape in Western and East Asian salons alike."))

s("side-swept-bangs", "Side-swept bangs",
  ["side swept bangs", "side fringe", "swept bangs", "side bangs"],
  "bangs", "fem", "1A 1B 1C 2A 2B 2C 3A", ["oval", "heart", "square"], ["round", "oblong"],
  "A fringe cut diagonally to sweep across the forehead to one side.",
  "Follow the natural parting. Force the sweep the other way and it will not sit.",
  layer="diagonal 45° fringe, blended into the side", maint=5,
  finish=["round brush", "light serum"], tags=["bangs", "fringe", "face-framing"],
  origin=("Global salon", "A long-running salon standard."))

s("micro-bangs", "Micro bangs",
  ["micro bangs", "baby bangs", "short fringe", "chopped bangs"],
  "bangs", "any", "1A 1B 1C 2A 2B 3A", ["heart", "oblong", "diamond"], ["round", "square"],
  "A fringe cut well above the brow — short, graphic, deliberately extreme.",
  "Show the client where the line will land before you start. This is a commitment cut.",
  layer="0° micro fringe, 3–5 cm long", maint=3,
  finish=["texture paste"], tags=["bangs", "statement-cut", "fringe"],
  origin=("Global salon and fashion editorial", "A runway and editorial fringe that crossed into everyday styling."),
  L=dict(top=14, sides=12, back=12, nape=10, fringe=4, crown=13))

s("arched-bangs", "Arched bangs",
  ["arched bangs", "arch bangs", "curved fringe", "rounded fringe"],
  "bangs", "fem", "1A 1B 1C 2A 2B", ["round", "square", "oval"], ["oblong", "heart"],
  "A fringe cut in a shallow arch, shortest in the middle and grazing the temples.",
  "The arch has to follow the brow, not the hairline. Keep the section clean.",
  layer="arched 0° fringe, point-cut corners", maint=5,
  finish=["round brush"], tags=["bangs", "fringe", "face-shape"],
  origin=("Global salon", "A soft fringe variation common in East Asian and European salons."))

s("classic-shag", "Classic shag",
  ["shag", "shag cut", "70s shag", "layered shag"],
  "shag", "any", "1C 2A 2B 2C 3A 3B", ["oval", "heart", "diamond"], ["square", "oblong"],
  "Ragged layers all over with a short crown and a longer, thinned perimeter.",
  "Shag cutting is about where the layers release, not how much you thin. Cut it dry where you can.",
  layer="180° crown layers, razor the ends", maint=8,
  finish=["sea-salt spray", "texture cream"], tags=["shag", "layered", "razor"],
  origin=("1970s Europe and North America", "A 1970s cut revived repeatedly; the razor work is what defines it."))

s("modern-shag", "Modern shag",
  ["modern shag", "curly shag", "shag with bangs", "new shag"],
  "shag", "any", "2A 2B 2C 3A 3B 3C", ["oval", "heart", "round"], ["square", "oblong"],
  "A shag built for natural texture — soft layers, a curtain fringe, worn with its own wave.",
  "Cut to the wave, not against it. No thinning shears on curly hair, ever.",
  layer="90° layers following the curl pattern", maint=8,
  finish=["curl cream", "sea-salt spray"], tags=["shag", "curly", "layered"],
  origin=("Global curl salons", "A textured update of the 1970s shag shaped by curl specialists."))

s("mullet", "Mullet",
  ["mullet", "modern mullet", "short mullet", "business in front"],
  "shag", "any", "1B 1C 2A 2B 3A", ["oval", "heart", "diamond"], ["round", "square"],
  "Short and tidy through the top and sides, long at the back. It is a silhouette argument.",
  "Decide the tail length out loud before you cut. Everything else follows from it.",
  guards=dict(top=55, sides=12, back=20, nape=70, fringe=50, crown=52),
  layer="disconnected top, long back section", maint=7,
  finish=["texture paste", "sea-salt spray"], tags=["mullet", "disconnected", "statement-cut"],
  origin=("1970s North America and Europe", "A 1970s style that keeps returning; regional versions differ in tail length."),
  L=dict(top=5, sides=1.2, back=2, nape=7, fringe=4.5, crown=5))

s("jellyfish-cut", "Jellyfish cut",
  ["jellyfish cut", "jellyfish haircut", "jelly cut", "shullet"],
  "shag", "fem", "1A 1B 1C 2A 2B", ["oval", "heart", "oblong"], ["round", "square"],
  "A short round crown with a long, thin layer released underneath — two distinct lengths.",
  "The crown must read as a separate bowl. Keep the under-layer clean and even.",
  layer="hard-disconnected bowl crown with long under-layer", maint=8,
  finish=["smoothing serum", "texture spray"], tags=["jellyfish", "disconnected", "editorial"],
  origin=("South Korea and Japan", "A viral 2020s shape from East Asian street styling; recent, not traditional."))

s("full-beard-sculpt", "Full beard sculpt",
  ["full beard", "beard sculpt", "sculpted beard", "beard trim"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 3C 4A 4B 4C", ["square", "oblong", "oval"], ["heart", "diamond"],
  "A full beard shaped to the jaw with razored cheek and neck lines.",
  "Never take the neckline above the Adam's apple. Cheek line follows the jaw angle, not a ruler.",
  zone_note="Beard zones: fringe = chin length, sides = cheek line, nape = neckline, top = moustache.",
  beard=dict(length_mm=18, cheek_line_mm=0.8, neck_line_mm=0.5, guard_us="#3", guard_uk="Grade 3"),
  maint=3, finish=["beard oil", "beard balm"], tags=["beard", "sculpting", "line-work"],
  origin=("Global barbershop", "Beard sculpting has regional rules — the cheek line on a South Asian beard is often higher than a European one. Ask."),
  L=dict(top=0.5, sides=2.5, back=1, nape=0.5, fringe=1.8, crown=1))

s("goatee", "Goatee",
  ["goatee", "goatee beard", "chin beard", "circle beard"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 3C 4A 4B 4C", ["oval", "oblong", "square"], ["round", "heart"],
  "Chin and moustache hair shaped into a connected goatee, cheeks kept clean.",
  "The connection between moustache and chin is the whole shape. If it is patchy, keep them apart.",
  zone_note="Beard zones: fringe = chin length, sides = cheek line, nape = neckline, top = moustache.",
  beard=dict(length_mm=10, cheek_line_mm=0.5, neck_line_mm=0.5, guard_us="#2", guard_uk="Grade 2"),
  maint=3, finish=["beard oil"], tags=["beard", "goatee", "line-work"],
  origin=("Global barbershop", "A universal shape with many regional variations."),
  L=dict(top=0.5, sides=1.5, back=0.8, nape=0.5, fringe=1, crown=1))

s("van-dyke", "Van Dyke",
  ["van dyke", "vandyke", "van dyke beard", "moustache and goatee separate"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 3C 4A", ["oblong", "oval", "diamond"], ["round", "square"],
  "A pointed goatee with a separate moustache and clean cheeks — deliberately old-world.",
  "Leave a clear gap between moustache and chin point, or it turns into a circle beard.",
  zone_note="Beard zones: fringe = chin point, sides = cheek line, nape = neckline, top = moustache.",
  beard=dict(length_mm=14, cheek_line_mm=0.5, neck_line_mm=0.5, guard_us="#3", guard_uk="Grade 3"),
  maint=3, finish=["beard oil", "moustache wax"], tags=["beard", "van-dyke", "line-work"],
  origin=("17th-century Europe", "Named after the painter Anthony van Dyck, who wore it in his portraits."),
  L=dict(top=0.5, sides=1.2, back=0.8, nape=0.5, fringe=1.4, crown=1))

s("extended-goatee", "Extended goatee",
  ["extended goatee", "extended circle beard", "horseshoe goatee", "long goatee"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 3C 4A 4B", ["oblong", "square", "oval"], ["round", "diamond"],
  "A goatee extended along the jawline, with the cheeks kept clean above it.",
  "Keep the jaw extension even on both sides. Mark it before you clipper anything.",
  zone_note="Beard zones: fringe = chin length, sides = jaw extension, nape = neckline, top = moustache.",
  beard=dict(length_mm=15, cheek_line_mm=0.5, neck_line_mm=0.5, guard_us="#3", guard_uk="Grade 3"),
  maint=3, finish=["beard oil", "beard balm"], tags=["beard", "jawline", "line-work"],
  origin=("Global barbershop", "A widely worn variation of the goatee."),
  L=dict(top=0.5, sides=2, back=0.8, nape=0.5, fringe=1.5, crown=1))

s("balbo", "Balbo",
  ["balbo", "balbo beard", "anchor beard", "landing strip beard"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 3C", ["square", "oblong", "heart"], ["round", "oval"],
  "A floating chin beard connected to a moustache by a narrow bridge, cheeks bare.",
  "The bridge is 2 cm wide at most. Any wider and it reads as a goatee.",
  zone_note="Beard zones: fringe = chin patch, sides = bridge width, nape = neckline, top = moustache.",
  beard=dict(length_mm=9, cheek_line_mm=0.5, neck_line_mm=0.5, guard_us="#2", guard_uk="Grade 2"),
  maint=3, finish=["beard oil"], tags=["beard", "balbo", "line-work"],
  origin=("Mid-20th-century US", "Named after circus performer Bartolomeo 'Balbo' — a 1950s American shape."),
  L=dict(top=0.5, sides=1, back=0.8, nape=0.5, fringe=0.9, crown=1))

s("beard-fade", "Beard fade",
  ["beard fade", "faded beard", "taper beard", "beard taper fade"],
  "beard", "masc", "1B 1C 2A 2B 3A 3B 3C 4A 4B 4C", ["square", "oval", "oblong"], ["round", "heart"],
  "Sideburns faded into the beard so the jaw and the haircut read as one continuous shape.",
  "Fade the sideburn into the beard, not the beard into the sideburn. Move down, not up.",
  zone_note="Beard zones: sides = sideburn fade, fringe = chin length, nape = neckline.",
  beard=dict(length_mm=12, cheek_line_mm=0.8, neck_line_mm=0.5, guard_us="#1.5", guard_uk="Grade 1.5"),
  maint=3, finish=["beard oil", "matte clay"], tags=["beard", "fade", "blend-work"],
  origin=("US and Latin American barbershop", "A modern barbershop blend technique built on the fade."),
  L=dict(top=0.5, sides=2, back=0.8, nape=0.5, fringe=1.2, crown=1))

s("chevron-moustache", "Chevron moustache",
  ["chevron moustache", "chevron mustache", "thick moustache", "moustache trim"],
  "beard", "masc", "1A 1B 1C 2A 2B 3A 3B 3C 4A", ["oval", "oblong", "square"], ["heart", "diamond"],
  "A thick moustache covering the top lip and angled down at the corners, everything else clean.",
  "Trim the lip line first, then the outline. Never trim a dry moustache with the clippers pointing up.",
  zone_note="Moustache only: top = moustache length, everything else clean-shaven.",
  beard=dict(length_mm=9, cheek_line_mm=0.5, neck_line_mm=0.5, guard_us="#3", guard_uk="Grade 3"),
  maint=3, finish=["moustache wax"], tags=["moustache", "beard", "line-work"],
  origin=("Global", "A long-standing moustache shape with no single origin."),
  L=dict(top=0.5, sides=0.5, back=0.5, nape=0.5, fringe=0.9, crown=0.8))

s("afro-shape-up", "Afro with shape-up",
  ["afro shape up", "shape up", "afro line up", "edge up afro"],
  "line-up", "any", "3C 4A 4B 4C", ["oval", "square", "round"], ["oblong", "triangle"],
  "A natural afro with the hairline, temples and nape razored sharp — no length taken from the top.",
  "Edge work only. Never straighten a hairline that recedes naturally — follow the actual growth.",
  guards=dict(top=70, sides=25, back=30, nape=15, fringe=55, crown=65),
  lineup="razor-tight hairline, temples and nape; top untouched", maint=3,
  finish=["edge control", "shea butter"], tags=["line-up", "afro", "edge-work"],
  origin=("US Black barbershop", "Shape-ups are a defining craft of US Black barbershops, now global."),
  L=dict(top=6, sides=2, back=2.5, nape=1.2, fringe=5, crown=6))

s("afro-pick-taper", "Rounded afro taper",
  ["rounded afro", "afro taper fade", "round afro taper", "full afro taper"],
  "afro", "masc", "3C 4A 4B 4C", ["oval", "square", "oblong"], ["round", "triangle"],
  "A full, rounded afro kept even all round with a low taper at the hairline.",
  "Shape it with a pick before cutting, then check the round from every angle.",
  guards=dict(top=90, sides=15, back=20, nape=8, fringe=70, crown=85),
  fade="low", land="hairline only, 10 mm above the temple",
  tech="pick to shape, then clipper a low taper", maint=5,
  finish=["shea butter", "pick"], tags=["afro", "taper", "natural-hair"],
  origin=("Pan-African / diaspora", "The rounded afro is a core natural-hair silhouette."),
  L=dict(top=7, sides=1.5, back=2, nape=0.8, fringe=6, crown=7))

s("coily-round-cut", "Coily round cut",
  ["round cut", "natural round cut", "coily layered cut", "curl round shape"],
  "afro", "fem", "3C 4A 4B 4C", ["oval", "square", "heart"], ["oblong", "triangle"],
  "A layered, rounded shape cut into coily hair so it keeps volume at the sides and top.",
  "Cut dry, section by section, and keep the perimeter soft — a hard line fights the coil pattern.",
  guards=dict(top=85, sides=30, back=40, nape=18, fringe=70, crown=80),
  layer="rounded internal layering at 90°", tech="dry curl-by-curl cutting, no thinning", maint=6,
  finish=["curl cream", "light oil"], tags=["afro", "curly", "dry-cut"],
  origin=("Global curl salons", "Rooted in natural-hair practice, codified by curl-specialist methods."),
  L=dict(top=7, sides=2.5, back=3.5, nape=1.5, fringe=6, crown=7))

s("wash-and-go", "Wash and go",
  ["wash and go", "wash n go", "defined curls", "product and go"],
  "coils", "any", "3A 3B 3C 4A", ["oval", "heart", "square"], ["oblong", "triangle"],
  "A cut that leaves the curl pattern alone and relies on product and handling for definition.",
  "The cut is minimal — the technique is the service. Teach the washing and drying routine.",
  guards=dict(top=50, sides=20, back=25, nape=12, fringe=40, crown=48),
  tech="rake-and-shake with gel cast, diffuse or air dry", maint=5,
  finish=["gel", "leave-in conditioner"], tags=["wash-and-go", "curl-definition", "natural-hair"],
  origin=("Global natural-hair practice", "A core natural-hair routine rather than a single cultural style."),
  L=dict(top=4.5, sides=1.5, back=1.8, nape=1, fringe=3.5, crown=4.5))

s("curl-round-cut", "Curl round cut",
  ["curl cut", "deva cut style", "curl by curl cut", "rounded curl cut"],
  "layers", "any", "2C 3A 3B 3C", ["oval", "heart", "oblong"], ["square", "triangle"],
  "A layered curl cut done dry, curl by curl, to build a rounded silhouette with an even hem.",
  "Dry cut only. Check the hem in the mirror from the back, where curl patterns hide length.",
  layer="curl-by-curl internal layering, rounded hem", maint=8,
  finish=["curl cream", "gel cast"], tags=["curly", "dry-cut", "layers"],
  origin=("Global curl-specialist salons", "Curl-by-curl cutting was codified by specialist salons from the 2000s."),
  L=dict(top=12, sides=10, back=11, nape=9, fringe=10, crown=11))

s("silk-press-trim", "Silk press trim",
  ["silk press", "silk press trim", "press and trim", "blowout trim"],
  "layers", "fem", "1A 1B 1C 2A 2B 3A 3B 3C 4A 4B 4C", ["oval", "oblong", "heart"], ["round", "square"],
  "Hair pressed straight and trimmed even — the cut is judged on the finished press, not the wet length.",
  "Trim after the press, not before. Coily hair shortens 40–70% wet and the client will notice.",
  layer="light 90° layering, blunt ends", maint=8,
  finish=["heat protectant", "shine serum"], tags=["silk-press", "trim", "heat-styling"],
  origin=("African-American salon practice", "The press-and-curl tradition is central to Black US salon culture; the 'silk press' is its modern name."),
  L=dict(top=14, sides=12, back=13, nape=10, fringe=12, crown=13))

s("edge-up-beard", "Edge-up with beard",
  ["edge up with beard", "line up and beard", "hairline and beard line", "full edge work"],
  "line-up", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B", ["square", "oval", "round"], ["heart", "oblong"],
  "Hairline and beard edges razored in the same session so the face reads as one design.",
  "Match the hairline angle to the beard line. Two different angles look like two different barbers.",
  beard=dict(length_mm=8, cheek_line_mm=0.5, neck_line_mm=0.5, guard_us="#2", guard_uk="Grade 2"),
  lineup="razor edge-up plus cheek and neckline", maint=2,
  finish=["edge control", "beard oil"], tags=["line-up", "beard", "edge-work"],
  origin=("US Black and Latino barbershop", "Coordinated edge work is a barbershop signature service."))


# ================================================================
# BLOCK 4 — filling gaps: men's texture, long shapes, protective updos
# ================================================================
s("curly-fringe", "Curly fringe cut",
  ["curly fringe", "men's curly fringe", "curly crop", "curl fringe cut"],
  "short", "masc", "2C 3A 3B 3C", ["oval", "round", "square"], ["oblong", "triangle"],
  "Curls left to fall forward over the forehead with short, clean sides.",
  "Cut dry so the fringe lands where the curls actually sit. Expect 25% shrinkage.",
  guards=dict(top=55, sides=6, back=6, nape=3, fringe=50, crown=50),
  fade="low", land="temple and nape, 10 mm above the ear", tech="dry curl shaping, no thinning", maint=5,
  finish=["curl cream", "matte clay"], tags=["curly", "fringe", "crop"],
  origin=("Global barbershop", "A modern barbershop cut for naturally curly hair."),
  L=dict(top=4.5, sides=0.6, back=0.6, nape=0.4, fringe=4.5, crown=4.5))

s("messy-fringe", "Messy fringe",
  ["messy fringe", "messy bangs men", "textured fringe cut", "choppy fringe"],
  "short", "masc", "1B 1C 2A 2B", ["oval", "round", "heart"], ["oblong", "square"],
  "A chopped, uneven fringe worn forward with soft sides — effort that reads as no effort.",
  "Cut the fringe dry, point by point, and leave the crown heavier than the front.",
  guards=dict(top=45, sides=9, back=10, nape=5, fringe=42, crown=40),
  tech="point-cut and slice the fringe dry", maint=5,
  finish=["sea-salt spray", "matte paste"], tags=["fringe", "texture", "crop"],
  origin=("Global barbershop", "A modern texture-led fringe with no single origin."),
  L=dict(top=4, sides=0.9, back=1, nape=0.5, fringe=4, crown=3.8))

s("angular-fringe", "Angular fringe",
  ["angular fringe", "angled fringe", "diagonal fringe men", "asymmetric fringe"],
  "short", "masc", "1A 1B 1C 2A", ["oval", "oblong", "heart"], ["round", "square"],
  "A fringe cut on a diagonal so it sweeps to one side with a sharp corner.",
  "The angle has to follow the parting and the brow. Cut it blunt, not blended.",
  guards=dict(top=50, sides=8, back=9, nape=4, fringe=48, crown=45),
  parting="soft side part with a diagonal fringe", maint=5,
  finish=["texture paste", "pomade"], tags=["fringe", "angular", "crop"],
  origin=("Global barbershop", "A modern geometric fringe."),
  L=dict(top=4.5, sides=0.8, back=0.9, nape=0.5, fringe=4.5, crown=4.2))

s("comb-over", "Comb over",
  ["comb over", "combover", "long comb over", "side sweep"],
  "classic", "masc", "1A 1B 1C 2A 2B", ["oval", "oblong", "square"], ["round", "heart"],
  "Long hair swept across from a deep part, with tapered sides — classic, not a cover-up joke.",
  "If the front is thinning, keep the sweep loose and low. Never glue a comb-over flat.",
  guards=dict(top=55, sides=9, back=11, nape=6, fringe=50, crown=48),
  fade="taper", parting="deep side part, 20 mm off centre", maint=6,
  finish=["light pomade", "blow-dry lotion"], tags=["comb-over", "side-part", "classic"],
  origin=("Europe and North America", "A 20th-century standard with a much-mocked — and unfairly maligned — reputation."),
  L=dict(top=5, sides=1, back=1.1, nape=0.6, fringe=4.8, crown=4.5))

s("faux-hawk", "Faux hawk",
  ["faux hawk", "fohawk", "fauxhawk", "fake mohawk"],
  "short", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "round", "oblong"], ["square", "heart"],
  "A centre-lifted shape created with product and a fade, without shaving the sides right down.",
  "Cut it as a short textured cut; the hawk comes from the styling, so the cut must work flat too.",
  guards=dict(top=40, sides=6, back=6, nape=2.5, fringe=35, crown=38),
  fade="mid", layer="centre weight built by graduation", maint=4,
  finish=["strong paste", "hairspray"], tags=["faux-hawk", "fade", "styling-led"],
  origin=("Global barbershop", "A 2000s barbershop staple that never fully left."),
  L=dict(top=3.5, sides=0.5, back=0.5, nape=0.4, fringe=3, crown=3.4))

s("executive-contour", "Executive contour",
  ["executive contour", "executive cut", "businessman cut", "short executive"],
  "classic", "masc", "1A 1B 1C 2A 2B 3A", ["oval", "square", "oblong"], ["round", "heart"],
  "Short, clean sides with just enough top to comb into place — the default boardroom cut.",
  "Leave 3 cm on top and blend the sides into it. Anything longer becomes a side part.",
  guards=dict(top=32, sides=6, back=7, nape=3, fringe=30, crown=30),
  fade="taper", maint=4, finish=["light pomade", "matte cream"], tags=["classic", "workplace", "taper"],
  origin=("North American and European business culture", "A mid-century corporate standard."),
  L=dict(top=3, sides=0.6, back=0.7, nape=0.4, fringe=2.8, crown=2.8))

s("shaved-head", "Shaved head",
  ["shaved head", "bald head", "zero buzz", "clean shave head", "chrome dome"],
  "short", "any", "1A 1B 1C 2A 2B 3A 3B 3C 4A 4B 4C", ["oval", "square", "oblong"], ["heart", "triangle"],
  "Clippered or razored to nothing, with the hairline cleaned to the natural edge.",
  "Never draw a hairline that the hair does not grow into. Shave with the grain first.",
  guards=dict(top=0.5, sides=0.5, back=0.5, nape=0.5, fringe=0.5, crown=0.5),
  lineup="natural hairline, no line-up unless asked", maint=3,
  finish=["scalp moisturiser", "SPF"], tags=["bald", "shaved", "low-maintenance"],
  origin=("Global", "Worn across every culture for millennia; no single origin."),
  L=dict(top=0.2, sides=0.2, back=0.2, nape=0.2, fringe=0.2, crown=0.2))

s("skin-fade-crop", "Skin fade crop",
  ["skin fade crop", "crop fade", "fade crop", "bald fade crop"],
  "short", "masc", "1A 1B 1C 2A 2B 3A 3B 4A", ["oval", "square", "round"], ["oblong", "heart"],
  "A blunt textured crop on top with a skin fade underneath — the most requested short cut on earth.",
  "The crop line and the fade line must be decided together, or the top looks stranded.",
  guards=dict(top=28, sides=0.8, back=0.8, nape=0.5, fringe=26, crown=26),
  fade="skin", land="hairline, blended to the crop line",
  layer="blunt crop top, no graduation", maint=4,
  finish=["matte paste", "texture powder"], tags=["crop", "skin-fade", "fade"],
  origin=("UK and European barbershop", "A British barbershop standard that became global."),
  L=dict(top=2.6, sides=0.3, back=0.3, nape=0.3, fringe=2.6, crown=2.5))

s("surfer-layers", "Surfer layers",
  ["surfer hair", "long surfer cut", "beachy long layers", "men's long layers"],
  "layers", "masc", "1B 1C 2A 2B 2C", ["oval", "oblong", "heart"], ["round", "square"],
  "Long, salt-worn layers pushed back off the face with soft, uneven ends.",
  "Cut dry where possible and leave the ends ragged. Precision is the wrong instinct here.",
  layer="long 90° layers, point-cut ends", maint=10,
  finish=["sea-salt spray", "texture cream"], tags=["layers", "long-hair", "texture"],
  origin=("Coastal North America and Australia", "A beach-culture cut, not a salon-defined one."))

s("long-tie-back", "Long tie-back cut",
  ["man bun cut", "long hair tie back", "tie back cut", "long layered men's cut"],
  "layers", "any", "1A 1B 1C 2A 2B 2C 3A", ["oval", "oblong", "square"], ["round", "heart"],
  "Long enough to tie, with layers that keep the front from falling in the eyes.",
  "The front sections need to reach the tie point. Cut the face frame shorter only after checking.",
  layer="interior layer to reduce weight, long face frame", maint=12,
  finish=["leave-in conditioner", "light oil"], tags=["layers", "long-hair", "tie-back"],
  origin=("Global", "A practical long-hair cut in every culture that grows long hair."))

s("shoulder-shag", "Shoulder shag",
  ["shoulder shag", "medium shag", "long shag", "70s shoulder shag"],
  "shag", "any", "1C 2A 2B 2C 3A", ["oval", "heart", "oblong"], ["square", "round"],
  "A shag with the perimeter at the shoulder — layered, textured, easy to grow out.",
  "Keep the longest layer at the shoulder so the cut grows out gracefully for months.",
  layer="90° layers from the chin down, razor ends", maint=9,
  finish=["texture spray", "sea-salt spray"], tags=["shag", "medium-length", "layered"],
  origin=("1970s Europe and North America", "The original shag silhouette, still the easiest to wear."))

s("blunt-lob", "Blunt lob",
  ["blunt lob", "straight long bob", "one length lob", "blunt collarbone bob"],
  "bob", "fem", "1A 1B 1C 2A 2B", ["oval", "oblong", "heart"], ["round", "square"],
  "Collarbone length with a level baseline — no layers, no taper, no mercy on uneven sections.",
  "Cut it dry and check the baseline in the mirror. Blunt lines hide nothing.",
  layer="zero elevation, blunt perimeter", maint=8,
  finish=["smoothing serum", "flat iron"], tags=["lob", "blunt-cut", "precision-baseline"],
  origin=("Global salon", "A modern salon staple built on the classic bob."),
  L=dict(top=16, sides=14, back=15, nape=13, fringe=14, crown=15))

s("pixie-fade", "Pixie with fade",
  ["pixie fade", "faded pixie", "undercut pixie", "short pixie fade"],
  "pixie", "fem", "1B 1C 2A 2B 3A 3B 4A", ["oval", "heart", "diamond"], ["round", "square"],
  "A pixie cut with a clippered fade at the temples and nape for a harder, more modern edge.",
  "The top and the fade are separate decisions. Keep the top soft so the contrast lands.",
  guards=dict(top=45, sides=3, back=4, nape=1.5, fringe=40, crown=42),
  fade="temple", land="temple corner sweeping to the nape", maint=5,
  finish=["texture paste", "matte cream"], tags=["pixie", "fade", "undercut"],
  origin=("Global salon and barbershop crossover", "A 2010s crossover between barbering and women's short cuts."),
  L=dict(top=4, sides=0.5, back=0.5, nape=0.4, fringe=3.8, crown=4))

s("temple-fade", "Temple fade",
  ["temple fade", "temple taper", "temple fade afro", "side temple fade"],
  "fade", "masc", "1A 1B 1C 2A 2B 3A 3B 4A 4B 4C", ["oval", "square", "round"], ["heart", "triangle"],
  "Bald at the temple points with the rest left soft — subtle recession control, not a full fade.",
  "Fade only the corners. A temple fade should look like the hairline made a decision.",
  guards=dict(top=45, sides=6, back=6, nape=3, fringe=38, crown=42),
  fade="temple", land="temple corners only, blended 15 mm back", maint=4,
  finish=["matte cream", "light pomade"], tags=["fade", "temple-fade", "subtle"],
  origin=("US Black barbershop", "A long-standing barbershop technique for shaping a hairline."),
  L=dict(top=4, sides=0.6, back=0.6, nape=0.4, fringe=3.5, crown=3.8))

s("cornrow-updo", "Cornrow updo",
  ["cornrow updo", "braided updo", "braids updo", "cornrow bun style"],
  "braids", "fem", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "diamond"],
  "Cornrows feeding into a gathered bun or roll — protective, formal, and built to last weeks.",
  "Plan the bun position before braiding. Re-routing at the end means starting over.",
  guards=dict(top=110, sides=25, back=55, nape=20, fringe=70, crown=100),
  L=dict(top=9, sides=2, back=4.5, nape=1.5, fringe=5, crown=9),
  tech="cornrows into a gathered bun, or cornrowed bun with no extensions", maint=7,
  finish=["braid sheen spray", "scalp oil"], tags=["braids", "updo", "protective-style"],
  origin=("Africa and the diaspora", "Braided updos are ceremonial and everyday wear across the continent and diaspora."))

s("loc-updo", "Loc updo",
  ["loc updo", "loc pin up", "locs updo", "twisted loc updo"],
  "locs", "fem", "3C 4A 4B 4C", ["oval", "heart", "oblong"], ["square", "triangle"],
  "Locs gathered into a bun or twisted updo with the hairline tapered clean.",
  "Never band locs tight at the root — it pulls the scalp. Use a loose scarf or a wide band.",
  guards=dict(top=100, sides=20, back=40, nape=15, fringe=60, crown=95),
  L=dict(top=9, sides=2, back=4, nape=1.2, fringe=5, crown=9),
  tech="gathered and pinned locs, tapered hairline", maint=7,
  finish=["loc sheen spray", "scalp oil"], tags=["locs", "updo", "protective-style"],
  origin=("Pan-African / diaspora", "Loc updos are worn formally and casually across the diaspora."))

s("braided-mohawk", "Braided mohawk",
  ["braided mohawk", "braid mohawk", "mohawk braids", "cornrow mohawk"],
  "braids", "any", "3C 4A 4B 4C", ["oval", "oblong", "square"], ["round", "heart"],
  "Braids routed up the centre with the sides faded or cornrowed flat — structure and attitude.",
  "Decide the centre width in cm first, then build outward. Both sides must mirror.",
  guards=dict(top=100, sides=4.5, back=6, nape=3, fringe=70, crown=95),
  fade="temple", land="temple, leaving the braid channel untouched",
  L=dict(top=8, sides=0.6, back=0.6, nape=0.5, fringe=5, crown=8),
  tech="centre-section braids or cornrows with clipper-faded sides", maint=6,
  finish=["braid sheen spray", "edge control"], tags=["braids", "mohawk", "fade"],
  origin=("Africa and the diaspora", "A modern hybrid of cornrow routing and mohawk shaping."))

s("twist-out-puff", "Twist-out puff",
  ["twist out puff", "twist out updo", "puff with twist out", "defined puff"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "A twist-out released into a high puff, with the hairline left smooth and soft.",
  "Smooth the hairline with a brush and water, never with glue. Release twists only when bone dry.",
  guards=dict(top=80, sides=20, back=30, nape=12, fringe=60, crown=75),
  L=dict(top=7, sides=1.5, back=2.5, nape=1, fringe=5, crown=7),
  tech="twist-out, gathered into a puff with a loose band", maint=5,
  finish=["curl cream", "edge control"], tags=["twist-out", "puff", "protective-style"],
  origin=("Pan-African / diaspora", "A contemporary combination of two core natural-hair techniques."))

s("bantu-knot-out", "Bantu knot-out",
  ["bantu knot out", "knot out", "bantu knot released", "knot out curls"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "heart", "diamond"], ["square", "oblong"],
  "Bantu knots set, dried and released into spiralled, springy sections.",
  "Knots must be bone dry before release, or the definition drops within an hour.",
  guards=dict(top=70, sides=20, back=25, nape=12, fringe=55, crown=65),
  L=dict(top=6, sides=1.5, back=2, nape=1, fringe=4, crown=6),
  tech="knot set on damp hair, dried, then released and separated", maint=6,
  finish=["setting foam", "hair oil"], tags=["bantu-knots", "natural-hair", "set"],
  origin=("Southern and East Africa", "Bantu knots are a longstanding practice across Bantu-speaking communities; the knot-out is its release."))

s("braid-out", "Braid-out",
  ["braid out", "braid out curls", "braided set", "braid set release"],
  "coils", "any", "3A 3B 3C 4A 4B", ["oval", "heart", "round"], ["square", "oblong"],
  "Hair braided, set and released into soft, elongated waves — a gentler set than a twist-out.",
  "Bigger braids, bigger waves. Keep the sections even or the set comes out patchy.",
  guards=dict(top=75, sides=20, back=30, nape=12, fringe=60, crown=70),
  L=dict(top=6.5, sides=1.5, back=2.5, nape=1, fringe=5, crown=6.5),
  tech="braid damp hair with setting foam, dry, then unravel", maint=6,
  finish=["setting foam", "light oil"], tags=["braid-out", "natural-hair", "set"],
  origin=("Pan-African / diaspora", "A core setting technique in natural-hair practice."))


# ================================================================
# BLOCK 5 — balance pass: more coily shapes, tapers and wave cuts
# ================================================================
s("afro-hard-part", "Afro with hard part",
  ["afro hard part", "hard part afro", "parted afro", "afro with razor part"],
  "afro", "any", "3C 4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "A full afro with a razored parting line cut clean through it — the part does the styling.",
  "Cut the part on the natural parting. A part cut against growth will not stay open.",
  guards=dict(top=80, sides=20, back=30, nape=12, fringe=65, crown=75),
  L=dict(top=6.5, sides=2, back=2.5, nape=1, fringe=5.5, crown=6.5),
  parting="razor part, 3 mm, from the hairline to the crown", maint=5,
  tech="pick and shape, then razor the part line", finish=["shea butter", "pick"],
  tags=["afro", "hard-part", "razor-detail"],
  origin=("Pan-African / diaspora", "A modern natural-hair detail that borrows barbershop part work."))

s("barrel-twists", "Barrel twists",
  ["barrel twists", "barrel twist locs", "chunky twists", "thick twists"],
  "locs", "any", "4A 4B 4C", ["oval", "square", "oblong"], ["round", "triangle"],
  "Thick, rope-like twists worn as a finished style or as the first step towards locs.",
  "Keep the twist direction consistent and palm-roll the roots. No wax.",
  guards=dict(top=85, sides=20, back=35, nape=12, fringe=60, crown=80),
  L=dict(top=7, sides=1.5, back=3, nape=1, fringe=4.5, crown=7),
  tech="thick two-strand twist, palm-rolled at the root", maint=6,
  finish=["twisting cream", "scalp oil"], tags=["twists", "locs", "protective-style"],
  origin=("Pan-African / diaspora", "Barrel twisting is a standard route into locs across the diaspora."))

s("flat-twist-updo", "Flat twist updo",
  ["flat twist updo", "flat twist bun", "twisted updo", "flat twist pompadour"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "heart", "oblong"], ["square", "diamond"],
  "Flat twists routed back into a rolled or pinned updo — protective, formal, weeks of wear.",
  "Plan the roll position first. Flat twists cannot be re-routed once they are set.",
  guards=dict(top=95, sides=25, back=45, nape=15, fringe=70, crown=90),
  L=dict(top=8, sides=2, back=4, nape=1.2, fringe=5, crown=8),
  tech="flat twists into a pinned roll, cream set", maint=7,
  finish=["twisting cream", "scalp oil"], tags=["twists", "updo", "protective-style"],
  origin=("Africa and the diaspora", "Flat-twist updos are worn for ceremonies and everyday protective styling."))

s("sponge-curl-fade", "Sponge curl fade",
  ["sponge curl fade", "sponge fade", "curl sponge fade", "sponge top skin fade"],
  "coils", "masc", "4A 4B 4C", ["oval", "round", "square"], ["oblong", "heart"],
  "A skin fade underneath a sponge-defined curl top — the shortest, sharpest coily cut.",
  "Fade first, sponge last. Product on the fade makes it look greasy, so keep the two jobs apart.",
  guards=dict(top=35, sides=1.5, back=2, nape=0.8, fringe=30, crown=32),
  fade="skin", land="hairline, blended up to the sponge line", tech="sponge on damp top only", maint=3,
  finish=["curl cream", "sponge"], tags=["sponge-technique", "skin-fade", "coily-specialist"],
  origin=("Pan-African / diaspora barbershop", "A modern barbershop fusion of skin fades and sponge styling."),
  L=dict(top=3, sides=0.3, back=0.3, nape=0.3, fringe=2.5, crown=3))

s("twist-out-taper", "Twist-out with taper",
  ["twist out taper", "tapered twist out", "twist out with fade", "defined curls taper"],
  "coils", "any", "3C 4A 4B", ["oval", "heart", "square"], ["oblong", "triangle"],
  "A defined twist-out shape with a taper at the temple and nape to keep the edges clean.",
  "Set the twists, dry fully, then taper the skin line — not the other way round.",
  guards=dict(top=65, sides=6, back=8, nape=3, fringe=55, crown=62),
  fade="taper", land="temple corner, finishing below the twist line", maint=4,
  tech="twist set released, then freehand taper", maint_note="Refresh the taper at week three.",
  finish=["setting foam", "curl cream"], tags=["twist-out", "taper", "coily-specialist"],
  origin=("Pan-African / diaspora", "A modern blend of natural-hair setting and barbershop tapering."),
  L=dict(top=5.5, sides=0.6, back=0.8, nape=0.4, fringe=4.5, crown=5.5))

s("coily-high-puff", "Coily high puff with taper",
  ["high puff taper", "coily puff updo", "tapered puff", "puff with fade"],
  "coils", "fem", "3C 4A 4B 4C", ["oval", "round", "heart"], ["oblong", "diamond"],
  "Volume gathered high on the crown with the sides tapered short underneath.",
  "The taper is the trick — it makes the puff read bigger. Keep it low and even.",
  guards=dict(top=90, sides=8, back=15, nape=4, fringe=75, crown=88),
  fade="taper", land="temple and nape, low and even", maint=5,
  tech="band and fluff the puff, taper the base", finish=["edge control", "hair oil"],
  tags=["puff", "taper", "natural-hair"],
  origin=("Pan-African / diaspora", "A contemporary take on the classic puff."),
  L=dict(top=8, sides=0.8, back=1.5, nape=0.5, fringe=7, crown=8))

s("cornrow-bun", "Cornrow bun",
  ["cornrow bun", "braided bun", "cornrows into bun", "braid bun with taper"],
  "braids", "fem", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "Cornrows feeding into a single bun at the crown, with the nape tapered clean.",
  "Feed the rows into the bun evenly, or it sits off-centre all week.",
  guards=dict(top=100, sides=15, back=45, nape=6, fringe=65, crown=95),
  L=dict(top=8, sides=1.5, back=4, nape=0.6, fringe=5, crown=8),
  tech="cornrows routed into a bun, tapered nape", maint=7,
  finish=["braid sheen spray", "edge control"], tags=["braids", "updo", "taper"],
  origin=("Africa and the diaspora", "Braided buns are a practical, widespread protective style."))

s("braid-out-bob", "Braid-out bob",
  ["braid out bob", "braided set bob", "bob with braid out", "set bob natural hair"],
  "coils", "fem", "3A 3B 3C 4A", ["oval", "heart", "round"], ["oblong", "square"],
  "A bob-shaped cut worn as a braid-out, giving soft stretched waves with a defined baseline.",
  "Cut the shape after the set, or the baseline shrinks out of the bob line.",
  guards=dict(top=105, sides=35, back=50, nape=20, fringe=90, crown=100),
  L=dict(top=9, sides=3, back=4.5, nape=1.8, fringe=7.5, crown=9),
  tech="braid set, dry, release and cut the baseline", maint=7,
  finish=["setting foam", "light oil"], tags=["bob", "braid-out", "natural-hair"],
  origin=("Pan-African / diaspora", "A modern convergence of set styling and bob shaping."))

s("scissor-taper", "Scissor taper",
  ["scissor taper", "scissor over comb taper", "soft taper", "natural taper"],
  "taper", "any", "1A 1B 1C 2A 2B 2C 3A 3B", ["oval", "oblong", "square"], ["round", "heart"],
  "A taper cut entirely with scissors over comb — no clipper marks, no hard edges.",
  "This is a hand-skill cut. Work slowly around the ears and check both sides against each other.",
  guards=dict(top=45, sides=10, back=12, nape=5, fringe=40, crown=42),
  blend="scissor-over-comb", fade="taper", land="temple and nape, scissor-blended",
  maint=5, finish=["matte cream", "light pomade"], tags=["taper", "scissor-work", "soft-edge"],
  origin=("European barbering", "Scissor-over-comb tapering predates the clipper and remains a mark of skill."),
  L=dict(top=4, sides=1, back=1.2, nape=0.5, fringe=3.5, crown=4))

s("neckline-taper", "Neckline taper",
  ["neckline taper", "nape taper", "neck taper", "clean neckline"],
  "taper", "masc", "1A 1B 1C 2A 2B 2C 3A 3B 4A", ["oval", "square", "oblong"], ["round", "heart"],
  "No length taken up top — just the neckline and sideburns cleaned into a soft taper.",
  "Keep the taper below the occipital bone. Anything higher needs consent, not initiative.",
  guards=dict(top=30, sides=12, back=12, nape=2, fringe=28, crown=28),
  fade="taper", land="nape and sideburn only", maint=3,
  finish=["matte cream"], tags=["taper", "neckline", "quick-service"],
  origin=("Global barbershop", "Neckline maintenance is a universal barbershop service."),
  L=dict(top=3, sides=1.2, back=1.2, nape=0.5, fringe=2.8, crown=2.8))

s("high-fade-waves", "High fade with waves",
  ["high fade waves", "wave fade", "waves with high fade", "360 waves fade"],
  "waves", "masc", "4A 4B 4C", ["oval", "round", "oblong"], ["triangle", "heart"],
  "A wave field on top with a high fade through the sides — waves and blade work in one cut.",
  "Never cut a fade line through the wave field. Keep every pass parallel to the existing pattern.",
  guards=dict(top=15, sides=1.5, back=1.5, nape=0.8, fringe=10, crown=13),
  fade="high", land="parietal ridge, well clear of the wave field", maint=3,
  tech="brush-trained wave field, clipper fade on the sides", finish=["wave pomade", "brush"],
  tags=["waves", "high-fade", "brush-work"],
  origin=("African-American barbershop tradition", "A modern pairing of wave culture and fade craft."),
  L=dict(top=1, sides=0.3, back=0.3, nape=0.3, fringe=0.8, crown=1))



# ---- coily balance pass
s("afro-with-beard", "Afro with sculpted beard",
  ["afro and beard", "afro with beard", "natural hair and beard", "afro beard combo"],
  "afro", "masc", "3C 4A 4B 4C", ["oval", "square", "oblong"], ["round", "heart"],
  "A rounded natural shape paired with a sculpted beard so the jaw and crown read as one line.",
  "Match the beard density to the crown width. A wide afro needs a fuller beard to balance it.",
  guards=dict(top=80, sides=18, back=25, nape=10, fringe=65, crown=75),
  beard=dict(length_mm=14, cheek_line_mm=0.8, neck_line_mm=0.5, guard_us="#3", guard_uk="Grade 3"),
  L=dict(top=6.5, sides=1.8, back=2.5, nape=1, fringe=5.5, crown=6.5),
  tech="pick to shape, beard sculpted with clipper and comb", maint=4,
  finish=["shea butter", "beard oil"], tags=["afro", "beard", "natural-hair"],
  origin=("Pan-African / diaspora barbershop", "Afro-and-beard pairing is everyday barbershop work across the diaspora."))

s("long-twist-out", "Long twist-out",
  ["long twist out", "long twists released", "stretched twist out", "long defined curls"],
  "coils", "any", "3C 4A 4B", ["oval", "heart", "oblong"], ["square", "triangle"],
  "Twists set on longer hair and released for maximum stretched length and definition.",
  "Bigger sections give bigger, softer waves. Dry completely before release.",
  guards=dict(top=120, sides=30, back=55, nape=20, fringe=90, crown=115),
  L=dict(top=10, sides=2.5, back=4.5, nape=1.5, fringe=7, crown=10),
  tech="large two-strand twists, dried, released and separated", maint=7,
  finish=["setting foam", "oil on ends"], tags=["twist-out", "long-hair", "natural-hair"],
  origin=("Pan-African / diaspora", "A standard protective-to-styled transition for longer coily hair."))

s("braided-high-puff", "Braided high puff",
  ["braided puff", "braids into puff", "high puff braids", "crown braid puff"],
  "braids", "fem", "3C 4A 4B 4C", ["oval", "round", "heart"], ["oblong", "diamond"],
  "Cornrows feeding a high natural puff — the braids do the shaping, the puff adds the volume.",
  "Keep tension off the temples. Build the puff from natural hair, not from extension weight alone.",
  guards=dict(top=110, sides=20, back=40, nape=10, fringe=70, crown=105),
  L=dict(top=9, sides=1.5, back=4, nape=1, fringe=5, crown=9),
  tech="cornrows into a high banded puff", maint=7,
  finish=["braid sheen spray", "edge control"], tags=["braids", "puff", "protective-style"],
  origin=("Africa and the diaspora", "Puff-and-braid combinations are a widespread protective standard."))

s("loc-barrel-bun", "Loc barrel bun",
  ["loc bun", "barrel loc bun", "loc top knot", "locs in a bun"],
  "locs", "any", "3C 4A 4B 4C", ["oval", "heart", "square"], ["oblong", "triangle"],
  "Locs gathered into a high barrel-shaped bun with the hairline kept clean.",
  "Gather loose. A tight loc bun pulls the scalp and leaves bumps for a week.",
  guards=dict(top=100, sides=18, back=40, nape=12, fringe=65, crown=95),
  L=dict(top=9, sides=1.5, back=4, nape=1, fringe=5, crown=9),
  tech="locs gathered and wrapped into a barrel bun", maint=7,
  finish=["loc sheen spray", "scalp oil"], tags=["locs", "updo", "protective-style"],
  origin=("Pan-African / diaspora", "A practical formal option for loc wearers."))

s("flat-top-fade", "Flat-top fade",
  ["flat top fade", "flattop fade", "flat top with fade", "box top fade"],
  "afro", "masc", "4A 4B 4C", ["oval", "oblong", "triangle"], ["round", "heart"],
  "A hard level top plane with a skin fade underneath — 1980s geometry, current blade work.",
  "Build the plane first, fade second. Check the top from above before you finish the sides.",
  guards=dict(top=70, sides=1.5, back=1.5, nape=0.8, fringe=60, crown=66),
  fade="high", land="parietal ridge, 55 mm above the ear",
  layer="dead-flat top plane, hard sides", maint=3,
  tech="flat-plane cut with clippers and comb, skin fade on the sides", 
  finish=["pomade", "flat-top comb"], tags=["flat-top", "high-fade", "geometry"],
  origin=("African-American barbershop tradition", "A signature 1980s shape that returned with modern fade technique."),
  L=dict(top=5.5, sides=0.3, back=0.3, nape=0.3, fringe=4.5, crown=5))


# ================================================================
# EXPANSION — derive the full record from the authored fields
# ================================================================
def min_lengths(rec, bonds):
    if "L" in rec:
        base = dict(rec["L"])
        for z in ZONES:
            base.setdefault(z, round(bonds[z] / 10 + (0.3 if bonds[z] <= 30 else 1.2), 1))
        return {z: round(float(base[z]), 1) for z in ZONES}
    out = {}
    for z in ZONES:
        mm = bonds[z]
        out[z] = round(mm / 10 + (0.3 if mm <= 30 else 1.2), 1)
    return out


def face_scores(rec):
    scores = {}
    for shape in FACES:
        if shape in rec["best"]:
            s_ = 90 + stable(rec["id"], shape) % 7
        elif shape in rec["weak"]:
            s_ = 50 + stable(rec["id"], shape) % 12
        else:
            s_ = 73 + stable(rec["id"], shape) % 10
        scores[shape] = s_
    return scores


def guard_text(zone, mm):
    g = guard_label(mm)
    mm = float(mm)
    if g["us"] == "scissor over comb":
        return "%g mm (scissor over comb)" % mm
    return "%g mm (%s / %s)" % (mm, g["us"], g["uk"])


def angle_notes(rec, spec, cat):
    g = spec["guard_mm"]
    land = rec.get("land") or "the natural hairline"
    part = (rec.get("part") or F[cat]["parting"]).split("—")[0].strip()
    tech = (rec.get("tech") or F[cat]["tech"]).split(";")[0].strip()
    lineup = (rec.get("lineup") or F[cat]["lineup"]).split(",")[0].strip()
    if cat in ("fade", "waves", "line-up"):
        return {
            "front": "Fringe %s. Hairline %s." % (guard_text("fringe", g["fringe"]), lineup),
            "left": "%s fade begins at %s and runs to %s at the hairline." % (
                spec["fade_type"].capitalize(), land, guard_text("nape", g["nape"])),
            "right": "Mirror the left: same fade height, %s at the top of the blend." % guard_text("sides", g["sides"]),
            "back": "Nape %s, neckline %s." % (guard_text("nape", g["nape"]), lineup),
            "top": "Crown %s blended into %s on top. %s." % (
                guard_text("crown", g["crown"]), guard_text("top", g["top"]), tech.capitalize()),
        }
    if cat == "beard":
        return {
            "front": "Cheek line razored at %s mm, moustache trimmed to %s." % (
                spec.get("beard", {}).get("cheek_line_mm", 0.5), guard_text("fringe", g["fringe"])),
            "left": "Left jaw follows the cheek line at %s mm; no steps." % spec.get("beard", {}).get("length_mm", 12),
            "right": "Mirror the left exactly — check length against the jaw angle.",
            "back": "Neckline at %s mm, sitting just above the Adam's apple." % spec.get("beard", {}).get("neck_line_mm", 0.5),
            "top": "Top of the beard at the moustache connection; %s." % tech,
        }
    if cat in ("bob", "pixie", "layers", "bangs", "shag", "coils", "locs", "braids"):
        return {
            "front": "Fringe %s. %s." % (guard_text("fringe", g["fringe"]), part.capitalize()),
            "left": "Left side %s, falling over the ear. %s." % (guard_text("sides", g["sides"]), tech.capitalize()),
            "right": "Mirror the left — same baseline, same weight. %s." % guard_text("sides", g["sides"]),
            "back": "Back %s, nape %s, baseline checked level." % (guard_text("back", g["back"]), guard_text("nape", g["nape"])),
            "top": "Crown %s, top %s. %s." % (guard_text("crown", g["crown"]), guard_text("top", g["top"]), tech.capitalize()),
        }
    return {
        "front": "Fringe %s. %s." % (guard_text("fringe", g["fringe"]), part.capitalize()),
        "left": "Left side %s, tapered into the nape." % guard_text("sides", g["sides"]),
        "right": "Mirror the left: same length, same taper height.",
        "back": "Back %s, nape %s." % (guard_text("back", g["back"]), guard_text("nape", g["nape"])),
        "top": "Crown %s, top %s. %s." % (guard_text("crown", g["crown"]), guard_text("top", g["top"]), tech.capitalize()),
    }


def build(rec):
    cat = rec["cat"]
    fam = F[cat]
    guard_mm = OrderedDict((z, float(rec.get("guards", fam["bonds"])[z])) for z in ZONES)
    minlen = min_lengths(rec, guard_mm)
    weeks = {z: growth_weeks(minlen[z]) for z in ZONES}
    suitable = [t for t in TEXTURES if t in rec["tex"].split()]
    unsuitable = [{"texture": t, "reason": UNSUITABLE_REASON[GROUP_OF[t]]}
                  for t in TEXTURES if t not in suitable]
    fade = rec.get("fade", fam["fade"])
    land = rec.get("land", "not applicable — no fade on this cut" if fade == "none" else
                   "mid ear, 25 mm above the top of the ear")
    spec = OrderedDict()
    spec["guard_mm"] = OrderedDict((z, guard_mm[z]) for z in ZONES)
    spec["guard_numbers"] = OrderedDict(
        (z, OrderedDict([("us", guard_label(guard_mm[z])["us"]),
                         ("uk", guard_label(guard_mm[z])["uk"]),
                         ("mm", guard_mm[z])])) for z in ZONES)
    spec["fade_type"] = fade
    spec["fade_start_landmark"] = land
    spec["taper"] = OrderedDict([
        ("top_mm", guard_mm["top"]), ("bottom_mm", guard_mm["nape"]),
        ("ratio", "%.1f : 1" % (guard_mm["top"] / max(guard_mm["nape"], 0.2)))])
    spec["blend_method"] = rec.get("blend", fam["blend"])
    spec["parting"] = rec.get("part", fam["parting"])
    spec["line_up"] = rec.get("lineup", fam["lineup"])
    spec["layering_angle"] = rec.get("layer", fam["layer"])
    spec["texture_technique"] = rec.get("tech", fam["tech"])
    spec["finish_products"] = rec.get("finish", fam["finish"])
    if "beard" in rec:
        b = rec["beard"]
        spec["beard"] = OrderedDict([("length_mm", b["length_mm"]), ("cheek_line_mm", b["cheek_line_mm"]),
                                     ("neck_line_mm", b["neck_line_mm"]), ("guard_us", b["guard_us"]),
                                     ("guard_uk", b["guard_uk"])])
    spec["per_angle_notes"] = angle_notes(rec, spec, cat)
    origin_region, origin_note = rec.get("origin", ("Global", "Widely worn with no single attributed origin."))
    feas_status, feas_reason = rec.get("feas", fam["feas"])
    out = OrderedDict()
    out["id"] = rec["id"]
    out["name"] = rec["name"]
    out["aliases"] = list(dict.fromkeys(a.strip() for a in rec["aliases"]))
    out["category"] = cat
    out["category_label"] = CAT_LABELS[cat]
    out["gender_presentation"] = rec["gender"]
    out["suitable_textures"] = suitable
    out["texture_groups"] = sorted(set(GROUP_OF[t] for t in suitable),
                                   key=lambda g: GROUPS.index(g))
    out["unsuitable_textures"] = unsuitable
    out["minimum_length_cm"] = OrderedDict((z, minlen[z]) for z in ZONES)
    out["growth_weeks_needed"] = OrderedDict((z, weeks[z]) for z in ZONES)
    out["growth_weeks_max"] = max(weeks.values())
    out["tools"] = rec.get("tools", fam["tools"])
    out["spec"] = spec
    out["face_shape_fit"] = face_scores(rec)
    out["maintenance_interval_weeks"] = rec.get("maint", fam["maint"])
    out["salon_skill_tags"] = rec.get("tags", [cat])
    out["cultural_origin"] = OrderedDict([("region", origin_region), ("note", origin_note)])
    out["try_on_feasibility"] = OrderedDict([("status", feas_status), ("reason", feas_reason)])
    if "zone_note" in rec:
        out["zone_note"] = rec["zone_note"]
    out["barber_notes"] = rec["notes"]
    out["consumer_description"] = rec["desc"]
    return out


STYLES = [build(r) for r in STYLE]
STYLES.sort(key=lambda r: (CAT_KEYS.index(r["category"]), r["name"].lower()))

LIBRARY = OrderedDict([
    ("version", "1.0.0"),
    ("generated", "2026-12-17"),
    ("texture_system", "Andre Walker (1A–4C), grouped straight / wavy / curly / coily"),
    ("zones", ZONES),
    ("growth_assumption", "0.29 cm per week (1.25 cm per month); growth_weeks measured from a 1 cm starting length"),
    ("categories", [OrderedDict([("key", k), ("label", CAT_LABELS[k]),
                                 ("count", sum(1 for s_ in STYLES if s_["category"] == k))])
                    for k in CAT_KEYS]),
    ("count", len(STYLES)),
    ("styles", STYLES),
])

# ---------------------------------------------------------------- schema
ENUM_TEX = TEXTURES
SCHEMA = OrderedDict([
    ("$schema", "https://json-schema.org/draft/2020-12/schema"),
    ("$id", "https://truecut.app/data/style-schema.json"),
    ("title", "TrueCut style record"),
    ("description", "One haircut, beard shape or line-up in the TrueCut universal style engine. "
                    "Texture is a hard filter: any texture not listed in suitable_textures is blocked "
                    "with a stated reason in unsuitable_textures."),
    ("type", "object"),
    ("additionalProperties", False),
    ("required", ["id", "name", "aliases", "category", "category_label", "gender_presentation",
                  "suitable_textures", "texture_groups", "unsuitable_textures", "minimum_length_cm",
                  "growth_weeks_needed", "growth_weeks_max", "tools", "spec", "face_shape_fit",
                  "maintenance_interval_weeks", "salon_skill_tags", "cultural_origin",
                  "try_on_feasibility", "barber_notes", "consumer_description"]),
    ("properties", OrderedDict([
        ("id", {"type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$", "description": "Stable kebab-case identifier."}),
        ("name", {"type": "string", "minLength": 2, "maxLength": 80}),
        ("aliases", {"type": "array", "minItems": 2, "uniqueItems": True,
                     "items": {"type": "string", "minLength": 2, "maxLength": 60},
                     "description": "Regional, slang and misspelling-tolerant alternate names. Unique across the library."}),
        ("category", {"type": "string", "enum": CAT_KEYS}),
        ("category_label", {"type": "string", "minLength": 2}),
        ("gender_presentation", {"type": "string", "enum": ["any", "masc", "fem"]}),
        ("suitable_textures", {"type": "array", "minItems": 1, "uniqueItems": True,
                               "items": {"type": "string", "enum": ENUM_TEX}}),
        ("texture_groups", {"type": "array", "minItems": 1, "uniqueItems": True,
                            "items": {"type": "string", "enum": GROUPS}}),
        ("unsuitable_textures", {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["texture", "reason"],
            "properties": {"texture": {"type": "string", "enum": ENUM_TEX},
                           "reason": {"type": "string", "minLength": 20}}}}),
        ("minimum_length_cm", {"type": "object", "additionalProperties": False,
                               "required": ZONES,
                               "properties": {z: {"type": "number", "minimum": 0, "maximum": 90} for z in ZONES}}),
        ("growth_weeks_needed", {"type": "object", "additionalProperties": False,
                                 "required": ZONES,
                                 "properties": {z: {"type": "integer", "minimum": 0, "maximum": 320} for z in ZONES}}),
        ("growth_weeks_max", {"type": "integer", "minimum": 0, "maximum": 320}),
        ("tools", {"type": "array", "minItems": 1, "uniqueItems": True,
                   "items": {"type": "string", "enum": ["clippers", "scissors", "razor", "braiding", "twisting", "locking", "comb", "brush", "sponge", "pick", "iron"]}}),
        ("spec", {
            "type": "object", "additionalProperties": False,
            "required": ["guard_mm", "guard_numbers", "fade_type", "fade_start_landmark", "taper",
                         "blend_method", "parting", "line_up", "layering_angle", "texture_technique",
                         "finish_products", "per_angle_notes"],
            "properties": OrderedDict([
                ("guard_mm", {"type": "object", "additionalProperties": False, "required": ZONES,
                              "properties": {z: {"type": "number", "minimum": 0, "maximum": 400} for z in ZONES}}),
                ("guard_numbers", {"type": "object", "additionalProperties": False, "required": ZONES,
                                   "properties": {z: {
                                       "type": "object", "additionalProperties": False,
                                       "required": ["us", "uk", "mm"],
                                       "properties": {"us": {"type": "string", "minLength": 1},
                                                      "uk": {"type": "string", "minLength": 1},
                                                      "mm": {"type": "number", "minimum": 0}}} for z in ZONES}}),
                ("fade_type", {"type": "string", "enum": ["none", "low", "mid", "high", "drop", "burst", "temple", "skin", "taper"]}),
                ("fade_start_landmark", {"type": "string", "minLength": 6}),
                ("taper", {"type": "object", "additionalProperties": False,
                           "required": ["top_mm", "bottom_mm", "ratio"],
                           "properties": {"top_mm": {"type": "number", "minimum": 0},
                                          "bottom_mm": {"type": "number", "minimum": 0},
                                          "ratio": {"type": "string", "minLength": 3}}}),
                ("blend_method", {"type": "string", "enum": ["clipper-over-comb", "scissor-over-comb", "freehand", "razor", "none"]}),
                ("parting", {"type": "string", "minLength": 3}),
                ("line_up", {"type": "string", "minLength": 3}),
                ("layering_angle", {"type": "string", "minLength": 3}),
                ("texture_technique", {"type": "string", "minLength": 6}),
                ("finish_products", {"type": "array", "minItems": 1,
                                     "items": {"type": "string", "minLength": 2}}),
                ("per_angle_notes", {"type": "object", "additionalProperties": False,
                                     "required": ["front", "left", "right", "back", "top"],
                                     "properties": {a: {"type": "string", "minLength": 6}
                                                    for a in ["front", "left", "right", "back", "top"]}}),
                ("beard", {"type": "object", "additionalProperties": False,
                           "required": ["length_mm", "cheek_line_mm", "neck_line_mm", "guard_us", "guard_uk"],
                           "properties": {"length_mm": {"type": "number", "minimum": 0, "maximum": 120},
                                          "cheek_line_mm": {"type": "number", "minimum": 0, "maximum": 20},
                                          "neck_line_mm": {"type": "number", "minimum": 0, "maximum": 20},
                                          "guard_us": {"type": "string"}, "guard_uk": {"type": "string"}}}),
            ])}),
        ("face_shape_fit", {"type": "object", "additionalProperties": False, "required": FACES,
                            "properties": {f: {"type": "integer", "minimum": 0, "maximum": 100} for f in FACES}}),
        ("maintenance_interval_weeks", {"type": "integer", "minimum": 1, "maximum": 26}),
        ("salon_skill_tags", {"type": "array", "minItems": 1, "uniqueItems": True,
                              "items": {"type": "string", "minLength": 2}}),
        ("cultural_origin", {"type": "object", "additionalProperties": False,
                             "required": ["region", "note"],
                             "properties": {"region": {"type": "string", "minLength": 2},
                                            "note": {"type": "string", "minLength": 20}}}),
        ("try_on_feasibility", {"type": "object", "additionalProperties": False,
                                "required": ["status", "reason"],
                                "properties": {"status": {"type": "string", "enum": ["realistic", "approximate", "not_supported"]},
                                               "reason": {"type": "string", "minLength": 15}}}),
        ("zone_note", {"type": "string"}),
        ("barber_notes", {"type": "string", "minLength": 15}),
        ("consumer_description", {"type": "string", "minLength": 20}),
    ])),
])

if __name__ == "__main__":
    import os
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs(os.path.join(root, "data"), exist_ok=True)
    with open(os.path.join(root, "data", "style-schema.json"), "w") as f:
        json.dump(SCHEMA, f, indent=2, ensure_ascii=False)
        f.write("\n")
    payload = json.dumps(LIBRARY, indent=1, ensure_ascii=False)
    with open(os.path.join(root, "data", "styles.json"), "w") as f:
        f.write(payload + "\n")
    banner = ("/* Generated by scripts/build_styles.py — do not edit.\n"
              "   Same data as data/styles.json, wrapped for the browser. */\n")
    with open(os.path.join(root, "data", "styles.js"), "w") as f:
        f.write(banner + "window.TRUECUT_STYLES = " + json.dumps(LIBRARY, ensure_ascii=False, separators=(",", ":")) + ";\n")
    groups = Counter(g for s_ in STYLES for g in s_["texture_groups"])
    print("styles:", len(STYLES))
    print("by group:", dict(groups))
    print("by category:", dict(Counter(s_["category"] for s_ in STYLES)))
