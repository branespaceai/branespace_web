const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-typescript.cjs');
const { SPACE_LABELS } = load('src/content/landing.ts');
const { STACK, SLOTS, project, paintOrder, viewBox, labelPosition } = load('src/lib/spaceStack.ts');

test('every label has a slot on the right layer', () => {
  for (const label of SPACE_LABELS) {
    assert.ok(SLOTS[label.id], label.id);
    assert.equal(SLOTS[label.id].layer, label.layer, label.id);
  }
  assert.equal(Object.keys(SLOTS).length, SPACE_LABELS.length);
});

test('capability tiles sit above the kernel, which sits above the foundation, and never overlap', () => {
  const tiles = Object.values(SLOTS).filter(slot => slot.layer === 'capability').map(slot => slot.box);
  for (const t of tiles) assert.ok(t.z0 > STACK.kernel.z1 && STACK.kernel.z0 > STACK.base.z1);
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
    const a = tiles[i], b = tiles[j];
    assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `tiles ${i} and ${j} overlap`);
  }
  for (const slot of Object.values(SLOTS)) {
    assert.ok(slot.box.x0 >= STACK.base.x0 && slot.box.x1 <= STACK.base.x1 && slot.box.y0 >= STACK.base.y0 && slot.box.y1 <= STACK.base.y1);
  }
});

test('tiles are painted back to front', () => {
  const depth = id => SLOTS[id].box.x0 + SLOTS[id].box.y0;
  const order = paintOrder();
  assert.equal(order.length, 6);
  for (let i = 1; i < order.length; i++) assert.ok(depth(order[i - 1]) <= depth(order[i]));
});

test('labels stay inside the illustration, and a lifted capability label moves up with its tile', () => {
  const box = viewBox();
  for (const label of SPACE_LABELS) for (const lifted of [false, true]) {
    const { x, y } = labelPosition(label.id, lifted, box);
    assert.ok(x > 0 && x < 100 && y > 0 && y < 100, `${label.id} ${lifted}`);
  }
  const rest = labelPosition('models', false, box), up = labelPosition('models', true, box);
  assert.ok(Math.abs(rest.x - up.x) < 1e-9 && up.y < rest.y);
  assert.deepEqual(labelPosition('conversations', true, box), labelPosition('conversations', false, box), 'the foundation never lifts');
});

test('the projection is a standard 2:1 dimetric view', () => {
  // Spread: the module runs in its own VM context, so its arrays have a different prototype.
  assert.deepEqual([...project(0, 0, 0)], [0, 0]);
  assert.deepEqual([...project(1, 0, 0)], [STACK.unit, STACK.unit / 2]);
  assert.deepEqual([...project(0, 1, 0)], [-STACK.unit, STACK.unit / 2]);
  assert.deepEqual([...project(0, 0, 1)], [0, -STACK.unit]);
});
