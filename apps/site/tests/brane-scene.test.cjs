const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-typescript.cjs');
const geometry = load('src/lib/marginGeometry.ts');
const scene = load('src/lib/braneScene.ts', { require: name => { assert.equal(name, './marginGeometry'); return geometry; } });
const {
  BRANE, TRACE_POINTS, bionProfile, braneAnchors, braneHeight, braneSurface, braneView, projectBrane,
  stringCurve, stringEnd, stringOffset, traceString, createTrace, pointerCrosses,
} = scene;
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the BIon spike is logarithmic, softened at its core and joins the flat brane smoothly', () => {
  const r2 = BRANE.spikeRadius ** 2;
  assert.ok(Number.isFinite(bionProfile(0)) && bionProfile(0) > 0);
  let previous = Infinity;
  for (let i = 0; i <= 40; i++) {
    const value = bionProfile((i / 40) ** 2 * r2 * 0.999);
    assert.ok(value <= previous + 1e-12, 'decreases with distance');
    previous = value;
  }
  assert.equal(bionProfile(r2), 0);
  assert.equal(bionProfile(r2 * 4), 0);
  assert.ok(Math.abs(bionProfile(r2 * 0.9999)) < 1e-6, 'no step at the window edge');
  // Far from the core but inside the window, it follows -½·ln(r²) like a point charge in two dimensions.
  const near = bionProfile(0.01 ** 2 + BRANE.spikeCore), slope = (bionProfile(0.002) - bionProfile(0.004)) / Math.log(2);
  assert.ok(near > 0 && slope > 0.3 && slope < 0.6);
});

test('the analytic gradient matches the height field it differentiates', () => {
  const anchors = braneAnchors(17, -1);
  const out = { height: 0, gy: 0, gz: 0 }, e = 1e-5;
  for (const [y, z] of [[0, 0], [0.4, -0.2], [-1.1, 0.5], [anchors[0].y + 0.05, anchors[0].z - 0.03]]) {
    braneSurface(y, z, 17, anchors, out);
    const gy = (braneHeight(y + e, z, 17, anchors) - braneHeight(y - e, z, 17, anchors)) / (2 * e);
    const gz = (braneHeight(y, z + e, 17, anchors) - braneHeight(y, z - e, 17, anchors)) / (2 * e);
    assert.ok(Math.abs(out.gy - gy) < 1e-4 && Math.abs(out.gz - gz) < 1e-4, `gradient at ${y},${z}`);
    assert.equal(out.height, braneHeight(y, z, 17, anchors));
  }
});

test('the shader repeats the same field: bow, three waves and windowed logarithmic spikes', () => {
  const shader = read('src/lib/braneWebGL.ts');
  assert.match(shader, /float profile = uSpike\.z - 0\.5 \* log\(q \+ uSpike\.y\);/);
  assert.match(shader, /h \+= anchor\.z \* profile \* fall \* fall;/);
  assert.match(shader, /uniform3f\(u\.uSpike \?\? null, BRANE\.spikeRadius \*\* 2, BRANE\.spikeCore \*\* 2, Math\.log\(BRANE\.spikeRadius\)\)/);
  assert.match(read('src/lib/braneScene.ts'), /Math\.log\(BRANE\.spikeRadius\) - 0\.5 \* Math\.log\(q \+ core2\)/);
});

test('string endpoints stay on the brane, twist slowly and stay finite', () => {
  for (const side of [-1, 1]) for (const time of [0, 3.5, 172, 1e5]) {
    const anchors = braneAnchors(time, side);
    assert.equal(anchors.length, BRANE.strings);
    for (const a of anchors) {
      assert.ok((a.y / BRANE.anchorY) ** 2 + (a.z / BRANE.anchorZ) ** 2 <= 1 + 1e-9);
      assert.ok(a.charge > 0 && a.charge <= BRANE.spikeCharge);
      assert.ok(Number.isFinite(braneHeight(a.y, a.z, time, anchors)));
    }
  }
  const a = braneAnchors(10, -1)[0], b = braneAnchors(10 + 1 / 24, -1)[0];
  assert.ok(Math.hypot(a.y - b.y, a.z - b.z) < 0.01, 'one frame barely moves an endpoint');
  assert.notDeepEqual(braneAnchors(0, -1)[0], braneAnchors(0, 1)[0], 'the far ends are rotated');
});

