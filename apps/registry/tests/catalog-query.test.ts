import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogSearch, hasCatalogFilters, readCatalogQuery } from '../src/lib/catalog-query.ts';

test('shared catalog links restore search, category, execution mode and page', () => {
  const query = readCatalogQuery('?q=local+models&category=AI+%26+Models&trust=backend-only&sort=name&page=2');
  assert.deepEqual(query, { q: 'local models', category: 'AI & Models', trust: 'backend-only', sort: 'name', page: 2, pageSize: 12 });
  assert.deepEqual(readCatalogQuery(catalogSearch(query)), query);
});

test('search text is encoded as data and cannot introduce a different filter', () => {
  const text = 'memory & verification=official #? / 日本語';
  const query = readCatalogQuery(catalogSearch({ q: text }));
  assert.equal(query.q, text);
  assert.equal(query.verification, undefined);
  assert.equal(query.sort, 'featured');
});

test('invalid and repeated URL values do not create unsupported API queries', () => {
  for (const page of ['0', '-1', '1.5', 'NaN', 'Infinity', '9007199254740992']) {
    assert.equal(readCatalogQuery(`?page=${page}`).page, 1);
  }
  assert.equal(readCatalogQuery('?page=999999').page, 10000);
  assert.deepEqual(readCatalogQuery('?trust=admin&verification=trusted&sort=popular&featured=maybe&pageSize=900&script=alert'), { page: 1, pageSize: 12, sort: 'featured' });
  assert.equal(readCatalogQuery('?q=first&q=second').q, 'first');
});

test('clear filters removes every active constraint and returns to page one', () => {
  const filtered = readCatalogQuery('?q=memory&category=Memory&publisher=example&trust=sandbox-only&verification=community&featured=false&page=5&sort=updated');
  assert.equal(hasCatalogFilters(filtered), true);
  const clear = { page: 1, pageSize: 12, sort: 'featured' as const };
  assert.equal(catalogSearch(clear), '');
  assert.equal(hasCatalogFilters(readCatalogQuery(catalogSearch(clear))), false);
});

test('false featured state survives a shared URL and is considered an active filter', () => {
  const query = readCatalogQuery('?featured=false&verification=unverified&publisher=research');
  assert.equal(query.featured, false);
  assert.equal(hasCatalogFilters(query), true);
  assert.deepEqual(readCatalogQuery(catalogSearch(query)), query);
});

test('whitespace-only searches do not become active filters', () => {
  assert.equal(hasCatalogFilters(readCatalogQuery('?q=+++&category=+&publisher=')), false);
  assert.equal(catalogSearch({ q: '  ', page: 1, sort: 'featured' }), '');
});
