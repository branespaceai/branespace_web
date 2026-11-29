const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-typescript.cjs');
const { STORY_STEPS, STORY_TILES, STORY_LABELS } = load('src/content/landing.ts');
const {
  STORY_CHAPTERS, TILE_IDS, AI_TILES, SOFTWARE_TILES, WIDGET_TILES, STORY_PROFILES,
  stageLayout, tanglePaths, spaceLinks, runsOn, tileWorld,
} = load('src/lib/storyStage.ts');

const overlap = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
const inside = (inner, outer) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

test('copy and geometry describe the same chapters and the same twelve tiles', () => {
  assert.deepEqual([...STORY_STEPS].map(step => step.id), [...STORY_CHAPTERS]);
  assert.deepEqual([...STORY_TILES].map(tile => tile.id), [...TILE_IDS]);
  assert.equal(SOFTWARE_TILES.length, 6);
  assert.equal(AI_TILES.length, 6);
  for (const profile of STORY_PROFILES) assert.ok(STORY_LABELS.profiles[profile], profile);
});

for (const compact of [false, true]) {
  const name = compact ? 'compact' : 'wide';
  test(`${name}: every chapter places all twelve tiles inside the stage`, () => {
    for (const chapter of STORY_CHAPTERS) {
      const layout = stageLayout(chapter, compact);
      const stage = { x: 0, y: 0, w: 100, h: layout.height };
      assert.deepEqual(Object.keys(layout.tiles).sort(), [...TILE_IDS].sort(), chapter);
      for (const id of TILE_IDS) assert.ok(inside(layout.tiles[id], stage), `${chapter}: ${id}`);
      assert.ok(inside(layout.space, stage), `${chapter}: space`);
    }
  });

  test(`${name}: tiles never overlap, and from the second chapter on they sit inside the one space`, () => {
    for (const chapter of STORY_CHAPTERS) {
      const layout = stageLayout(chapter, compact);
      for (let i = 0; i < TILE_IDS.length; i++) for (let j = i + 1; j < TILE_IDS.length; j++) {
        assert.ok(!overlap(layout.tiles[TILE_IDS[i]], layout.tiles[TILE_IDS[j]]), `${chapter}: ${TILE_IDS[i]} and ${TILE_IDS[j]}`);
      }
      if (chapter === 'worlds') continue;
      for (const id of TILE_IDS) {
        assert.equal(layout.tiles[id].r, 0, `${chapter}: ${id} is straight`);
        assert.ok(inside(layout.tiles[id], layout.space), `${chapter}: ${id} is in the space`);
      }
    }
  });

  test(`${name}: the stage keeps one height, so switching chapters never moves the page`, () => {
    assert.equal(new Set(STORY_CHAPTERS.map(chapter => stageLayout(chapter, compact).height)).size, 1);
  });

  test(`${name}: the two worlds start apart`, () => {
    const { tiles } = stageLayout('worlds', compact);
    const axis = compact ? 'y' : 'x', size = compact ? 'h' : 'w';
    const softwareEnd = Math.max(...SOFTWARE_TILES.map(id => tiles[id][axis] + tiles[id][size]));
    const aiStart = Math.min(...AI_TILES.map(id => tiles[id][axis]));
    assert.ok(aiStart - softwareEnd >= 8, `gap ${aiStart - softwareEnd}`);
  });

  test(`${name}: the controls and the kernel line stay clear of the tiles`, () => {
    const modular = stageLayout('modular', compact), compose = stageLayout('compose', compact);
    for (const id of TILE_IDS) {
      assert.ok(!overlap(modular.tiles[id], modular.profiles), `profiles over ${id}`);
      assert.ok(!overlap(compose.tiles[id], compose.prompt), `prompt over ${id}`);
      const tile = modular.tiles[id];
      assert.ok(tile.y + tile.h < modular.kernel.y || tile.y > modular.kernel.y, `kernel line through ${id}`);
    }
    for (const id of AI_TILES) assert.ok(modular.tiles[id].y < modular.kernel.y, `${id} above the kernel`);
    for (const id of SOFTWARE_TILES) assert.ok(modular.tiles[id].y > modular.kernel.y, `${id} below the kernel`);
  });

  test(`${name}: links and attempted integrations are drawn inside the stage`, () => {
    const height = stageLayout('space', compact).height;
    const links = spaceLinks(compact);
    assert.equal(links.length, 7);
    for (const link of links) {
      assert.ok(link.x1 === link.x2 || link.y1 === link.y2);
      assert.ok(Math.min(link.x1, link.x2) > 0 && Math.max(link.x1, link.x2) < 100 && Math.max(link.y1, link.y2) < height);
    }
    const paths = tanglePaths(compact);
    assert.equal(paths.length, 6);
    for (const path of paths) assert.match(path, /^M[\d.]+ [\d.]+C[\d. -]+$/);
  });
}

test('modes follow the chapter: slots for the stack, components for the contributing applications', () => {
  const modular = stageLayout('modular').tiles, compose = stageLayout('compose').tiles;
  for (const id of AI_TILES) assert.equal(modular[id].mode, 'slot');
  for (const id of SOFTWARE_TILES) assert.equal(modular[id].mode, 'mini');
  for (const id of TILE_IDS) assert.equal(compose[id].mode, WIDGET_TILES.includes(id) ? 'widget' : 'mini');
  assert.ok(WIDGET_TILES.some(id => tileWorld(id) === 'software') && WIDGET_TILES.some(id => tileWorld(id) === 'ai'));
});

test('a profile sets where every part of the stack runs; the combined profile mixes both', () => {
  for (const id of AI_TILES) {
    assert.equal(runsOn('local', id), 'local');
    assert.equal(runsOn('remote', id), 'remote');
  }
  assert.deepEqual([...new Set(AI_TILES.map(id => runsOn('combined', id)))].sort(), ['local', 'remote']);
});
