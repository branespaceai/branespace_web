# branespace landing page — spatial redesign

> **Latest update: Typography & viewport refinement v4.** Read
> `TYPOGRAPHY_REFINEMENT.md` first. Notes below describe the initial implementation
> and are historical; the logo, artwork, layout, motion controls and contact
> presentation have since changed.

Implementation handoff · 7 September 2026

## What this is

This is the actual SolidJS/Vite landing-site workspace, revised from
`branespace-site-lp-revised.zip`. It is not another image mockup and is not a
standalone replacement for the public-web monorepo.

The approved design is implemented with a midnight background, violet/cyan
accents, orbital branding, a split hero and framed product-film preview, a
labelled manifold illustration, six plugin categories, and a planetary closing
section. Enterprise, Get Started, navigation, footer and the not-found page use
the same visual system.

The supplied parent configuration and shared `@branespace/brand` dependency
remain intact. No runtime dependency, animation framework, font download or
external media player has been introduced. The old semantic-wheel component
remains in the workspace for possible reuse, but is no longer mounted by Home.

## Integrate into the existing monorepo

1. Make a branch or commit your current work. This archive is based on the
   earlier revised LP attachment; merge any newer changes rather than replacing
   them blindly.
2. Put these files into the existing `@branespace/site` workspace (normally
   `apps/site`). The archive's root is the workspace itself, not the monorepo.
   Alternatively, apply the companion binary patch from that workspace against
   a clean copy of the previous revised attachment.
3. Remove the now-obsolete `src/pages/HomePage.sections.css` and
   `src/pages/HomePage.responsive.css` when merging by file copy. The patch
   already records these deletions. Neither is imported by the new homepage.
4. Use your monorepo's normal dependency installation and lockfile workflow;
   dependencies and dependency versions have not changed.
5. From the monorepo root, run:

```sh
npm run check:source --workspace=@branespace/site
npm run test --workspace=@branespace/site
npm run build --workspace=@branespace/site
npm run dev --workspace=@branespace/site
```

The existing dev script uses `http://127.0.0.1:5177`. From inside the site
workspace, the equivalent commands are `npm run check:source`, `npm test`,
`npm run build`, and `npm run dev`.

`check:source` checks syntax only. It is not a substitute for the TypeScript
project build or browser runtime checks. `tsconfig.app.json` explicitly sets
`noEmit: true`, preventing a failed/incomplete parent configuration from
emitting JavaScript alongside the TypeScript source.

## Approved content and deliberate publication boundaries

The hero paragraph is preserved verbatim in `src/content/landing.ts`:

> branespace is designed to keep your conversations, artifacts, agentic work and all data connected - even as models, memory systems, agentic harnesses, compute infrastructure, devices, and applications change. A local-first operating space where plugins provide anything from a new AI capability to a complete application.

The manifold has eight independent HTML labels: Conversations, Artifacts,
Agents, Devices, Memory, Models, Applications, and Computer Resources.

The six cards are Computer, Memory, Agents, 3D & Spatial, Automation, and Custom
Apps. Clicking a category reveals additional context; these are not fabricated
registry entries, installation buttons or verification badges. CRM appears only
as an example within Custom Apps.

The design mockup's fictional downloads and video duration are not published.
Current actions lead to the existing source-preview route. macOS, Windows and
Linux are clearly presented as the intended first-public-release platforms,
with today's narrower source-preview boundary explained on Get Started.
Replace the launch copy and connect real installer URLs only after release
verification; do not derive installer paths from the mockup.

Enterprise retains the previously agreed content: discovery/architecture/R&D,
custom engineering, ongoing partnership, reserved capacity versus professional
effort, individually quoted engagements, and the distinction between optional
services and separate commercial software rights. No public day rate, invented
SLA or blanket proprietary-plugin exception has been added.

## Add the real video and contact destination

Copy `.env.example` to an untracked `.env.local` in the site workspace. All
`VITE_` variables are public build-time configuration, never secret storage.
Keep your monorepo's existing secret/ignore policy.

Put your film in `public/media/`, then configure paths to files that actually
exist. For example:

```dotenv
VITE_BRANESPACE_HERO_VIDEO_URL=/media/branespace-film.mp4
VITE_BRANESPACE_HERO_CAPTIONS_URL=/media/branespace-film.en.vtt
VITE_BRANESPACE_HERO_POSTER_URL=/media/branespace-film-poster.webp
```

The captions and poster overrides are optional; leave a variable blank rather
than pointing to a nonexistent file. The example filenames above are not
bundled media. Restart Vite after changing environment files; rebuild before
deploying changed production values.

Video, poster and caption overrides are restricted to same-origin, root-relative
paths. The CSP permits same-origin media. External player embeds require a
separately considered integration, not merely another URL in these settings.

