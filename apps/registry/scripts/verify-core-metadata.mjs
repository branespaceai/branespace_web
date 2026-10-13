import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const registryRoot = resolve(new URL('..', import.meta.url).pathname);
const repositoryRoot = resolve(registryRoot, '../..');
async function loadModules() {
  if (!process.argv.includes('--source')) {
    return Promise.all([
      import('../dist/branespace_official_registry/index.js'),
      import('../../../out/registry-contracts/src/protocol.js'),
      import('../../../out/registry-contracts/src/seed.js'),
    ]);
  }
  const { createServer } = await import('vite');
  const cacheDir = await mkdtemp(resolve(tmpdir(), 'registry-source-check-'));
  const server = await createServer({
    root: repositoryRoot, configFile: false, cacheDir,
    server: { middlewareMode: true, hmr: false, watch: null },
    ssr: { noExternal: ['@branespace/registry-contracts'] },
  });
  try {
    return await Promise.all([
      server.ssrLoadModule('/apps/registry/src/worker/index.ts'),
      server.ssrLoadModule('/packages/registry-contracts/src/protocol.ts'),
      server.ssrLoadModule('/packages/registry-contracts/src/seed.ts'),
    ]);
  } finally {
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
}
const [workerModule, protocol, { SEED_PLUGINS }] = await loadModules();
const worker = workerModule.default;

const OFFICIAL_ID = 'ai.branespace.registry.official';
const OFFICIAL_NAME = 'Official branespace Registry';
const OFFICIAL_ORIGIN = 'https://registry.branespace.ai';
const SUMMARY_FIELDS = [
  'categories',
  'compatibility',
  'currentVersion',
  'displayName',
  'documentationUrl',
  'featured',
  'iconUrl',
  'id',
  'licenseSpdx',
  'official',
  'publisher',
  'releaseChannel',
  'slug',
  'sourceRepositoryUrl',
  'summary',
  'tags',
  'trustMode',
  'updatedAt',
  'verification',
].sort();
const DETAIL_ONLY_FIELDS = [
  'contributions',
  'dependencies',
  'description',
  'permissions',
  'readmeUrl',
  'screenshots',
  'versions',
];

const context = {
  waitUntil() {},
};
const assets = {
  async fetch() {
    return new Response('not found', { status: 404 });
  },
};

function staticEnv(overrides = {}) {
  return {
    ASSETS: assets,
    REGISTRY_DATA_SOURCE: 'static',
    REGISTRY_ID: OFFICIAL_ID,
    REGISTRY_NAME: OFFICIAL_NAME,
    REGISTRY_ORIGIN: OFFICIAL_ORIGIN,
    ...overrides,
  };
}

async function fetchJson(path, env = staticEnv()) {
  const response = await worker.fetch(new Request(`${OFFICIAL_ORIGIN}${path}`), env, context);
  return { response, body: await response.json() };
}

async function fetchResponse(path, env = staticEnv()) {
  return worker.fetch(new Request(`${OFFICIAL_ORIGIN}${path}`), env, context);
}

const discoveryResult = await fetchJson('/.well-known/branespace-registry.json');
assert.equal(discoveryResult.response.status, 200);
const discovery = discoveryResult.body;
assert.equal(discovery.origin, OFFICIAL_ORIGIN);
assert.equal(discovery.apiBaseUrl, `${OFFICIAL_ORIGIN}/api/registry/v1`);
assert.equal(discovery.catalogSnapshotUrl, `${OFFICIAL_ORIGIN}/api/registry/v1/catalog/snapshot`);
assert.equal(discovery.id, OFFICIAL_ID);
assert.equal(discovery.anonymousAccess, true);
assert.deepEqual(discovery.capabilities, [
  'search',
  'packages',
  'release-descriptors',
  'publishers',
  'categories',
]);
assert.equal(discovery.publicKeys.length, 1);
const encodedKey = discovery.publicKeys[0].publicKey;
const decodedKey = Buffer.from(encodedKey, 'base64url');
assert.equal(decodedKey.toString('base64url'), encodedKey);
const fingerprint = `sha256:${createHash('sha256').update(decodedKey).digest('hex')}`;
assert.equal(fingerprint, 'sha256:1e6d91cd6eda062439b41d80820c25bdf00f12cc242e37096d3f084afbc0acaa');
const identityEnvelope = {
  anonymous_access: true,
  api_base_url: `${OFFICIAL_ORIGIN}/api/registry/v1`,
  base_url: OFFICIAL_ORIGIN,
  protocol: 'ai.branespace.registry',
  protocol_version: '1.0',
  registry_id: OFFICIAL_ID,
  trusted_keys: [
    {
      algorithm: 'ed25519',
      fingerprint,
      key_id: discovery.publicKeys[0].id,
      status: discovery.publicKeys[0].status,
    },
  ],
};
const identityDigest = `sha256:${createHash('sha256').update(JSON.stringify(identityEnvelope)).digest('hex')}`;
assert.equal(identityDigest, 'sha256:49ce498ed8bc7845fce2ec817e2060176e81137fb5375130db33d9221269e210');

assert.throws(
  () => protocol.buildDiscoveryDocument(`${OFFICIAL_ORIGIN}/`, OFFICIAL_ID, OFFICIAL_NAME),
  /canonical origin/u,
);
assert.throws(
  () => protocol.buildDiscoveryDocument(OFFICIAL_ORIGIN, 'Official Registry', OFFICIAL_NAME),
  /canonical registry identifier/u,
);
assert.throws(
  () => protocol.buildDiscoveryDocument(OFFICIAL_ORIGIN, OFFICIAL_ID, `Unsafe\u202eName`),
  /canonical safe text/u,
);
assert.throws(
  () => protocol.buildDiscoveryDocument(OFFICIAL_ORIGIN, 'a'.repeat(256), OFFICIAL_NAME),
  /bounded to 255 bytes/u,
);
assert.throws(
  () => protocol.buildDiscoveryDocument(OFFICIAL_ORIGIN, OFFICIAL_ID, 'ą'.repeat(65)),
  /bounded to 128 UTF-8 bytes/u,
);
assert.throws(
  () => protocol.validateRegistryCapabilities(['search', 'search']),
  /canonical and unique/u,
);
assert.throws(
  () => protocol.validateRegistryCapabilities(Array.from({ length: 65 }, (_, index) => `capability-${index}`)),
  /too many capabilities/u,
);
assert.throws(
  () => protocol.validateRegistryCapabilities(['Invalid']),
  /canonical and unique/u,
);
assert.throws(
  () => protocol.validateRegistryPublicKeys([
    {
      id: 'bad key id',
      algorithm: 'ed25519',
      publicKey: encodedKey,
      status: 'prototype-placeholder',
    },
  ]),
  /canonical and unique/u,
);
assert.throws(
  () => protocol.validateRegistryPublicKeys(Array.from({ length: 17 }, (_, index) => ({
    id: `prototype-${index}`,
    algorithm: 'ed25519',
    publicKey: encodedKey,
    status: 'prototype-placeholder',
  }))),
  /too many public keys/u,
);
assert.throws(
  () => protocol.validateRegistryPublicKeys([
    {
      id: 'active-short',
      algorithm: 'ed25519',
      publicKey: Buffer.alloc(31).toString('base64url'),
      status: 'active',
    },
  ]),
  /exactly 32 bytes/u,
);
assert.throws(
  () => protocol.validateRegistryPublicKeys([
    {
      id: 'padded',
      algorithm: 'ed25519',
      publicKey: `${encodedKey}=`,
      status: 'prototype-placeholder',
    },
  ]),
  /canonical unpadded base64url/u,
);

const catalogResult = await fetchJson('/api/registry/v1/plugins?page=1&pageSize=12');
assert.equal(catalogResult.response.status, 200);
assert.ok(catalogResult.body.items.length > 0);
for (const item of catalogResult.body.items) {
  assert.deepEqual(Object.keys(item).sort(), SUMMARY_FIELDS);
  for (const field of DETAIL_ONLY_FIELDS) assert.equal(field in item, false);
}
const boundedPageResult = await fetchJson('/api/registry/v1/plugins?page=10001&pageSize=12');
assert.equal(boundedPageResult.response.status, 200);
assert.equal(boundedPageResult.body.page, 10_000);

const healthResult = await fetchJson('/api/registry/v1/health');
assert.equal(healthResult.response.status, 200);
assert.equal(healthResult.response.headers.get('cache-control'), 'no-store');
assert.deepEqual(Object.keys(healthResult.body).sort(), [
  'acquisitionAvailable',
  'catalogMetadata',
  'registryId',
  'status',
  'timestamp',
]);

const installResult = await fetchJson('/api/registry/v1/plugins/com.example.simple-crm/install-intent');
assert.equal(installResult.response.status, 501);
assert.equal(installResult.body.error.code, 'plugin_acquisition_unavailable');

const originalConsoleError = console.error;
console.error = () => {};
try {
  const invalidIdentity = await fetchJson(
    '/.well-known/branespace-registry.json',
    staticEnv({ REGISTRY_ID: 'Invalid Registry Id' }),
  );
  assert.equal(invalidIdentity.response.status, 500);
  assert.deepEqual(invalidIdentity.body, {
    error: {
      code: 'internal_error',
      message: 'The registry encountered an unexpected error.',
    },
  });
  const invalidOrigin = await fetchJson(
    '/.well-known/branespace-registry.json',
    staticEnv({ REGISTRY_ORIGIN: `${OFFICIAL_ORIGIN}/registry` }),
  );
  assert.equal(invalidOrigin.response.status, 500);
  const missingOrigin = await fetchJson(
    '/.well-known/branespace-registry.json',
    staticEnv({ REGISTRY_ORIGIN: undefined }),
  );
  assert.equal(missingOrigin.response.status, 500);
  const invalidHealthIdentity = await fetchJson(
    '/api/registry/v1/health',
    staticEnv({ REGISTRY_ID: 'Invalid Registry Id' }),
  );
  assert.equal(invalidHealthIdentity.response.status, 500);
  assert.equal(invalidHealthIdentity.response.headers.get('cache-control'), 'no-store');
  assert.equal(JSON.stringify(invalidHealthIdentity.body).includes('Invalid Registry Id'), false);
} finally {
  console.error = originalConsoleError;
}

const failingDatabase = {
  prepare() {
    return {
      bind() { return this; },
      async first() { throw new Error('PRIVATE_DATABASE_DETAIL'); },
      async all() { throw new Error('PRIVATE_DATABASE_DETAIL'); },
      async run() { throw new Error('PRIVATE_DATABASE_DETAIL'); },
    };
  },
};
const degradedHealth = await fetchJson(
  '/api/registry/v1/health',
  staticEnv({ REGISTRY_DATA_SOURCE: 'd1', REGISTRY_DB: failingDatabase }),
);
assert.equal(degradedHealth.response.status, 200);
assert.equal(degradedHealth.response.headers.get('cache-control'), 'no-store');
assert.equal(degradedHealth.body.status, 'degraded');
assert.equal(JSON.stringify(degradedHealth.body).includes('PRIVATE_DATABASE_DETAIL'), false);

const schemaSource = await readFile(
  resolve(repositoryRoot, 'packages/registry-contracts/schemas/registry-discovery.schema.json'),
  'utf8',
);
const schemaPublic = await readFile(resolve(registryRoot, 'public/schemas/registry-discovery.schema.json'), 'utf8');
const schemaBuilt = await readFile(resolve(registryRoot, 'dist/client/schemas/registry-discovery.schema.json'), 'utf8');
assert.equal(schemaPublic, schemaSource);
assert.equal(schemaBuilt, schemaSource);
JSON.parse(schemaSource);
const disabledIntent = JSON.parse(await readFile(resolve(registryRoot, 'examples/install-intent.json'), 'utf8'));
assert.deepEqual(Object.keys(disabledIntent), ['error']);
assert.equal(disabledIntent.error.code, 'plugin_acquisition_unavailable');
const installIntentSchemaSource = JSON.parse(await readFile(
  resolve(repositoryRoot, 'packages/registry-contracts/schemas/install-intent.schema.json'),
  'utf8',
));
const installIntentSchemaPublic = JSON.parse(await readFile(
  resolve(registryRoot, 'public/schemas/install-intent.schema.json'),
  'utf8',
));
const installIntentSchemaBuilt = JSON.parse(await readFile(
  resolve(registryRoot, 'dist/client/schemas/install-intent.schema.json'),
  'utf8',
));
assert.deepEqual(installIntentSchemaPublic, installIntentSchemaSource);
assert.deepEqual(installIntentSchemaBuilt, installIntentSchemaSource);
assert.equal(installIntentSchemaSource.deprecated, true);
assert.match(installIntentSchemaSource.$comment, /NON-ADMITTED DRAFT ONLY/u);
const getStartedSource = await readFile(resolve(registryRoot, 'src/pages/GetStartedPage.tsx'), 'utf8');
for (const executablePlaceholder of [/curl\s/iu, /\birm\b/iu, /\biex\b/iu, /docker\s+run/iu, /:latest\b/iu]) {
  assert.doesNotMatch(getStartedSource, executablePlaceholder);
}
assert.match(getStartedSource, /Installation commands are intentionally withheld/u);

const seed = SEED_PLUGINS[0];
const publishedVersion = seed.versions[0];
const unpublishedVersion = {
  ...publishedVersion,
  version: '9.9.9-hidden',
  status: 'quarantined',
  artifactSha256: 'f'.repeat(64),
  manifestSha256: 'e'.repeat(64),
};

const syntheticPublicPlugins = protocol.projectPublicPluginDetails([{
  ...seed,
  versions: [...seed.versions, unpublishedVersion],
}, {
  ...seed,
  id: 'ai.branespace.hidden-current',
  slug: 'hidden-current',
  currentVersion: unpublishedVersion.version,
  versions: [unpublishedVersion],
}]);
assert.equal(syntheticPublicPlugins.length, 1);
const projectedStaticDetail = syntheticPublicPlugins[0];
assert.deepEqual(
  projectedStaticDetail.versions.map((version) => version.version),
  seed.versions.filter((version) => version.status === 'published').map((version) => version.version),
);
assert.equal(projectedStaticDetail.versions.some((version) => version.version === unpublishedVersion.version), false);
const projectedStaticSummary = protocol.projectPublicPluginSummary(projectedStaticDetail);
assert.deepEqual(Object.keys(projectedStaticSummary).sort(), SUMMARY_FIELDS);
for (const field of DETAIL_ONLY_FIELDS) assert.equal(field in projectedStaticSummary, false);
assert.equal(protocol.sanitizeExternalHttpsUrl('javascript:alert(1)'), undefined);
assert.equal(protocol.sanitizeExternalHttpsUrl('data:text/html,unsafe'), undefined);
assert.equal(protocol.sanitizeExternalHttpsUrl('https://user:secret@example.com/source'), undefined);
assert.equal(protocol.sanitizeSameOriginAssetPath('https://tracker.example/icon.svg'), undefined);
assert.equal(protocol.sanitizeSameOriginAssetPath('//tracker.example/icon.svg'), undefined);
assert.equal(protocol.sanitizeSameOriginAssetPath('/icons/plugin.svg?tracker=1'), undefined);
assert.equal(protocol.sanitizeSameOriginAssetPath('/icons/../secrets.svg'), undefined);
const sanitizedOptionalUrls = protocol.projectPublicPluginDetails([{
  ...seed,
  publisher: {
    ...seed.publisher,
    websiteUrl: 'javascript:alert(1)',
    sourceProfileUrl: 'https://user:secret@example.com/profile',
  },
  sourceRepositoryUrl: 'javascript:alert(1)',
  documentationUrl: 'data:text/html,unsafe',
  screenshots: ['https://tracker.example/screenshot.png', '/screenshots/../secret.png'],
}]);
assert.equal(sanitizedOptionalUrls.length, 1);
assert.equal('sourceRepositoryUrl' in sanitizedOptionalUrls[0], false);
assert.equal('documentationUrl' in sanitizedOptionalUrls[0], false);
assert.equal('websiteUrl' in sanitizedOptionalUrls[0].publisher, false);
assert.equal('sourceProfileUrl' in sanitizedOptionalUrls[0].publisher, false);
assert.deepEqual(sanitizedOptionalUrls[0].screenshots, []);
assert.deepEqual(protocol.projectPublicPluginDetails([{
  ...seed,
  iconUrl: 'https://tracker.example/icon.svg',
}]), []);

const staticVersionPath = `/api/registry/v1/plugins/${encodeURIComponent(seed.id)}/versions/${encodeURIComponent(publishedVersion.version)}`;
const staticDescriptorResult = await fetchJson(staticVersionPath);
assert.equal(staticDescriptorResult.response.status, 200);
const staticManifestResponse = await fetchResponse(`${staticVersionPath}/manifest`);
assert.equal(staticManifestResponse.status, 200);
const staticManifestBytes = Buffer.from(await staticManifestResponse.arrayBuffer());
assert.equal(
  createHash('sha256').update(staticManifestBytes).digest('hex'),
  staticDescriptorResult.body.manifestSha256,
);

const storedManifestContent = `${JSON.stringify({
  $schema: 'https://branespace.ai/schemas/plugin-manifest.schema.json',
  manifestVersion: '1.0',
  id: seed.id,
  name: seed.displayName,
  version: publishedVersion.version,
  publisher: seed.publisher.id,
  license: seed.licenseSpdx,
  trust: seed.trustMode,
  summary: seed.summary,
  compatibility: publishedVersion.compatibility,
  permissions: seed.permissions.map((permission) => permission.id),
  dependencies: seed.dependencies,
}, null, 2)}\n`;
const storedManifestSha256 = createHash('sha256').update(storedManifestContent).digest('hex');
const misassociatedManifestContent = storedManifestContent.replace(
  `"id": "${seed.id}"`,
  '"id": "ai.branespace.wrong-coordinate"',
);
const misassociatedManifestSha256 = createHash('sha256').update(misassociatedManifestContent).digest('hex');
const pluginRow = {
  id: seed.id,
  slug: seed.slug,
  display_name: seed.displayName,
  summary: seed.summary,
  description: seed.description,
  publisher_id: seed.publisher.id,
  publisher_slug: seed.publisher.slug,
  publisher_display_name: seed.publisher.displayName,
  publisher_description: seed.publisher.description,
  publisher_verification: seed.publisher.verification,
  publisher_website_url: seed.publisher.websiteUrl ?? null,
  publisher_source_profile_url: seed.publisher.sourceProfileUrl ?? null,
  current_version: seed.currentVersion,
  release_channel: seed.releaseChannel,
  trust_mode: seed.trustMode,
  verification: seed.verification,
  tags_json: JSON.stringify(seed.tags),
  icon_url: seed.iconUrl,
  license_spdx: seed.licenseSpdx,
  source_repository_url: seed.sourceRepositoryUrl ?? null,
  documentation_url: seed.documentationUrl ?? null,
  compatibility_json: JSON.stringify(seed.compatibility),
  screenshots_json: JSON.stringify(seed.screenshots),
  updated_at: seed.updatedAt,
  featured: seed.featured ? 1 : 0,
  official: seed.official ? 1 : 0,
};

function versionRow(version) {
  return {
    version: version.version,
    channel: version.channel,
    published_at: version.publishedAt,
    changelog: version.changelog,
    artifact_sha256: version.artifactSha256,
    artifact_size_bytes: version.artifactSizeBytes,
    manifest_sha256: version.version === publishedVersion.version
      ? storedManifestSha256
      : version.manifestSha256,
    signature_status: version.signatureStatus,
    compatibility_json: JSON.stringify(version.compatibility),
    status: version.status,
  };
}

const REQUIRED_READ_TABLES = [
  'registry_metadata',
  'publishers',
  'plugins',
  'plugin_versions',
  'categories',
  'plugin_categories',
  'plugin_permissions',
  'plugin_contributions',
  'plugin_dependencies',
];

function assertPublishedCurrentJoin(query) {
  assert.match(query, /current_release\.version = p\.current_version/u);
  assert.match(query, /current_release\.channel = p\.release_channel/u);
  assert.match(query, /current_release\.status = 'published'/u);
}

function pluginRowFor(database) {
  if (database.changedListing) {
    return { ...pluginRow, description: 'New owner description after another import.' };
  }
  if (database.unsafeIcon) {
    return { ...pluginRow, icon_url: 'https://tracker.example/icon.svg' };
  }
  if (database.unsafeOptionalUrls) {
    return {
      ...pluginRow,
      publisher_website_url: 'javascript:alert(1)',
      publisher_source_profile_url: 'https://user:secret@example.com/profile',
      source_repository_url: 'javascript:alert(1)',
      documentation_url: 'data:text/html,unsafe',
      screenshots_json: JSON.stringify(['https://tracker.example/screenshot.png', '/safe/../secret.png']),
    };
  }
  return pluginRow;
}

class AdversarialD1Statement {
  #values = [];

  constructor(database, query) {
    this.database = database;
    this.query = query.replace(/\s+/gu, ' ').trim();
  }

  bind(...values) {
    this.#values = values;
    return this;
  }

  async first() {
    if (this.query.includes("FROM registry_metadata WHERE key = 'catalog_revision'")) {
      return { value: 'fixture-revision' };
    }
    if (this.query.includes("FROM registry_metadata WHERE key = 'catalog_mode'")) {
      return this.database.developmentOnly ? { value: 'local-development-v1' } : null;
    }
    if (this.query.includes('SELECT COUNT(*) AS count')) {
      assertPublishedCurrentJoin(this.query);
      return { count: this.database.inconsistentCurrent ? 0 : 1 };
    }
    if (this.query.includes('release.manifest_json')) {
      assertPublishedCurrentJoin(this.query);
      const requestedVersion = this.#values[2];
      if (this.database.inconsistentCurrent || requestedVersion !== publishedVersion.version) return null;
      if (this.database.largeManifest) {
        const content = JSON.stringify({ ...JSON.parse(storedManifestContent), declarations: 'x'.repeat(80_000) });
        return { plugin_id: seed.id, version: publishedVersion.version, manifest_json: content,
          manifest_sha256: createHash('sha256').update(content).digest('hex') };
      }
      if (this.database.misassociatedManifest) {
        return {
          plugin_id: seed.id,
          version: publishedVersion.version,
          manifest_json: misassociatedManifestContent,
          manifest_sha256: misassociatedManifestSha256,
        };
      }
      return {
        plugin_id: seed.id,
        version: publishedVersion.version,
        manifest_json: this.database.tamperedManifest ? `${storedManifestContent} ` : storedManifestContent,
        manifest_sha256: storedManifestSha256,
      };
    }
    if (this.query.includes('FROM plugin_versions pv')) {
      assertPublishedCurrentJoin(this.query);
      assert.match(this.query, /pv\.status = 'published'/u);
      assert.match(this.query, /p\.status = 'published'/u);
      const requestedHash = this.#values[0];
      return !this.database.inconsistentCurrent && requestedHash === publishedVersion.artifactSha256
        ? {
            artifact_r2_key: `packages/${requestedHash}.bspkg`,
            artifact_size_bytes: publishedVersion.artifactSizeBytes + this.database.artifactSizeDelta,
          }
        : null;
    }
    if (this.query.includes('WHERE (p.id = ? OR p.slug = ?)')) {
      assertPublishedCurrentJoin(this.query);
      return this.database.inconsistentCurrent ? null : pluginRowFor(this.database);
    }
    throw new Error(`Unexpected D1 first query: ${this.query}`);
  }

  async all() {
    if (this.query.includes('FROM sqlite_master')) {
      const tables = REQUIRED_READ_TABLES
        .filter((name) => name !== this.database.missingReadTable)
        .map((name) => ({ name }));
      return { success: true, results: [...tables, { name: 'd1_migrations' }] };
    }
    if (this.query.includes('SELECT p.*') && this.query.includes('LIMIT ? OFFSET ?')) {
      assertPublishedCurrentJoin(this.query);
      return { success: true, results: this.database.inconsistentCurrent ? [] : [pluginRowFor(this.database)] };
    }
    if (this.query.includes('SELECT c.name FROM categories')) {
      return { success: true, results: seed.categories.map((name) => ({ name })) };
    }
    if (this.query.includes('COUNT(p.id) AS plugin_count')) {
      return {
        success: true,
        results: seed.categories.map((name, index) => ({
          id: `category-${index}`,
          name,
          description: '',
          plugin_count: 1,
        })),
      };
    }
    if (this.query.includes('FROM plugin_permissions')) {
      return {
        success: true,
        results: seed.permissions.map((item) => ({
          permission_id: item.id,
          title: item.title,
          description: item.description,
          risk: item.risk,
        })),
      };
    }
    if (this.query.includes('FROM plugin_contributions')) {
      return {
        success: true,
        results: seed.contributions.map((item) => ({
          kind: item.kind,
          contribution_count: item.count,
          label: item.label,
        })),
      };
    }
    if (this.query.includes('FROM plugin_dependencies')) {
      return {
        success: true,
        results: seed.dependencies.map((item) => ({
          dependency_plugin_id: item.pluginId,
          version_range: item.versionRange,
          optional: item.optional ? 1 : 0,
        })),
      };
    }
    if (this.query.includes('FROM plugin_versions')) {
      assert.match(this.query, /status = 'published'/u);
      return { success: true, results: [versionRow(publishedVersion)] };
    }
    throw new Error(`Unexpected D1 all query: ${this.query}`);
  }

  async run() {
    throw new Error('The read-only compatibility test does not admit D1 writes.');
  }
}

class AdversarialD1 {
  constructor({
    changedListing = false,
    largeManifest = false,
    developmentOnly = false,
    artifactSizeDelta = 0,
    inconsistentCurrent = false,
    misassociatedManifest = false,
    missingReadTable,
    tamperedManifest = false,
    unsafeIcon = false,
    unsafeOptionalUrls = false,
  } = {}) {
    this.changedListing = changedListing;
    this.largeManifest = largeManifest;
    this.developmentOnly = developmentOnly;
    this.artifactSizeDelta = artifactSizeDelta;
    this.inconsistentCurrent = inconsistentCurrent;
    this.misassociatedManifest = misassociatedManifest;
    this.missingReadTable = missingReadTable;
    this.tamperedManifest = tamperedManifest;
    this.unsafeIcon = unsafeIcon;
    this.unsafeOptionalUrls = unsafeOptionalUrls;
  }

  prepare(query) {
    return new AdversarialD1Statement(this, query);
  }
}

function d1Env(options = {}) {
  return staticEnv({ REGISTRY_DATA_SOURCE: 'd1', REGISTRY_DB: new AdversarialD1(options) });
}

const detailResult = await fetchJson(`/api/registry/v1/plugins/${encodeURIComponent(seed.id)}`, d1Env());
assert.equal(detailResult.response.status, 200);
assert.deepEqual(detailResult.body.versions.map((version) => version.version), [publishedVersion.version]);

const versionsResult = await fetchJson(`/api/registry/v1/plugins/${encodeURIComponent(seed.id)}/versions`, d1Env());
assert.equal(versionsResult.response.status, 200);
assert.deepEqual(versionsResult.body.items.map((version) => version.version), [publishedVersion.version]);

const snapshotResult = await fetchJson('/api/registry/v1/catalog/snapshot', d1Env());
assert.equal(snapshotResult.response.status, 200);
assert.deepEqual(snapshotResult.body.plugins[0].versions.map((version) => version.version), [publishedVersion.version]);
assert.match(snapshotResult.body.revision, /^[a-f0-9]{64}$/u);
const repeatedSnapshot = await fetchJson('/api/registry/v1/catalog/snapshot', d1Env());
assert.equal(repeatedSnapshot.body.revision, snapshotResult.body.revision);
const changedSnapshot = await fetchJson('/api/registry/v1/catalog/snapshot', d1Env({ changedListing: true }));
assert.equal(changedSnapshot.response.status, 200);
assert.notEqual(changedSnapshot.body.revision, snapshotResult.body.revision,
  'The full snapshot changes even when the stored last-import revision is unchanged.');


const hiddenVersionPath = `/api/registry/v1/plugins/${encodeURIComponent(seed.id)}/versions/${encodeURIComponent(unpublishedVersion.version)}`;
const hiddenDescriptor = await fetchJson(hiddenVersionPath, d1Env());
assert.equal(hiddenDescriptor.response.status, 404);
const hiddenManifest = await fetchJson(`${hiddenVersionPath}/manifest`, d1Env());
assert.equal(hiddenManifest.response.status, 404);
const hiddenArtifact = await fetchJson(`/api/registry/v1/artifacts/${unpublishedVersion.artifactSha256}`, d1Env());
assert.equal(hiddenArtifact.response.status, 404);

const publishedDescriptor = await fetchJson(staticVersionPath, d1Env());
assert.equal(publishedDescriptor.response.status, 200);
assert.equal(publishedDescriptor.body.manifestSha256, storedManifestSha256);
const storedManifestResponse = await fetchResponse(`${staticVersionPath}/manifest`, d1Env());
assert.equal(storedManifestResponse.status, 200);
const servedStoredManifest = await storedManifestResponse.text();
assert.equal(servedStoredManifest, storedManifestContent);
assert.equal(
  createHash('sha256').update(servedStoredManifest).digest('hex'),
  publishedDescriptor.body.manifestSha256,
);

const fixtureArtifactBytes = await readFile(
  resolve(registryRoot, 'public/packages', `${publishedVersion.artifactSha256}.bspkg`),
);
function r2ArtifactEnv(bytes, httpMetadata = {}, databaseOptions = {}) {
  return {
    ...d1Env(databaseOptions),
    PLUGIN_PACKAGES: {
      async get() {
        return {
          body: new Response(bytes).body,
          size: bytes.byteLength,
          httpEtag: 'untrusted-object-etag',
          httpMetadata,
        };
      },
    },
  };
}

const artifactResponse = await fetchResponse(
  `/api/registry/v1/artifacts/${publishedVersion.artifactSha256}`,
  r2ArtifactEnv(fixtureArtifactBytes, {
    contentType: 'text/html',
    contentDisposition: 'inline',
    cacheControl: 'no-store',
  }),
);
assert.equal(artifactResponse.status, 200);
assert.equal(artifactResponse.headers.get('content-type'), 'application/vnd.branespace.plugin+zip');
assert.equal(
  artifactResponse.headers.get('content-disposition'),
  `attachment; filename="${publishedVersion.artifactSha256}.bspkg"`,
);
assert.equal(artifactResponse.headers.get('cache-control'), 'public, max-age=31536000, immutable');
assert.equal(artifactResponse.headers.get('x-content-type-options'), 'nosniff');
const servedArtifactBytes = Buffer.from(await artifactResponse.arrayBuffer());
assert.deepEqual(servedArtifactBytes, fixtureArtifactBytes);

const tamperedArtifactBytes = Buffer.from(fixtureArtifactBytes);
tamperedArtifactBytes[0] ^= 0xff;
const tamperedArtifact = await fetchJson(
  `/api/registry/v1/artifacts/${publishedVersion.artifactSha256}`,
  r2ArtifactEnv(tamperedArtifactBytes),
);
assert.equal(tamperedArtifact.response.status, 502);
assert.equal(tamperedArtifact.body.error.code, 'artifact_integrity_failure');

const mismatchedArtifactSize = await fetchJson(
  `/api/registry/v1/artifacts/${publishedVersion.artifactSha256}`,
  r2ArtifactEnv(fixtureArtifactBytes, {}, { artifactSizeDelta: 1 }),
);
assert.equal(mismatchedArtifactSize.response.status, 502);
assert.equal(mismatchedArtifactSize.body.error.code, 'artifact_integrity_failure');

const spaFallbackArtifact = await fetchJson(
  `/api/registry/v1/artifacts/${publishedVersion.artifactSha256}`,
  {
    ...d1Env(),
    ASSETS: {
      async fetch() {
        return new Response('<!doctype html><title>SPA fallback</title>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      },
    },
  },
);
assert.equal(spaFallbackArtifact.response.status, 502);
assert.equal(spaFallbackArtifact.body.error.code, 'artifact_integrity_failure');

const inconsistentEnv = d1Env({ inconsistentCurrent: true });
const inconsistentList = await fetchJson('/api/registry/v1/plugins', inconsistentEnv);
assert.equal(inconsistentList.response.status, 200);
assert.equal(inconsistentList.body.total, 0);
assert.deepEqual(inconsistentList.body.items, []);
const inconsistentDetail = await fetchJson(`/api/registry/v1/plugins/${encodeURIComponent(seed.id)}`, inconsistentEnv);
assert.equal(inconsistentDetail.response.status, 404);
const inconsistentSnapshot = await fetchJson('/api/registry/v1/catalog/snapshot', inconsistentEnv);
assert.equal(inconsistentSnapshot.response.status, 200);
assert.deepEqual(inconsistentSnapshot.body.plugins, []);
const inconsistentManifest = await fetchJson(`${staticVersionPath}/manifest`, inconsistentEnv);
assert.equal(inconsistentManifest.response.status, 404);
const inconsistentArtifact = await fetchJson(`/api/registry/v1/artifacts/${publishedVersion.artifactSha256}`, inconsistentEnv);
assert.equal(inconsistentArtifact.response.status, 404);

const partialSchemaHealth = await fetchJson(
  '/api/registry/v1/health',
  d1Env({ missingReadTable: 'plugin_dependencies' }),
);
assert.equal(partialSchemaHealth.response.status, 200);
assert.equal(partialSchemaHealth.body.status, 'degraded');
assert.equal(partialSchemaHealth.body.catalogMetadata, 'unavailable');

const sanitizedD1Detail = await fetchJson(
  `/api/registry/v1/plugins/${encodeURIComponent(seed.id)}`,
  d1Env({ unsafeOptionalUrls: true }),
);
assert.equal(sanitizedD1Detail.response.status, 200);
assert.equal('sourceRepositoryUrl' in sanitizedD1Detail.body, false);
assert.equal('documentationUrl' in sanitizedD1Detail.body, false);
assert.equal('websiteUrl' in sanitizedD1Detail.body.publisher, false);
assert.equal('sourceProfileUrl' in sanitizedD1Detail.body.publisher, false);
assert.deepEqual(sanitizedD1Detail.body.screenshots, []);

console.error = () => {};
try {
  const corruptManifest = await fetchJson(
    `${staticVersionPath}/manifest`,
    d1Env({ tamperedManifest: true }),
  );
  assert.equal(corruptManifest.response.status, 500);
  assert.deepEqual(corruptManifest.body, {
    error: {
      code: 'internal_error',
      message: 'The registry encountered an unexpected error.',
    },
  });
  const wrongManifestCoordinate = await fetchJson(
    `${staticVersionPath}/manifest`,
    d1Env({ misassociatedManifest: true }),
  );
  assert.equal(wrongManifestCoordinate.response.status, 500);
  assert.equal(wrongManifestCoordinate.body.error.code, 'internal_error');
  const unsafeRequiredIcon = await fetchJson(
    `/api/registry/v1/plugins/${encodeURIComponent(seed.id)}`,
    d1Env({ unsafeIcon: true }),
  );
  assert.equal(unsafeRequiredIcon.response.status, 500);
  assert.equal(unsafeRequiredIcon.body.error.code, 'internal_error');
} finally {
  console.error = originalConsoleError;
}

console.log('registry discovery, public URL policy, exact catalog projection, health redaction, release isolation, artifact binding, and manifest integrity verified');

// An imported working-tree catalog cannot be accidentally served as production.
const originalError = console.error;
console.error = () => {};
try {
  const forbidden = await fetchJson('/api/registry/v1/plugins', d1Env({ developmentOnly: true }));
  assert.equal(forbidden.response.status, 500);
  const degraded = await fetchJson('/api/registry/v1/health', d1Env({ developmentOnly: true }));
  assert.equal(degraded.body.catalogMetadata, 'unavailable');
  const allowed = await worker.fetch(new Request('http://127.0.0.1:5189/api/registry/v1/plugins'), {
    ...d1Env({ developmentOnly: true }), REGISTRY_ID: 'ai.branespace.registry.localdev',
  }, context);
  assert.equal(allowed.status, 200);
} finally {
  console.error = originalError;
}
console.log('non-publishable catalog isolation verified');

const largeManifestResponse = await fetchResponse(`${staticVersionPath}/manifest`, d1Env({ largeManifest: true }));
assert.equal(largeManifestResponse.status, 200);
assert.ok((await largeManifestResponse.text()).length > 65_536);
console.log('Core-sized manifests remain inspectable');

const canonicalAssets = {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/index.html') return Response.redirect('https://registry.branespace.ai/', 308);
    assert.equal(path, '/');
    return new Response('<html><head><title>Registry</title></head><body>app</body></html>', {
      headers: { 'content-type': 'text/html' },
    });
  },
};
for (const slug of [seed.slug, 'missing-plugin']) {
  const navigation = await fetchResponse(`/plugins/${slug}`, staticEnv({ ASSETS: canonicalAssets }));
  assert.equal(navigation.status, 200);
  assert.equal(navigation.headers.has('location'), false);
}
console.log('bookmarked detail navigation preserves the requested URL');
