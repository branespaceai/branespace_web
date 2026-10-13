> Motion update: v6 replaces the central/gradient animations described below with gutter-only contours. See `MARGIN_MOTION.md`. The v4 typography and content layout remain.

# branespace site — typography & viewport refinement v4

R&D handoff. Based exactly on `branespace-site-spatial-redesign-v3.zip`.
This is the `@branespace/site` workspace, normally `apps/site`, not a standalone
replacement for the public-web monorepo. No live deployment or remote repository
was changed.

## Implemented changes

The hero's upper label is removed. Its paragraph is exactly:

> branespace is designed to keep your conversations, artifacts, agentic work and all data connected - even as models, memory systems, agentic harnesses, local or remote computing infrastructure, devices, and applications change. A personal, local-first AI operating space where plugins provide anything from a new AI capability to a complete application.

The homepage now has six narrative chapters: introduction, persistence,
applications, local-first choices, enterprise services, and the closing vision.
Each has a minimum block height of `100svh - the header height`, with a `vh`
fallback. This is a minimum, never a fixed height. Long content, browser zoom
and narrow screens can grow the section naturally. The benefit row belongs to
the introduction rather than becoming an almost-empty screen of its own.
No scroll snapping, scroll interception, hidden-overflow text, or forced paging
was added. The film remains alongside the hero at wide widths and immediately
below the headline, before the long paragraph, at narrow widths.

The closing section is now a single centered editorial composition: one large
heading, a lead, a genuine vision paragraph, and two clear actions. The small
upper label, tag pills, decorative rings, quote panel, and miniature slogans
were removed. The film frame, footer and enterprise page also lost redundant
micro-labels. Functional labels, status information and publication caveats
remain available.

The approved two-membrane logo is now original image artwork, not an SVG
approximation. Its presentation matte was removed and it was exported to
transparent WebP. PNG/ICO favicons and a touch icon use the same symbol. The
second chapter uses the detailed two-membrane / connecting-filament artwork
already supplied in the conversation. No new image concept was generated.
Eight HTML participant controls remain, with a readable explanation on
selection. On narrow screens they move below the illustration instead of
shrinking or overlapping it. These are conceptual illustrations, not a
mathematically validated physics simulation. See `public/brand/asset-provenance.json`.

Plugin categories are more spacious, with larger type and a three-column / two-row
layout on wide screens. Computer remains the first category; CRM remains an
example within Custom Apps. Click-to-expand descriptions remain.

The founder section now uses `var(--page)`, matching adjacent sections. The
portrait is capped at 420 px wide on desktop (approximately 525 px high), up from
320 px. It retains the native 1122:1402 ratio without stretching or cropping.
It becomes proportionately smaller on narrow screens. The adjacent text is
larger and more comfortably spaced. No photo captions or visible email addresses
were reintroduced. Enterprise introduction, services, process and founder blocks
also receive viewport-sized narrative rhythm; legal detail and the enquiry form
keep their natural content height.

## Motion and accessibility

The subtle background gradients move slowly, without moving text or tying
scrolling to an animation timeline. `observeAmbientScenes` uses
`IntersectionObserver` to run only visible decorative scenes. It disconnects on
route cleanup; older environments without that API retain static backgrounds.

A shared `MotionProvider` keeps the header, mobile-menu and footer controls in
sync. The existing local motion preference is retained. System reduced-motion
preferences take precedence, and hidden tabs pause the CSS animations. The
header provides a pause control without requiring a scroll to the footer.
Content is never made invisible while waiting for an observer or animation.
No new runtime dependency or animation library was added.

Buttons retain visible keyboard focus. The participant controls have at least
44 px height; on mobile their layout avoids overlapping the artwork. The native
video dialog and its focus-restoration behavior remain. These measures are not
an accessibility certification.

## Preserved publication boundaries

The intended first public release remains macOS, Windows and Linux; actions
continue to lead to the documented source preview rather than fictional
installers. No universal model-compatibility or remote-execution guarantee is
introduced. The fourth benefit now names privacy, explicit permissions and
professional services instead of making an unqualified “enterprise grade”
security assertion.

