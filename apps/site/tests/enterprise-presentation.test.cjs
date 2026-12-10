const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/pages/EnterprisePage.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/pages/EnterprisePage.css'), 'utf8');
const ast = ts.createSourceFile('EnterprisePage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function nodes(node, predicate, result = []) {
  if (predicate(node)) result.push(node);
  ts.forEachChild(node, child => { nodes(child, predicate, result); });
  return result;
}

test('enterprise presentation removes descriptive captions, badges and visible addresses', () => {
  for (const stale of ['Enterprise office illustration', 'Founder portrait', 'Founder-led, senior by default.', 'Direct contact', 'No invisible third-party form processor']) {
    assert.ok(!source.includes(stale), stale);
  }
  assert.equal(nodes(ast, n => ts.isJsxOpeningElement(n) && n.tagName.getText(ast) === 'figcaption').length, 0);
  const visibleExpressions = nodes(ast, n => ts.isJsxExpression(n) && !ts.isJsxAttribute(n.parent));
  for (const expression of visibleExpressions) assert.doesNotMatch(expression.getText(ast), /SITE\.enterpriseContactEmail/);
  const visibleText = nodes(ast, ts.isJsxText).map(n => n.text).join(' ');
  assert.doesNotMatch(visibleText, /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/);
  assert.ok(source.includes('SITE.enterpriseContactEmail, {'), 'the draft still uses the configured mailbox');
});

test('procedural detail stays off the landing page; calls and the brochure carry it', () => {
  for (const removed of ['EngagementJourney', 'ENGAGEMENT_MODEL', '<details>', 'What happens next', 'acceptance criteria']) assert.ok(!source.includes(removed), removed);
  assert.doesNotMatch(source, /<table\b|role="table"/);
  assert.doesNotMatch(css, /bs-enterprise-(journey|step|faq|commercial)/);
});

test('a short statement of intent explains why the product around the model matters', () => {
  const vision = source.match(/<section class="bs-enterprise-vision"[\s\S]*?<\/section>/)[0];
  assert.match(vision, /<h2 id="enterprise-vision-title">[^<]+<span>[^<]+<\/span><\/h2>/);
  const paragraphs = [...vision.matchAll(/<p>([^<]+)<\/p>/g)].map(match => match[1]);
  assert.equal(paragraphs.length, 2, 'the reasoning, then the modular architecture in the founder’s own announcement words');
  assert.match(paragraphs[1], /^Everything is a plugin, and branespace itself is an invisible, abstract kernel\. Even the database backend is replaceable\./);
  assert.ok(source.indexOf('bs-enterprise-vision') < source.indexOf('bs-enterprise-platform'), 'follows the hero');
  assert.match(css, /\.bs-enterprise h2 span\s*\{[^}]*color:\s*#c3cadc/, 'the muted second line shared by every heading on the page');
});

test('portrait uses native dimensions without a tall forced crop', () => {
  assert.match(source, /founder-portrait\.webp[\s\S]*?width="1122" height="1402"/);
  assert.match(css, /\.bs-enterprise-founder__image\s*\{[^}]*max-width:\s*480px/);
  assert.match(css, /\.bs-enterprise > section\s*\{[^}]*width:\s*var\(--page\)/);
  const imageRule = css.match(/\.bs-enterprise-founder__image img\s*\{([^}]+)\}/)[1];
  assert.match(imageRule, /height:\s*auto/);
  assert.doesNotMatch(imageRule, /object-fit:\s*cover|height:\s*100%|aspect-ratio/);
});

