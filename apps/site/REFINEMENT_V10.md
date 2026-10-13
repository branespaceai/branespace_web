# branespace landing page — v10

A focused design/R&D update based on the delivered v9 workspace. No Git repository
is required to install it. This does not publish or deploy the site.

## What changed

### Enterprise section

The merged commercial section was missing from the shared `--page` width rule.
It now uses the same centered content width and responsive outside gutters as the
founder, services and contact sections. At a 1440px viewport, that means 60px of
space on each side; at 390px, 18px on each side.

The reserved-capacity and professional-effort cards have distinct calendar and
blueprint icons. Each has two paragraphs totalling 47 words. Shared grid tracks
align the icons, two-line headings and paragraph starts when the cards are side by
side. The content is not truncated or forced into a fixed text height.

The city photograph stays unchanged. On medium screens it becomes a full-width
image above the paired cards; on mobile, the image and cards stack naturally.
No extra decorative captions, visible addresses, public prices or service
commitments have been introduced. Licensing and email-draft behavior are unchanged.

### Margin animation

The new renderer treats each margin object as a translucent, folded sheet instead
of just a set of lines. Each uses 1,625 shared vertices (24 × 64 cells), with
fine topology, depth-sorted translucent facets and lighting derived from 3D normals.
Six restrained light pulses per sheet follow its deformed contours. The local
hover bulge remains; it now displaces vertices along their own 3D normals and
relights the result. No cursor halo is drawn.

All rendering stays in the two physical side-gutter canvases. The existing main
content boundary is unchanged, including the 18px safety gap. No hero layout,
content width, video placeholder, brand asset or homepage copy is changed.

Pause now freezes the exact hovered pose and cannot be bypassed by hover. Hidden
pages, reduced motion, unavailable gutters and cleanup stop the appropriate work.
The renderer remains capped at 24 updates/second during hover too. Touch scrolling
and pinch zoom are not blocked by the decoration. See `MARGIN_MOTION.md` for tuning
and the distinction between this visual model and physical brane/string theory.

## Packages

- `branespace-site-spatial-redesign-v10.zip`: the complete site workspace. Its root
  contains `package.json`, `src/`, `public/` and the other workspace files.
- `branespace-site-v10-changed-files.zip`: only changed/added files, under `apps/site/`,
  plus an outside-the-workspace README and a SHA-256 manifest. Recommended for
  updating an existing v9 setup while keeping unrelated local changes.

The changed-files bundle deliberately omits `src/pages/HomePage.tsx` and
`src/content/landing.ts`. It will not overwrite your hero paragraph or benefits.
The complete ZIP also contains your latest reported wording, unchanged from v9.
No package.json, version pin, monorepo configuration or image asset is changed.

## Manual installation (no Git)

1. Back up your existing `branespace_web/apps/site` folder.
2. Extract the changed-files ZIP to a separate temporary directory.
3. Merge its `apps/site/` files into your existing `branespace_web/apps/site/`,
   preserving the relative paths. Review/merge any changes you made to the same
   files after v9. Do not replace your entire `src` or `tests` directory with the
   partial directory from the small ZIP.
4. Include both NEW modules: `src/lib/membraneField.ts` and
   `src/lib/membraneRenderer.ts`. Copying only `marginAnimator.ts` is not enough.
5. Run the checks below from the existing site workspace, using its installed
   monorepo dependencies. There are no source-file deletions in this update.

```sh
npm test
npm run check:source
npx --no-install tsc -p tests/tsconfig.motion.json
npm run build
```

The eight application-source files changed are:

```text
src/components/AmbientMargins.css
src/components/Icon.tsx
src/lib/marginAnimator.ts
src/lib/marginGeometry.ts
src/lib/membraneField.ts             (new)
src/lib/membraneRenderer.ts          (new)
src/pages/EnterprisePage.css
src/pages/EnterprisePage.tsx
```

The bundle also includes updated documentation, regression tests and optional
real-app browser smoke tests. No migration, secret, new service, dependency or
Git initialization is needed. This is still a site-workspace slice, not a new
standalone monorepo.

## Verification actually performed

- `npm test`: 46 focused tests passed, including mesh size, finite geometry,
  unit normals, compact and bounded deformation, timestep-based easing, and
  light-trail attachment to the deformed mesh.
- `npm run check:source`: syntax checks passed for 27 TypeScript/TSX files.
- `npx --no-install tsc -p tests/tsconfig.motion.json`: strict typecheck passed
  for the four animation modules.
- PostCSS parsed all 5 CSS files.
- 93 Chromium checks passed with the actual animation controller/renderer and
  source-derived page layouts. These cover visible frame changes, pixel-identical
  central content, hover response, paused/reduced-motion freezing, simulated
  visibility changes, cleanup, content exclusion, backing-store limits, outside
  gutters and card alignment at viewport widths from 320 to 2560px.
- 8 additional browser checks passed for a hidden initial reduced-motion load,
  device pixel ratios of 1/2/3, and unavailable canvas contexts.
- The changed-files bundle was applied to a disposable copy of v9 and its result
  compared byte-for-byte with the complete v10 workspace. The packaging test also
  retained a deliberately changed hero-copy file in an independent fixture.

The full `npm run build` WAS attempted. It stopped on missing parent
`tsconfig.base.json`, `packages/brand/tsconfig.json` and Vite client types in this
isolated attachment. The real SolidJS/Vite application and deployment have NOT
been run here. The browser work above tests source-derived layouts plus the
actual animation modules, not an assertion of full framework integration.

Existing optional `tests/margin-browser-smoke.mjs` and
`tests/enterprise-browser-smoke.mjs` were extended for these changes. They target
your real running Vite app and need Playwright in the development environment.
Performance on your Mac, Safari and other real visitor devices remains a local
validation task; browser budget checks are not a cross-device performance guarantee.

## Preview files

`branespace-v10-motion-preview.mp4` captures the actual animation modules running
in Chromium on a source-derived homepage layout. The screenshots are also browser
renders of source-derived layouts, not generated design mockups. The mobile
enterprise preview is cropped to the commercial section with its real side gutters.