The enterprise enquiry still prepares a mail draft. It does not send through a
Worker, store submissions, or report successful delivery. The configured
mailbox remains in the destination, not visible page copy. Services, private
pricing, licensing distinctions and form validation are otherwise preserved.

## Integrating into the monorepo

Make a branch or checkpoint of your current work. Merge this workspace into
`apps/site`, preserving any newer local changes. The ZIP root is the site
workspace. The companion patch is against the exact v3 archive and can be
applied from the site workspace with `git apply` after reviewing its diff.
Do not apply it blindly to a divergent worktree.

When copying files rather than applying the patch, remove the obsolete
`public/favicon.svg`. The HTML now references the PNG/ICO assets. The original
shared `@branespace/brand`, project references, Vite, Wrangler configuration and
package dependency versions are unchanged.

From the monorepo root:

```sh
npm run check:source --workspace=@branespace/site
npm run test --workspace=@branespace/site
npm run build --workspace=@branespace/site
npm run dev --workspace=@branespace/site
```

Then run the optional actual-runtime browser checks from the site workspace,
with Playwright and a browser available in the development environment:

```sh
node tests/browser-smoke.mjs
node tests/enterprise-browser-smoke.mjs
```

These tests do not submit an enquiry. Existing film, caption and poster
configuration in `.env.example` is unchanged. No secrets belong in `VITE_` values.

## Verification performed here

- `npm test`: 28 focused tests passed, including exact hero copy, logo/artwork
  references, label removal, founder alignment rules, publication boundaries,
  mail-draft safety and the actual dependency-free visibility helper.
- `npm run check:source`: syntax checks passed for 23 TS/TSX files. This is not
  a typecheck.
- CSS parsing and optional browser-test JavaScript syntax checks passed.
- Thirty source-derived static Chromium layouts were checked: Home, Enterprise
  and Get Started at widths 320, 360, 390, 520, 768, 900, 1024, 1280, 1440 and
  1920 pixels. Checked one H1/main, no horizontal overflow, decoded images,
  chapter minimums, first-screen film placement, participant target heights,
  founder row alignment and native portrait proportions.
- Seven real-browser checks exercised the actual dependency-free visibility
  helper and CSS: visible motion, pause, resume, system reduced motion,
  hidden-tab guard, offscreen pause and clean disconnection.
- The binary patch was applied to a clean v3 copy and the resulting workspace
  was checked byte-for-byte against the ZIP source.

### Important limits

The layout previews render the source's markup and CSS with a static harness.
They are not screenshots of a running SolidJS/Vite build. Asset URLs were inlined
for the isolated browser, image loading made eager for layout inspection, and
brand configuration supplied by a QA stub. This does not verify production
routing, lazy loading, SolidJS reactivity or full component behavior.

`npm run build` was attempted and failed before Vite: the supplied workspace
lacks the parent `tsconfig.base.json`, `packages/brand/tsconfig.json`, and local
Vite typings/dependencies. npm network access was unavailable. A successful full
monorepo typecheck/build and the actual-runtime browser checks above remain the
integration gate. No release qualification or live deployment was performed.

## Design references consulted

The design judgment was informed by the user-linked Apple product storytelling
and Dribbble project descriptions, not by copying their artwork or making
claims that every reference section uses an exact viewport height. The layout
and typography here are specifically for branespace.

- Apple MacBook Pro: `https://www.apple.com/macbook-pro/`
- Zajno / OPTIKKA: `https://dribbble.com/shots/26057663-Landing-Page-for-an-AI-Powered-Design-System`
- Neuvita: `https://dribbble.com/shots/27460472-Mental-Health-Clinic-Landing-Page-Neuvita`
- Viewport-unit semantics: `https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/length`
- Reduced motion: `https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion`
- SolidJS cleanup lifecycle: `https://docs.solidjs.com/reference/lifecycle/on-cleanup`