test('the hero explains the deployment with an on-brand map; photographs support later sections', () => {
  assert.ok(source.includes('<DeploymentMap />'));
  const hero = source.match(/<section class="bs-enterprise-hero"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(hero, /<img\b/);
  assert.ok(source.includes('role="group" aria-label="branespace connects your infrastructure with the AI you choose"'));
  for (const node of ['Identity', 'Databases', 'Compute resources', 'Models', 'Agents', 'Plugins']) assert.ok(source.includes(`title: '${node}'`), node);
  assert.match(source, /label: 'Your infrastructure'[\s\S]*label: 'Your choice of AI'/);
  assert.match(source, /<textPath href="#enterprise-map-ring-top"[^>]*>PERMISSIONS · POLICY · AUDIT<\/textPath>/);
  // Connectors are drawn by the grid itself: no frame, dashes or hand-placed coordinates.
  assert.match(css, /grid-template-areas:\s*"label-infra \. label-ai"\s*"infra hub ai"\s*"partner partner partner"/);
  assert.doesNotMatch(css, /dashed|stroke-dasharray/);
  assert.match(css, /\.bs-enterprise-map\s*\{[^}]*container-type:\s*inline-size/);
  assert.match(css, /@container \(max-width: 519px\)/);
});

test('office and city photographs return at their native, uncropped ratios', () => {
  // The office illustration introduces the services; the skyline sits beside the contact form.
  const services = source.match(/<section class="bs-enterprise-services"[\s\S]*?<\/section>/)[0];
  const contact = source.match(/<section class="bs-enterprise-cta"[\s\S]*?<\/section>/)[0];
  assert.match(services, /class="bs-enterprise-photo" src="\/visuals\/enterprise-office\.webp"[^>]*width="1672" height="941"/);
  assert.match(contact, /class="bs-enterprise-photo" src="\/visuals\/enterprise-city\.webp"[^>]*width="1000" height="666"/);
  const photoRule = css.match(/\.bs-enterprise-photo\s*\{([^}]+)\}/)[1];
  assert.match(photoRule, /height:\s*auto/);
  assert.doesNotMatch(css, /\.bs-enterprise-photo[^{]*\{[^}]*(object-fit|aspect-ratio)/);
  assert.equal([...source.matchAll(/<img class="bs-enterprise-photo"[^>]*\/>/g)].length, 2, 'photographs are plain images, not overlay containers');
  assert.doesNotMatch(source + css, /__image-copy/, 'no text overlaid on photographs');
});

test('sections size to their content rather than to the viewport', () => {
  assert.doesNotMatch(css, /min-block-size:\s*calc\(100s?vh/);
  assert.doesNotMatch(source, /<h[12][^>]*>[^<]*<br \/>/);
});

test('the founder is named, and licensing and pricing are stated once, briefly', () => {
  assert.match(source, /<strong>\{FOUNDER\.name\}<\/strong>/);
  const licensing = source.match(/<section class="bs-enterprise-licensing"[\s\S]*?<\/section>/)[0];
  for (const phrase of ['AGPL-3.0-only', 'Professional services are optional', 'quoted individually', 'separate commercial software terms']) assert.ok(licensing.includes(phrase), phrase);
});

test('outcome-first section sits between platform and services with coexisting plugins and human punctuation', () => {
  const outcome = source.match(/<section class="bs-enterprise-outcome"[\s\S]*?<\/section>/)[0];
  assert.match(outcome, /<h2 id="enterprise-outcome-title">Start with the outcome\. <span>Not the old workflow\.<\/span><\/h2>/);
  assert.ok(source.includes('<OutcomeMap />'));
  assert.ok(outcome.includes('OutcomeMap'));
  assert.ok(source.includes("title: 'Outcome plugin'") && source.includes("title: 'Bridge plugin'"));
  assert.ok(!outcome.includes('\u2014'), 'no em-dash in outcome section');
  assert.ok(source.indexOf('<section class="bs-enterprise-platform"') < source.indexOf('<section class="bs-enterprise-outcome"'));
  assert.ok(source.indexOf('<section class="bs-enterprise-outcome"') < source.indexOf('<section class="bs-enterprise-services"'));
  assert.ok(css.includes(':root[data-theme="light"] .bs-enterprise-outcome-map__card'));
});

test('contact remains explicit about preparing a draft rather than sending it', () => {
  assert.ok(source.includes('href="#contact">Discuss your project'));
  assert.ok(source.includes('Opens your email app. Check the draft and send it when you’re ready.'));
  assert.ok(source.includes('Nothing has been sent yet.'));
  assert.ok(source.includes('placeholder="Your reply address" required'));
  assert.doesNotMatch(source, /fetch\(|localStorage\.|sessionStorage\./);
});
