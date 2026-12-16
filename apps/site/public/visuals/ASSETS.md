# Visual asset provenance

## Current v4 artwork

`branes-strings.webp` (916 × 664) and `branes-strings-small.webp` (550 × 399)
come from the supplied `a_sleek_dark_minimalist_sci_fi_tech_branding_c.png`.
The two membranes and fine filaments are preserved, not redrawn. The presentation
text and dark matte were removed for composition on the website. This is
conceptual art, not a claim to render a specific physical brane model.

The logo comes unaltered from the Letterspace brand kit
(`Branespace_Letterspace_Logo_Kit_v1`, 10 November 2026). `public/brand/` holds
the horizontal logo from the kit's `Branespace_Horizontal_Refinements`, whose
first letter is the gradient "b", for dark and light pages, and the standalone
gradient symbol, as SVG; the favicons and touch icon are the kit's own. Kit
paths and SHA-256 hashes are recorded in `public/brand/asset-provenance.json`.

The founder and office WebP images are unchanged from v3. The social preview
was recaptured on 11 November 2026 from the current hero, with the new logo, in
a 1440 × 756 dark-theme browser window scaled to 1200 × 630.

## Hero film (29 November 2026)

`public/media/` holds the founder's own recordings of the product, copied
unchanged from the launch media folder:

- `branespace-hero.mp4`: the 29-second silent teaser that plays in the hero
  (1920 × 1080, H.264, fast-start, about 1.7 MB).
- `branespace-hero-poster.webp`: the still shown before the teaser has a frame
  (1920 × 1080, about 67 KB). `index.html` preloads it.
- `branespace-demo.mp4`: the full 4 min 17 s demo, opened in a dialog and
  fetched only on request (1920 × 1080, H.264, fast-start, no audio track).
  At 26,155,428 bytes it is 58,972 bytes under Cloudflare's 25 MiB limit for a
  single static asset: a longer or higher-bitrate cut will not deploy as an
  asset and needs re-encoding or another host. `tests/landing-content.test.cjs`
  checks the limit.

The full-resolution master and the PNG poster stay outside the repository.
`film-poster.webp` is no longer shown; it remains as the fallback art.

## Showcases captures (29 November 2026)

`public/visuals/showcases/` holds 12 product screenshots cropped below the
browser address bar and encoded as 1920 × 960 WebP stills from the founder's
`screenshots/v1` captures:

- `dashboard-composed.webp`, `dashboard-blocks-menu.webp`
- `cross-plugin-cloudflare-3d.webp`
- `shumbark-studio-editor.webp`, `shumbark-studio-ai-stage.webp`
- `cutroom-studio-ai-splits.webp`
- `simple-crm-workspace.webp`
- `spatial-constellation.webp`, `spatial-artifact-3d.webp`,
  `spatial-crm-chart.webp`, `spatial-semantic-links.webp`,
  `spatial-erp-actions.webp`

All 12 files total about 0.52 MB and stay well under Cloudflare's static-asset
limit. `tests/showcases.test.cjs` checks their presence and size bounds.

## Showcases ERP + 3D workflow video (16 December 2026)

`public/media/` also holds the founder's ERP + Shumbark 3D composable dashboard
recording for the Showcases page:

- `branespace-erp-3d-showcase.mp4`: 1 min 21 s silent workflow recording
  (1920 × 1080, H.264, fast-start, about 6.4 MB), showing an illustrative
  Airbus A350 warehouse demo combining the native ERP plugin and Shumbark 3D.
- `branespace-erp-3d-showcase-poster.webp`: 1920 × 1080 WebP still (about 51 KB)
  extracted from the recording, shown while the video loads or when motion is
  paused. `tests/showcases.test.cjs` checks both files against Cloudflare's
  25 MiB static-asset limit.

## Earlier assets retained


These illustrations are cropped and prepared from the approved branespace
landing-page concept image supplied in this conversation:
`branespace_modular_intelligence_unified_experien.png` (935 × 1683 pixels).

- `film-poster.webp`: spatial-interface concept, with the mockup's central
  playback control and fictional duration removed. The application supplies
  its own HTML/SVG control and text.
- `manifold.webp`: legacy topology-inspired art retained as an unused asset.
  The current component uses the detailed branes/string artwork instead. All
  eight participant controls remain real HTML.
- `computer.webp`, `memory.webp`, `agents.webp`, `spatial.webp`,
  `automation.webp`, `apps.webp`: isolated category art, with subdued
  backgrounds made transparent for placement on the real cards.
- `horizon.webp`: decorative landscape from the same approved image, cropped
  to exclude its UI copy.
- `social-preview.jpg`: a 1200 × 630 image captured from the implemented hero's
  source-derived browser layout, for social metadata only.

The page is NOT a screenshot used as a website. Headings, navigation,
paragraphs, buttons, diagram labels, cards and page structure are HTML/SVG/CSS.
The illustrated scene contains tiny fictional panel captions as part of the
concept artwork; it is explicitly labelled a concept, not product footage.
The manifold is a decorative conceptual image, not a simulated or formally
specified mathematical object. These assets do not add a Three.js runtime.

The original concept has limited resolution. Higher-resolution art can replace
these files independently without changing the page components. In particular,
replace the film poster with an actual product frame when the film is ready.
No font binaries or third-party reference-site images are bundled.

This note describes provenance; it does not replace the repository's licensing
policy or grant rights beyond the rights held in the source material.