test('the right brane is the exact mirror of the left', () => {
  const left = braneView(240, 900, -1), right = braneView(240, 900, 1);
  for (const [x, y, z] of [[0.2, 0.3, -0.4], [0, -1, 0.5], [0.35, 1.2, 0]]) {
    const l = projectBrane(left, x, y, z), r = projectBrane(right, x, y, z);
    assert.ok(Math.abs(l.x + r.x - 240) < 1e-9 && Math.abs(l.y - r.y) < 1e-9);
  }
});

test('vibration vanishes at both endpoints and stays bounded', () => {
  for (let k = 0; k < BRANE.strings; k++) for (const time of [0, 1.3, 77]) for (const pluck of [0, 1.6]) {
    assert.ok(Math.abs(stringOffset(k, 0, time, pluck, 1)) < 1e-9);
    assert.ok(Math.abs(stringOffset(k, 1, time, pluck, 1)) < 1e-9);
    for (let i = 1; i < 20; i++) assert.ok(Math.abs(stringOffset(k, i / 20, time, pluck, 1)) < 60);
  }
});

test('each string runs from one brane, through the waist, to the other', () => {
  const left = { x: 140, y: 300, dx: 1, dy: 0.1, depth: 0 }, right = { x: 1780, y: 640, dx: -1, dy: -0.05, depth: 0 };
  const at = sigma => stringCurve(left, right, 960, 500, sigma, { x: 0, y: 0, tx: 0, ty: 0 });
  assert.deepEqual([at(0).x, at(0).y], [140, 300]);
  assert.deepEqual([at(1).x, at(1).y], [1780, 640]);
  assert.deepEqual([at(0.5).x, at(0.5).y], [960, 500]);
  const before = at(0.5 - 1e-9), after = at(0.5 + 1e-9);
  assert.ok(Math.abs(before.x - after.x) < 1e-5 && Math.abs(before.y - after.y) < 1e-5);
});

test('each gutter traces only its own half, from the endpoint until it leaves the canvas', () => {
  const view = braneView(260, 1000, -1), anchors = braneAnchors(5, -1);
  const left = stringEnd(view, anchors[0], 5, anchors, 0, { x: 0, y: 0, dx: 0, dy: 0, depth: 0 });
  const right = { x: 1780, y: 520, dx: -1, dy: 0, depth: 0 };
  const trace = traceString(createTrace(), -1, 0, left, right, 960, 500, 0, 260, 1000, 5, 0);
  assert.ok(trace.count > 2 && trace.count <= TRACE_POINTS);
  assert.ok(Math.abs(trace.points[0] - left.x) < 1e-3 && Math.abs(trace.points[1] - left.y) < 1e-3);
  for (let i = 0; i < trace.count; i++) assert.ok(trace.points[i * 3 + 2] >= 0 && trace.points[i * 3 + 2] <= 1);
  assert.ok(trace.points[(trace.count - 1) * 3] > 258, 'continues to the inner edge');
  assert.equal(trace.points[(trace.count - 1) * 3 + 2], 0, 'and fades out before it');
});

test('a mouse crossing a string plucks it; a distant movement does not', () => {
  const trace = createTrace();
  [[100, 300, 1], [150, 302, 1], [200, 304, 1]].forEach((p, i) => trace.points.set(p, i * 3));
  trace.count = 3;
  assert.equal(pointerCrosses(trace, 140, 280, 142, 330), true);
  assert.equal(pointerCrosses(trace, 140, 380, 142, 420), false);
});

test('WebGL is preferred, but slow or missing GPUs get the Canvas 2D renderer', () => {
  const animator = read('src/lib/marginAnimator.ts');
  assert.match(animator, /createWebGLRenderer\(canvas, side, events\) \?\? createCanvasRenderer\(canvas, side\)/);
  assert.match(read('src/lib/braneWebGL.ts'), /failIfMajorPerformanceCaveat: true/);
  assert.match(read('src/lib/braneWebGL.ts'), /webglcontextlost/);
  assert.match(animator, /fallbackFramesPerSecond/);
  for (const file of ['src/lib/braneWebGL.ts', 'src/lib/braneCanvas.ts']) assert.doesNotMatch(read(file), /createRadialGradient|drawHoverAura/);
});
