# v11 — Two branes and the strings between them

## Concept

The page is drawn as a scaled-up version of the logo. The left gutter holds one
membrane (a D2-brane, violet) and the right gutter another (cyan). Open strings
stretch between them through the "bulk", which is where the content column
sits, so the strings pass behind the page. Both gutters compute their halves
of the same strings, so the two halves line up across the page.

The shapes follow the physics, but this is an illustration, not a simulation:

- **Strings end on branes.** Each endpoint pulls its brane into a BIon spike
  (Callan–Maldacena). For a two-dimensional worldvolume the spike is
  logarithmic, `X(r) = q·ln(R/r)`. It is softened inside a small core and
  windowed to zero slope at `spikeRadius`, so it joins the flat sheet smoothly.
  The brane's coordinate grid is drawn on the surface, so its lines are
  dragged into each funnel.
- **Endpoints act as point charges.** Faint equipotential rings surround each
  endpoint, and nearby endpoints merge into peanut-shaped contours.
- **Strings vibrate in standing waves.** The modes are `sin(nπσ)`, which
  vanish at both ends, with frequency rising with `n`. Only the ends of each
  string are visible, so the higher harmonics carry most of the visible motion.
- **The bundle twists.** The endpoints circle slowly on each brane, and the
  far ends are rotated by `twistOffset`. Behind the content the bundle narrows
  to a waist, like the twisted filaments in the logo.
- **Worldvolume ripples.** Three small travelling waves move across each brane.

## Interaction

Moving the mouse across a string plucks it. That string rings in a higher mode
for about a second and a half, then settles back to its resting vibration.
Nothing else reacts to the pointer: there are no cursor halos and no
document-wide tracking. Pointer listeners exist only on the two canvases.
Touch and pen input are ignored, and CSS keeps native scrolling and pinch zoom.

The rules for pause and reduced motion are unchanged:
- Pause freezes the exact pose, including a ringing string.
- Hovering cannot restart a paused animation.
- Reduced motion shows a static frame and disables the control.
- A hidden tab stops rendering, and the animation resumes without jumping
  ahead.

## Rendering and fallback

1. **WebGL (preferred).** The membrane is a 161 × 49 vertex grid displaced in
   the vertex shader. The shader uses the same field as `braneSurface`, with an
   analytic gradient for the normals. Grid lines, Fresnel edge light, spike
   glow and the equipotential rings are drawn per pixel. Strings are soft
   ribbons and endpoints are point sprites, all additively blended.
   - The context is requested with `failIfMajorPerformanceCaveat: true`.
     Software rendering, blocklisted GPUs and similar slow paths therefore
     decline WebGL and use the fallback instead.
   - On context loss the scene hides itself. On restore it rebuilds and
     resumes.
2. **Canvas 2D (fallback).** The CPU projects one 65 × 25 sample grid per
   frame. It draws the same grid lines with gradients that follow the
   lighting, a faint body fill, and the same strings and endpoints. It runs at
   15 fps instead of 24, because it exists for older devices.
3. **Neither available.** The canvases stay hidden and the motion control does
   not appear.

Each canvas reports the renderer it uses in `data-renderer` (`webgl` or `canvas`).

Measured on an M-series Mac in headless Chrome, at 1920 × 1080, over five
seconds of animation:

| Renderer | Script time | Total task time |
|---|---|---|
| WebGL | ~9 ms/s | ~21 ms/s |
| Canvas 2D | ~33 ms/s | ~46 ms/s |

## Layout and resource boundaries

These rules are unchanged from v10:

- Two physically separate canvases occupy only the outer gutters, ending at
  least 18 CSS pixels before the content column.
- Below 1080 CSS pixels, or with less than 24 pixels in either gutter, the
  effect disables itself.
- Device pixel ratio is capped at 1.5, and each backing store at 500,000 pixels.
- Each brane is framed so that its spike tips sit a fixed run before the inner
  edge. Strings and membrane fade out over `innerFadeWidth` before that edge.
- No audio, network request, tracking, new storage or dependency is introduced.

## Files

- `marginGeometry.ts`: layout limits and backing sizes.
- `braneScene.ts`: the pure math. Brane field and gradient, BIon profile,
  endpoints, projection, string curves, modes, traces and pluck hit tests.
- `braneRenderer.ts`: the frame and renderer types, and the brand colors.
- `braneWebGL.ts`: shaders and the WebGL renderer.
- `braneCanvas.ts`: the Canvas 2D fallback.
- `marginAnimator.ts`: lifecycle, measurement, input, frame scheduling and
  renderer choice.
- `AmbientMargins.tsx`: the small Solid integration component (unchanged).

To tune the look, edit `BRANE`, `RIPPLES`, `STRING_MODES` and `PLUCK` in
`braneScene.ts`, plus the shader constants. Keep `braneSurface` and the vertex
shader in step; `tests/brane-scene.test.cjs` checks both.

## Verification

From the site workspace:

```sh
npm test
npm run check:source
npx --no-install tsc -p tests/tsconfig.motion.json
npm run build
```

The optional `tests/margin-browser-smoke.mjs` runs against the live Vite app
and needs Playwright.
