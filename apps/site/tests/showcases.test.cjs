const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-typescript.cjs');
const {
  SHOWCASE_CHAPTERS,
  SHOWCASE_FILTERS,
  CONSTELLATION_NODES,
  CONSTELLATION_LINKS,
  SWAPPABLE_SLOTS,
} = load('src/content/showcases.ts');

const root = path.resolve(__dirname, '..');

test('all showcase image and video assets exist, are unique, and fit strict static-asset budgets', () => {
  const frames = SHOWCASE_CHAPTERS.flatMap((chapter) => chapter.frames);
  assert.equal(SHOWCASE_CHAPTERS.length, 7);
  assert.equal(frames.length, 13);
  const sources = new Set(frames.map((frame) => frame.src));
  assert.equal(sources.size, 13, 'every showcase frame references a distinct asset');

  const cloudflareLimit = 25 * 1024 * 1024;
  let imageCount = 0;
  let videoCount = 0;

  for (const frame of frames) {
    assert.ok(frame.alt.length > 30, `alt text too short for ${frame.id}`);
    assert.ok(frame.caption.length > 30, `caption too short for ${frame.id}`);
    const filePath = path.join(root, 'public', frame.src.slice(1));
    assert.ok(fs.existsSync(filePath), `missing asset ${filePath}`);
    const { size } = fs.statSync(filePath);

    if (frame.kind === 'video') {
      videoCount += 1;
      assert.ok(frame.src.startsWith('/media/') && frame.src.endsWith('.mp4'), frame.src);
      assert.ok(size > 100 * 1024 && size <= cloudflareLimit, `${frame.src}: ${size} bytes`);
      assert.ok(frame.poster && frame.poster.startsWith('/media/') && frame.poster.endsWith('.webp'), `missing poster for ${frame.id}`);
      const posterPath = path.join(root, 'public', frame.poster.slice(1));
      assert.ok(fs.existsSync(posterPath), `missing poster ${posterPath}`);
      const posterSize = fs.statSync(posterPath).size;
      assert.ok(posterSize > 5 * 1024 && posterSize <= 200 * 1024, `${frame.poster}: ${posterSize} bytes`);
    } else {
      imageCount += 1;
      assert.ok(frame.src.startsWith('/visuals/showcases/') && frame.src.endsWith('.webp'), frame.src);
      assert.ok(size > 5 * 1024 && size <= 500 * 1024, `${frame.src}: ${size} bytes`);
    }
  }

  assert.equal(imageCount, 12);
  assert.equal(videoCount, 1);

  const erpIdx = SHOWCASE_CHAPTERS.findIndex((chapter) => chapter.id === 'showcase-erp-3d');
  const crmIdx = SHOWCASE_CHAPTERS.findIndex((chapter) => chapter.id === 'showcase-business');
  assert.ok(erpIdx >= 0 && crmIdx === erpIdx + 1, 'ERP + 3D video showcase sits directly above CRM showcase');
});

test('ecosystem constellation nodes and semantic cross-links resolve to real showcase chapters', () => {
  const chapterIds = new Set(SHOWCASE_CHAPTERS.map((chapter) => chapter.id));
  const nodeIds = new Set(CONSTELLATION_NODES.map((node) => node.id));
  assert.equal(CONSTELLATION_NODES.length, 6);
  for (const node of CONSTELLATION_NODES) {
    assert.ok(chapterIds.has(node.targetId), `missing target chapter ${node.targetId}`);
    for (const neighbor of node.neighbors) {
      assert.ok(nodeIds.has(neighbor), `unknown constellation neighbor ${neighbor}`);
    }
  }
  for (const link of CONSTELLATION_LINKS) {
    assert.ok(nodeIds.has(link.from) && nodeIds.has(link.to), `broken link ${link.id}`);
  }
});

test('showcase filters cover all chapter categories and swappable stack covers all three layers', () => {
  const filterIds = new Set(SHOWCASE_FILTERS.map((item) => item.id));
  assert.ok(filterIds.has('all'));
  for (const chapter of SHOWCASE_CHAPTERS) {
    assert.ok(filterIds.has(chapter.category), `uncovered category ${chapter.category}`);
  }
  assert.deepEqual([...SWAPPABLE_SLOTS.map((slot) => slot.id)], ['model', 'harness', 'storage']);
  for (const slot of SWAPPABLE_SLOTS) {
    assert.ok(slot.options.length >= 3, `slot ${slot.id} should cycle through at least 3 options`);
  }
});

test('Showcases route is wired into router, header, footer, homepage, and sitemap', () => {
  const main = fs.readFileSync(path.join(root, 'src/main.tsx'), 'utf8');
  const header = fs.readFileSync(path.join(root, 'src/components/Header.tsx'), 'utf8');
  const footer = fs.readFileSync(path.join(root, 'src/components/Footer.tsx'), 'utf8');
  const home = fs.readFileSync(path.join(root, 'src/pages/HomePage.tsx'), 'utf8');
  const sitemap = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');

  assert.match(main, /path="\/showcases"\s+component=\{ShowcasesPage\}/);
  assert.match(header, /<A href="\/showcases">Showcases<\/A>/);
  assert.match(footer, /<A href="\/showcases">Showcases<\/A>/);
  assert.match(home, /href="\/showcases"/);
  assert.ok(sitemap.includes('https://branespace.ai/showcases'));
});

test('Showcases page honors dark/light theme parity, reduced motion, inline video controls, native lightbox, and human punctuation', () => {
  const css = fs.readFileSync(path.join(root, 'src/pages/ShowcasesPage.css'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'src/pages/ShowcasesPage.tsx'), 'utf8');
  const lightbox = fs.readFileSync(path.join(root, 'src/components/ShowcaseLightbox.tsx'), 'utf8');
  assert.ok(css.includes(':root[data-theme="light"] .bs-showcases'));
  assert.ok(css.includes(':root[data-theme="light"] .bs-showcase-lightbox .icon-button'));
  assert.ok(css.includes('html[data-motion="paused"]'));
  assert.ok(css.includes('prefers-reduced-motion: no-preference'));
  assert.ok(lightbox.includes('<dialog') && lightbox.includes('dialog.showModal()'));
  assert.ok(lightbox.includes('<video') && lightbox.includes('controls'));

  const inlineVideo = page.match(/<video[\s\S]*?\/>/)?.[0] ?? '';
  for (const attr of ['muted', 'loop', 'playsinline', 'aria-hidden="true"']) {
    assert.ok(inlineVideo.includes(attr), `inline video missing ${attr}`);
  }
  assert.ok(!inlineVideo.includes('controls') && !inlineVideo.includes('autoplay'));
  assert.ok(page.includes('prefers-reduced-motion: reduce'));
  assert.ok(page.includes('IntersectionObserver'));
  assert.ok(page.includes('Pause the showcase video') && page.includes('Play the showcase video'));

  for (const rel of [
    'src/content/showcases.ts',
    'src/pages/ShowcasesPage.tsx',
    'src/components/EcosystemConstellation.tsx',
    'src/components/SwappableStackRibbon.tsx',
    'src/components/ShowcaseLightbox.tsx',
  ]) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!text.includes('\u2014'), `em-dash found in ${rel}`);
  }
});