Until a video is configured, clicking the hero opens a styled dialog explaining
that the product film is forthcoming. It does not play a fake video. Once a
valid film is configured, the same dialog mounts a native video element with
controls, optional English captions and a load-error message. It never
autoplays; video and captions are not requested before opening the dialog.
Closing pauses the video, restores page scrolling and returns focus.

Set `VITE_BRANESPACE_ENTERPRISE_CONTACT_URL` to the actual operational HTTPS
booking/contact page or working `mailto:` destination. Until it is set, the
enterprise page clearly says the enquiry channel will be published for launch.
No form, mailbox or booking integration is fabricated or deployed.

## Responsive behavior and accessibility

On desktop, the film sits beside the headline. At narrow widths it moves
between the headline and the long paragraph so visitors see it immediately.
Links to the source code and platform information sit below the introduction. Cards adapt
from six columns to three and then two.

Navigation has a native disclosure menu on small screens, with Escape and
outside-pointer handling. The film uses a native modal dialog. Diagram labels
and category cards are buttons with visible focus and state attributes. A skip
link, one main landmark and one H1 are provided on each route. Images have
intrinsic dimensions, and below-fold artwork loads lazily.

The footer can pause ambient animation; the system reduced-motion setting is
also respected. Only a local motion preference is stored; no analytics or
tracking integration was introduced. These measures are not a claim of full
accessibility certification.

## Where to edit

| Area | Files |
| --- | --- |
| Approved hero, categories and diagram labels | `src/content/landing.ts` |
| Homepage composition / responsive layout | `src/pages/HomePage.tsx`, `HomePage.css` |
| Shared tokens, controls, navigation and inner pages | `src/styles.css` |
| Video / placeholder dialog | `src/components/ProductFilm.tsx` |
| Clickable labelled manifold | `src/components/ManifoldGraphic.tsx` |
| Enterprise content and visual treatment | `src/pages/EnterprisePage.tsx`, `EnterprisePage.css` |
| Brand, navigation, footer | `src/components/BrandMark.tsx`, `Header.tsx`, `Footer.tsx` |
| Public configuration / URL validation | `src/config/site.ts`, `src/lib/publicUrls.ts` |
| Page metadata | `src/meta.ts`, `index.html` |
| Concept illustrations | `public/visuals/` (see `ASSETS.md`) |

Metadata and canonical tags update during client navigation. This remains a
client-rendered application; no prerendering or server-side rendering pipeline
has been added. Sitemap entries still cover only the site's actual routes.
The source route has a not-found page and noindex metadata; deployed HTTP 404
status behavior still depends on the monorepo's hosting configuration.

## Verification performed here

The complete parent monorepo and its installed dependencies were not supplied,
and network access did not allow fetching the missing packages. The following
focused checks were completed against the delivered source:

- 10 Node tests passed: exact approved copy, eight labels, six categories,
  asset presence, service-copy boundaries, and public contact/media URL parsing.
- 20 TypeScript/TSX files passed TypeScript transpilation/syntax diagnostics.
  This is not semantic typechecking or Solid's JSX transform.
- All four CSS files parsed successfully with PostCSS; the SVG favicon and
  XML sitemap parsed; local assets and package hygiene were checked.
- 20 source-derived static layouts were rendered in Chromium: Home,
  Enterprise, Get Started and Not Found at widths 320, 390, 768, 1024 and 1440.
  Checks found no horizontal overflow or missing images, and exactly one H1 and
  one main landmark per page. The film frame begins inside the first viewport
  at all five widths. Representative desktop and mobile layouts were inspected.

The browser layouts were produced from the actual JSX/CSS with a private static
rendering harness. They are useful evidence for geometry, text and image
placement, but do not execute the real SolidJS reactive runtime. The harness is
not included or required by the application. Accompanying screenshots are
layout previews, not proof of a successful production build.

### Outstanding integration checks

`npm run typecheck` was attempted but stopped at missing
`../../tsconfig.base.json`, `../../packages/brand/tsconfig.json`, and
`vite/client`. An installed SolidJS/router/Vite toolchain was also absent.
Consequently, **the complete monorepo typecheck, Vite build and hydrated
SolidJS browser runtime have not been verified here**. Missing dependencies do
not establish that there can be no other integration errors.

Run the normal workspace build above. For a focused real-runtime check, the
optional `tests/browser-smoke.mjs` exercises diagram/category interaction,
dialog open/close and focus, reduced motion, mobile menu, route metadata and
all five viewport widths against the actual Vite app. With Playwright and a
Chromium installation already available in your developer environment, run
from the site workspace:

```sh
BRANESPACE_SITE_TEST_URL=http://127.0.0.1:5177 node tests/browser-smoke.mjs
```

`BRANESPACE_CHROMIUM_EXECUTABLE` can point to an existing browser binary.
Playwright is not added as a production or workspace dependency by this change.
Also check the configured video/captions and operational contact URL before
publication. Safari, Firefox, actual playback, live hosting headers and deployed
HTTP behavior were not tested here.

No GitHub repository, registry, database or live deployment was changed.
