# Enterprise page refinement — v3

> Historical v3 notes. The current v4 founder width, viewport rhythm and
> label cleanup are documented in `TYPOGRAPHY_REFINEMENT.md`.

8 September 2026 · R&D handoff · based on `branespace-site-spatial-redesign-v2.zip`

This is the updated **site workspace**, normally `apps/site` inside the existing
public-web monorepo. It is not a standalone replacement for that monorepo.
No live deployment or remote repository was changed.

## What changed

The office image is now unobstructed, with no descriptive caption or contact
badge. The explicit email address is no longer rendered anywhere in the
Enterprise page's text, placeholders or form messages. Accessible image
alternatives remain in place.

The four-row working-process layout has become an ordered, four-stage card
sequence: Understand, Scope, Build, Continue. It uses four columns on wide
screens, two on intermediate screens and one on phones. Its connecting line
is decorative; the semantic reading order remains an ordered list.

The founder portrait is displayed in full at its original 1122:1402 ratio,
without a forced tall crop. The desktop width is capped at 320 px (about 400 px
high), with a 256 px cap at narrow widths. The image now accompanies a shorter,
first-person introduction. Its redundant caption and repeat-message cards
have been removed. The office image likewise retains its natural 1672:941 ratio.

The page now flows from the introduction to services, the working process,
the founder, commercial boundaries, licensing and contact. Copy has been
simplified without removing the distinction between reserved capacity and
engineering effort, individually quoted work, or optional services and separate
commercial software rights.

The hero and founder calls to action lead to `#contact`. The enquiry form has a
more coherent field layout, explicit optional fields and unobtrusive guidance.
Required name, email and challenge fields use native browser validation.

## Contact behavior — unchanged delivery mechanism

The configured mailbox remains in the contact URL and email-draft destination,
not in visible copy. Generic **Write directly** links preserve the configured
`VITE_BRANESPACE_ENTERPRISE_CONTACT_URL` override.

The form **prepares an email draft** in the visitor's email application. It does
not send a message, call a Worker endpoint, submit to an email service, or store
form contents. The visible note and draft status make this explicit. Data is
only sent when the visitor sends the email themselves.

Draft construction is isolated in `src/lib/enterpriseEnquiry.ts` so it can be
tested without invoking a mail handler. Subject/body values are URL encoded;
single-line fields discard control characters; recipient query/header injection
is rejected. A failed draft preparation displays a generic direct-contact fallback,
without exposing the mailbox in the text. No new backend, third-party integration
or dependency was introduced.

## Scope and files

Application changes:

- `src/pages/EnterprisePage.tsx`
- `src/pages/EnterprisePage.css`
- `src/lib/enterpriseEnquiry.ts` (new, dependency-free draft composition)

Focused regression coverage:

- `tests/enterprise-enquiry.test.cjs` (new)
- `tests/enterprise-presentation.test.cjs` (new)
- `tests/enterprise-browser-smoke.mjs` (new, optional real-runtime check)
- `tests/landing-content.test.cjs` (updated assertions for intentionally changed copy)

`REDESIGN.md` points to this handoff as the latest update. A misleading
“self-contained” comment in `.env.example` was corrected; configuration values
were not changed.

The homepage, shared brand mark, header/footer, existing configuration values,
package versions, routing, video component, Get Started page, images and hosting
configuration are unchanged from v2. The supplied photographs were neither
regenerated nor re-encoded for this revision.

## Merge and verify

Commit or back up your working tree first. Merge the ZIP's workspace contents
into the existing `apps/site`, preserving any edits made after v2. A companion
patch against a clean v2 is also supplied. There are no deleted assets or new
runtime dependencies in this update.

From the monorepo root:

```sh
npm run test --workspace=@branespace/site
npm run check:source --workspace=@branespace/site
npm run build --workspace=@branespace/site
```

Then use the existing dev command:

```sh
npm run dev --workspace=@branespace/site
```

With Playwright and Chromium available in the developer environment, run the
optional focused browser smoke from the site workspace against the real app:

```sh
BRANESPACE_SITE_TEST_URL=http://127.0.0.1:5177 node tests/enterprise-browser-smoke.mjs
```

`BRANESPACE_CHROMIUM_EXECUTABLE` can point to an installed Chromium binary. The
script does not open the email handler or send an enquiry. The pre-existing
`tests/browser-smoke.mjs` remains available for broader cross-route checks.

## Verification performed for this revision

- `npm test`: **19 passing tests**, including the existing content/URL tests,
  new presentation regressions and mail-draft composition tests.
- `npm run check:source`: **21 TypeScript/TSX files passed syntax diagnostics**.
  This is not semantic typechecking or Solid's JSX compilation.
- CSS parsing, optional browser-script syntax and package-hygiene checks passed.
- **10 Chromium static-layout checks** at widths 320, 390, 520, 640, 768, 900,
  1024, 1280, 1440 and 1920 px. The source-derived layouts contained no horizontal
  overflow, displayed both images at their natural ratios, bounded the portrait
  size, and had one H1, one main landmark, four process cards, no image captions,
  and no visible email address. Desktop, mobile, founder, process and contact
  layouts were visually inspected.

The accompanying screenshots are rendered from the source JSX/CSS using a
private static-layout harness. They are layout evidence, **not execution of the
real SolidJS runtime**. The harness is not shipped as an application dependency.

`npm run build` was attempted and stopped at missing parent
`tsconfig.base.json`, `packages/brand/tsconfig.json` and `vite/client`.
The archive still depends on the original monorepo and its installed toolchain.
Network access here could not resolve the npm registry, so missing dependencies
could not be retrieved. The full monorepo build, actual SolidJS runtime,
real mail-handler behavior and deployed Cloudflare behavior remain unverified.
Those limitations do not prove the absence of further integration errors.

No production/release qualification was performed. No live message was sent.
