const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-typescript.cjs');
const { contactUrl, localMediaUrl } = load('src/lib/publicUrls.ts');

test('contact configuration is deliberately empty until an operational channel is supplied', () => {
  for (const value of [undefined, '', ' ', 'not a URL']) assert.equal(contactUrl(value), '');
});
test('HTTPS bookings and mailto contacts are supported', () => {
  assert.equal(contactUrl(' https://example.com/book '), 'https://example.com/book');
  assert.equal(contactUrl('mailto:team@example.com'), 'mailto:team@example.com');
});
test('unsafe schemes, credentials and malformed contacts are rejected', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,test', 'http://example.com', '//example.com', 'https://user:password@example.com', 'mailto:', 'https://example.com\n']) assert.equal(contactUrl(value), '');
});
test('same-origin media paths preserve path and query and discard fragments', () => {
  assert.equal(localMediaUrl('/media/film.mp4'), '/media/film.mp4');
  assert.equal(localMediaUrl('/media/film.mp4?v=2#t=1'), '/media/film.mp4?v=2');
});
test('remote, protocol-relative and normalized protocol-relative media is not accepted', () => {
  for (const value of [undefined, '', 'film.mp4', 'https://example.com/film.mp4', '//example.com/film.mp4', '/..//example.com/film.mp4', '/\\example.com/film.mp4']) assert.equal(localMediaUrl(value), '');
});
