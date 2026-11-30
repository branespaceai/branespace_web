const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-typescript.cjs');
const { HERO_FIELD, WELL_COUNT, driftingWells, displace, fieldGrid, fieldBacking } = load('src/lib/heroField.ts');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const emptyWells = (extra = 0) => Array.from({ length: WELL_COUNT + extra }, () => ({ x: 0, y: 0, pull: 0, radius: 1 }));

test('string ends wander inside the hero and never leave it', () => {
  const wells = emptyWells();
  for (let seconds = 0; seconds < 3600; seconds += 7.3) {
    driftingWells(seconds, 1920, 1000, wells);
    for (const well of wells) {
      assert.ok(well.x > 0 && well.x < 1920 && well.y > 0 && well.y < 1000, `well at ${well.x}, ${well.y}`);
      assert.ok(well.pull > 0 && well.pull < HERO_FIELD.maximumPull);
    }
  }
});

test('the sheet is pulled toward a well but never folds over itself, even where wells and the pointer overlap', () => {
  const point = { x: 0, y: 0, lift: 0 };
  for (const seconds of [0, 41, 333, 1207]) {
    const wells = emptyWells(1);
    driftingWells(seconds, 1920, 1000, wells);
    // Worst case: the pointer sits exactly on a string end.
    Object.assign(wells[WELL_COUNT], { x: wells[0].x, y: wells[0].y, pull: HERO_FIELD.pointer.pull, radius: HERO_FIELD.pointer.radius });
    for (const y of [wells[0].y, wells[0].y + 60, wells[2].y, 500]) {
      let previous = -Infinity;
      for (let x = -40; x <= 1960; x += 2) {
        const moved = displace(x, y, seconds, wells, wells.length, point).x;
        assert.ok(moved > previous, `fold at x=${x}, y=${y}, t=${seconds}`);
        previous = moved;
      }
    }
    for (const x of [wells[0].x, wells[1].x, 960]) {
      let previous = -Infinity;
      for (let y = -40; y <= 1040; y += 2) {
        const moved = displace(x, y, seconds, wells, wells.length, point).y;
        assert.ok(moved > previous, `fold at x=${x}, y=${y}, t=${seconds}`);
        previous = moved;
      }
    }
  }
});

test('a well moves nearby points toward its centre, brightens them, and leaves the far sheet alone', () => {
  const wells = [{ x: 500, y: 400, pull: 0.5, radius: 200 }];
  const point = { x: 0, y: 0, lift: 0 };
  const near = { ...displace(600, 400, 0, wells, 1, point) };
  assert.ok(near.x < 600 && near.x > 500, `near point at ${near.x}`);
  assert.ok(near.lift > 0.5);
  const centre = { ...displace(500, 400, 0, wells, 1, point) };
  assert.ok(Math.hypot(centre.x - 500, centre.y - 400) <= HERO_FIELD.ripple * 1.6 + 0.01);
  assert.equal(centre.lift, 1);
  const far = { ...displace(1800, 900, 0, wells, 1, point) };
  assert.ok(Math.hypot(far.x - 1800, far.y - 900) <= HERO_FIELD.ripple * 1.6 + 0.01);
  assert.ok(far.lift < 0.001);
});

test('the grid covers the hero with a spare cell on every side and is centred', () => {
  for (const [width, height] of [[1080, 700], [1440, 827], [1920, 997], [2560, 1300]]) {
    const grid = fieldGrid(width, height);
    const spanX = (grid.columns - 1) * grid.step, spanY = (grid.rows - 1) * grid.step;
    assert.ok(grid.originX <= -HERO_FIELD.cell / 2 && grid.originX + spanX >= width + HERO_FIELD.cell / 2);
    assert.ok(grid.originY <= -HERO_FIELD.cell / 2 && grid.originY + spanY >= height + HERO_FIELD.cell / 2);
    assert.ok(Math.abs((grid.originX + spanX / 2) - width / 2) < 1e-9);
    assert.equal((grid.columns - 1) % HERO_FIELD.samplesPerCell, 0);
  }
});

test('the backing store stays within its budget at any size and density', () => {
  for (const dpr of [1, 1.25, 2, 3, NaN]) for (const [width, height] of [[1080, 700], [1920, 997], [3840, 2000]]) {
    const backing = fieldBacking(width, height, dpr);
    assert.ok(backing.width >= 1 && backing.height >= 1);
    assert.ok(backing.width * backing.height <= HERO_FIELD.pixels);
    assert.ok(backing.scale <= HERO_FIELD.maximumPixelRatio);
  }
});

test('the hero field shares the page motion preference and only exists where it can be paused', () => {
  const component = read('src/components/HeroField.tsx');
  assert.ok(component.includes('useMotionPreference()'));
  assert.ok(component.includes('enabled: preference.available()'));
  assert.match(component, /<canvas ref=\{canvas\} class="hero-field" width="1" height="1" hidden aria-hidden="true" \/>/);
  const animator = read('src/lib/heroFieldAnimator.ts');
  assert.match(animator, /host\.addEventListener\('pointermove'/);
  assert.doesNotMatch(animator, /window\.addEventListener\('pointermove'|document\.addEventListener\('pointermove'|setInterval|setTimeout/);
  assert.ok(animator.includes('!motion.paused && !motion.reduced'));
  assert.ok(animator.includes('onScreen'));
  assert.match(read('src/pages/HomePage.tsx'), /<HeroField host=\{\(\) => hero\} \/>/);
  const css = read('src/pages/HomePage.css');
  assert.match(css, /\.hero-field \{[^}]*pointer-events: none/);
  assert.match(css, /\.hero-field \{[^}]*z-index: -1/);
});
