const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-typescript.cjs');
const { HERO_COPY, SPACE_LABELS, PLUGIN_CATEGORIES } = load('src/content/landing.ts');

test('approved hero paragraph is preserved verbatim', () => {
  assert.equal(HERO_COPY, 'A personal, local-first AI operating space where plugins provide everything from new AI capabilities to complete applications. It is designed to keep your conversations, artifacts, agentic work, databases, and all data connected - even as models, memory systems, agentic harnesses, local or remote computing infrastructure, devices, MCPs, tools, channels, routers, and applications change. Everything is a module plugged into a universal latent space, letting you compose working apps and features alongside the agentic AI conversations. It\'s open to everyone, from hobbyists to large-scale enterprises on private networks that require strong safety measures and a system of permissions.');
});
test('the persistent-space illustration keeps all eight approved labels, split into two layers', () => {
  assert.equal(SPACE_LABELS.length, 8);
  assert.equal(new Set(SPACE_LABELS.map(x => x.id)).size, 8);
  for (const name of ['Conversations', 'Artifacts', 'Agents', 'Devices', 'Memory', 'Models', 'Applications', 'Computer Resources']) assert.ok(SPACE_LABELS.some(x => x.name === name));
  assert.deepEqual([...SPACE_LABELS.filter(x => x.layer === 'persistent').map(x => x.name)].sort(), ['Artifacts', 'Conversations']);
  assert.equal(SPACE_LABELS.filter(x => x.layer === 'capability').length, 6);
  assert.ok(SPACE_LABELS.every(x => x.description.length > 20));
});
test('Computer replaces CRM, while Custom Apps remains a distinct category', () => {
  assert.equal(PLUGIN_CATEGORIES.length, 6);
  assert.equal(PLUGIN_CATEGORIES[0].title, 'Computer');
  assert.ok(!PLUGIN_CATEGORIES.some(x => x.title === 'CRM'));
  assert.ok(PLUGIN_CATEGORIES.some(x => x.id === 'apps' && x.title === 'Custom Apps & DBs'));
});
test('all category illustrations and primary art are present', () => {
  for (const file of [...PLUGIN_CATEGORIES.map(x => x.image + '.webp'), 'film-poster.webp', 'horizon.webp', 'social-preview.jpg', 'enterprise-office.webp', 'founder-portrait.webp', 'enterprise-city.webp']) assert.ok(fs.existsSync(path.join(__dirname, '../public/visuals', file)), file);
});
test('public service content does not publish the private rate or an invented SLA', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/pages/EnterprisePage.tsx'), 'utf8');
  assert.ok(!/€\s*2[,.]?000|2[,.]?000\s*EUR|24\/7|unlimited support/i.test(source));
  assert.ok(source.includes('quoted individually'));
  assert.ok(source.includes('AGPL-3.0-only'));
  assert.ok(source.includes('Opens your email app. Check the draft and send it when you’re ready.'));
  assert.ok(source.includes('Nothing has been sent yet.'));
  const siteConfig = fs.readFileSync(path.join(__dirname, '../src/config/site.ts'), 'utf8');
  assert.ok(siteConfig.includes('mailto:ivans@branespace.ai'));
  assert.ok(siteConfig.includes('enterpriseContactEmail'));
});
