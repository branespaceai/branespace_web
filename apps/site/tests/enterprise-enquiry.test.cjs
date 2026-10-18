const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-typescript.cjs');
const { createEnterpriseEnquiry } = load('src/lib/enterpriseEnquiry.ts');
const recipient = 'ivans@branespace.ai';
const details = {
  name: 'Alex', company: 'Example', email: 'alex@example.com',
  challenge: 'Connect our existing systems.', environment: 'An on-premises deployment.',
};

test('the contact action still prepares a draft addressed to the configured mailbox', () => {
  const draft = createEnterpriseEnquiry(recipient, details);
  const url = new URL(draft.href);
  assert.equal(url.protocol, 'mailto:');
  assert.equal(url.pathname, recipient);
  assert.equal(url.searchParams.get('subject'), 'Enterprise enquiry - Example');
  assert.equal(url.searchParams.get('body'), draft.body);
  for (const value of Object.values(details)) assert.ok(draft.body.includes(value));
});

test('punctuation, Unicode and multiline text cannot add mailto parameters', () => {
  const input = { ...details, name: 'Zoë', company: 'Research & Design', challenge: 'Line one\n50% efficiency? &cc=other@example.net\nŽluťoučký' };
  const draft = createEnterpriseEnquiry(recipient, input);
  const url = new URL(draft.href);
  assert.deepEqual([...url.searchParams.keys()], ['subject', 'body']);
  assert.ok(url.searchParams.get('body').includes(input.challenge));
  assert.ok(url.searchParams.get('body').includes(input.name));
});

test('single-line mail fields strip control characters rather than adding headers', () => {
  const draft = createEnterpriseEnquiry(recipient, { ...details, company: 'Example\r\nBcc: someone', name: 'Alex\tR.' });
  assert.doesNotMatch(draft.subject, /[\r\n\t]/);
  assert.ok(draft.body.startsWith('Name: Alex R.\n'));
  const url = new URL(draft.href);
  assert.equal(url.searchParams.has('bcc'), false);
});

test('empty optional fields are represented clearly without undefined values', () => {
  const draft = createEnterpriseEnquiry(recipient, { ...details, company: '  ', environment: ' ' });
  assert.equal(draft.subject, 'Enterprise enquiry - Alex');
  assert.ok(draft.body.includes('Company: -'));
  assert.ok(draft.body.endsWith('Current environment / constraints:\n-'));
  assert.doesNotMatch(draft.href, /undefined|null/);
});

test('invalid or multi-recipient contact configuration is rejected', () => {
  for (const value of ['', 'not-an-address', 'a@example.com?cc=b@example.com', 'a@example.com,b@example.com', 'a@example.com\r\nBcc:b@example.com', 'a%0Ab@example.com']) {
    assert.throws(() => createEnterpriseEnquiry(value, details), /Invalid enterprise contact/);
  }
});
