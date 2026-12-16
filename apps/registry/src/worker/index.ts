import { dispatchNotifications } from '../contributors/notifications/delivery';
import {
  buildDiscoveryDocument,
  buildReleaseDescriptor,
  canonicalRegistryOrigin,
  validateRegistryId,
  validateRegistryName,
} from '@branespace/registry-contracts';
import type {
  PluginListQuery,
  PublisherVerification,
  TrustMode,
} from '@branespace/registry-contracts';
import type { RegistryEnv, WorkerExecutionContextLike } from './env';
import { apiError, json, noContent, parsePositiveInt, withPublicCache } from './http';
import { RegistryRepository } from './repository';
import { HF5_CORE_VERSION } from './compatibility';
import { compatiblePage } from './core-browse';
import type { PublishedManifest } from './repository';
import { pluginSeo, publisherSeo, serveSpaWithSeo } from './seo';
import { accountRoutes } from '../identity/routes';
import { publicationRoutes } from './publication';
import {
  tufResponse,
  head,
  objectBytes,
  parseMetadata,
  metadataSet,
  type Role,
} from './publication_store';
import { renewMetadata } from './renewal';
import { contributorRoutes, resumeValidation } from '../contributors/intake/routes';

function effectiveOrigin(request: Request, env: RegistryEnv): string {
  const requestUrl = new URL(request.url);
  const configuredOrigin =
    env.REGISTRY_ORIGIN === undefined ? undefined : canonicalRegistryOrigin(env.REGISTRY_ORIGIN);
  if (['localhost', '127.0.0.1', '[::1]'].includes(requestUrl.hostname)) {
    return canonicalRegistryOrigin(requestUrl.origin);
  }
  if (configuredOrigin === undefined) {
    throw new Error('REGISTRY_ORIGIN must be configured outside local development.');
  }
  return configuredOrigin;
}

function effectiveRegistryIdentity(env: RegistryEnv): { id: string; name: string } {
  if (env.REGISTRY_ID === undefined || env.REGISTRY_NAME === undefined) {
    throw new Error('REGISTRY_ID and REGISTRY_NAME must be configured.');
  }
  return {
    id: validateRegistryId(env.REGISTRY_ID),
    name: validateRegistryName(env.REGISTRY_NAME),
  };
}

function repositoryMode(env: RegistryEnv): 'd1' | 'static' {
  return env.REGISTRY_DATA_SOURCE?.toLowerCase() === 'static' ? 'static' : 'd1';
}

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function pluginQuery(url: URL): PluginListQuery {
  const trust = url.searchParams.get('trust') as TrustMode | null;
  const verification = url.searchParams.get('verification') as PublisherVerification | null;
  const featuredValue = url.searchParams.get('featured');
  return {
    ...(url.searchParams.get('q') ? { q: url.searchParams.get('q') ?? undefined } : {}),
    ...(url.searchParams.get('category')
      ? { category: url.searchParams.get('category') ?? undefined }
      : {}),
    ...(url.searchParams.get('publisher')
      ? { publisher: url.searchParams.get('publisher') ?? undefined }
      : {}),
    ...(trust ? { trust } : {}),
    ...(verification ? { verification } : {}),
    ...(featuredValue === 'true'
      ? { featured: true }
      : featuredValue === 'false'
        ? { featured: false }
        : {}),
    page: parsePositiveInt(url.searchParams.get('page'), 1, 10_000),
    pageSize: parsePositiveInt(url.searchParams.get('pageSize'), 12, 50),
    sort: (url.searchParams.get('sort') as PluginListQuery['sort']) ?? 'featured',
  };
}

const MAX_PUBLIC_ARTIFACT_BYTES = 67_108_864;

async function verifiedArtifactBytes(
  stream: ReadableStream<Uint8Array>,
  expectedSha256: string,
  declaredSize?: number,
): Promise<Uint8Array | undefined> {
  if (
    declaredSize !== undefined &&
    (!Number.isSafeInteger(declaredSize) ||
      declaredSize < 1 ||
      declaredSize > MAX_PUBLIC_ARTIFACT_BYTES)
  ) {
    return undefined;
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    total += result.value.byteLength;
    if (total > MAX_PUBLIC_ARTIFACT_BYTES) {
      await reader.cancel().catch(() => undefined);
      return undefined;
    }
    chunks.push(result.value);
  }
  if (total < 1 || (declaredSize !== undefined && total !== declaredSize)) return undefined;

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return digest === expectedSha256 ? bytes : undefined;
}

function verifiedArtifactResponse(request: Request, sha256: string, bytes: Uint8Array): Response {
  const headers = new Headers({
    'access-control-allow-origin': '*',
    'content-type': 'application/vnd.branespace.plugin+zip',
    'content-length': String(bytes.byteLength),
    'content-disposition': `attachment; filename="${sha256}.bspkg"`,
    'cache-control': 'public, max-age=31536000, immutable',
    etag: `"sha256:${sha256}"`,
    'x-content-type-options': 'nosniff',
  });
  return new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers });
}

async function serveArtifact(
  request: Request,
  env: RegistryEnv,
  repository: RegistryRepository,
  sha256: string,
): Promise<Response> {
  if (!/^[a-f0-9]{64}$/i.test(sha256)) {
    return apiError(400, 'invalid_artifact_hash', 'The artifact SHA-256 is invalid.');
  }

  const artifact = await repository.findPublishedArtifact(sha256);
  if (!artifact) return apiError(404, 'artifact_not_found', 'No release references this artifact.');

  const object = await env.PLUGIN_PACKAGES?.get(artifact.key);
  if (object?.body) {
    const bytes =
      object.size === artifact.sizeBytes
        ? await verifiedArtifactBytes(object.body, sha256, artifact.sizeBytes)
        : undefined;
    return bytes
      ? verifiedArtifactResponse(request, sha256, bytes)
      : apiError(
          502,
          'artifact_integrity_failure',
          'The stored package failed its public integrity check.',
        );
  }

  // Bundled packages are also available as static assets.
  const fallbackUrl = new URL(`/packages/${sha256}.bspkg`, request.url);
  const fallback = await env.ASSETS.fetch(new Request(fallbackUrl, { method: 'GET' }));
  if (!fallback.ok) {
    return apiError(
      404,
      'artifact_storage_miss',
      'The registry could not find the package for this release.',
    );
  }
  const fallbackLength = fallback.headers.get('content-length');
  if (fallbackLength !== null && Number(fallbackLength) !== artifact.sizeBytes) {
    return apiError(
      502,
      'artifact_integrity_failure',
      'The stored package failed its public integrity check.',
    );
  }
  const bytes = fallback.body
    ? await verifiedArtifactBytes(fallback.body, sha256, artifact.sizeBytes)
    : undefined;
  return bytes
    ? verifiedArtifactResponse(request, sha256, bytes)
    : apiError(
        502,
        'artifact_integrity_failure',
        'The stored package failed its public integrity check.',
      );
}

async function servePublishedManifest(
  request: Request,
  manifest: PublishedManifest,
): Promise<Response> {
  const bytes = new TextEncoder().encode(manifest.content);
  if (
    bytes.byteLength < 1 ||
    bytes.byteLength > 262_144 ||
    !/^[a-f0-9]{64}$/u.test(manifest.sha256)
  ) {
    throw new Error('Stored release manifest is outside the supported integrity envelope.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifest.content);
  } catch {
    throw new Error('Stored release manifest is not valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Stored release manifest must be a JSON object.');
  }
  const coordinate = parsed as Record<string, unknown>;
  if (coordinate.id !== manifest.pluginId || coordinate.version !== manifest.version) {
    throw new Error('Stored release manifest coordinate does not match its release row.');
  }
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  if (digest !== manifest.sha256) {
    throw new Error('Stored release manifest digest does not match its bytes.');
  }
  return new Response(request.method === 'HEAD' ? null : bytes, {
    status: 200,
    headers: {
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
      'content-length': String(bytes.byteLength),
      'content-type': 'application/json; charset=utf-8',
      etag: `"sha256:${manifest.sha256}"`,
      'x-content-type-options': 'nosniff',
    },
  });
}

async function handleApi(request: Request, env: RegistryEnv): Promise<Response | undefined> {
  const url = new URL(request.url);
  const origin = effectiveOrigin(request, env);
  const registryIdentity = effectiveRegistryIdentity(env);
  const repository = new RegistryRepository(
    env.REGISTRY_DB,
    repositoryMode(env),
    env.REGISTRY_ID === 'ai.branespace.registry.localdev' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
  );

  if (request.method === 'OPTIONS') return noContent({ 'access-control-allow-origin': '*' });
  if (!['GET', 'HEAD'].includes(request.method)) {
    if (url.pathname.startsWith('/api/publisher/')) {
      return apiError(
        501,
        'publisher_api_not_implemented',
        'Use the contributor portal at /publish to submit a plugin.',
      );
    }
    return apiError(405, 'method_not_allowed', 'This endpoint is read-only.');
  }

  if (url.pathname === '/.well-known/branespace-registry.json') {
    const document = buildDiscoveryDocument(origin, registryIdentity.id, registryIdentity.name);
    if (env.REGISTRY_TUF_ROOT_SHA256) {
      const current = await head(env);
      if (current.root_sha256) {
        const root = parseMetadata(await objectBytes(env, current.root_sha256, 65536), 'root');
        const keyid = root.signed.roles!.root.keyids[0]!;
        const publicHex = root.signed.keys![keyid]!.keyval.public;
        document.publicKeys = [
          {
            id: keyid,
            algorithm: 'ed25519',
            status: 'active',
            publicKey: btoa(
              String.fromCharCode(...publicHex.match(/../g)!.map((value) => parseInt(value, 16))),
            )
              .replaceAll('+', '-')
              .replaceAll('/', '_')
              .replace(/=+$/, ''),
          },
        ];
        document.capabilities = [...document.capabilities, 'authenticated-packages'];
      }
    }
    return withPublicCache(json(document), 300);
  }

  if (url.pathname === '/api/registry/v1/health') {
    const health = await repository.health();
    let acquisitionAvailable = false;
    if (env.REGISTRY_TUF_ROOT_SHA256) {
      try {
        const current = await head(env);
        if (current.generation) {
          await metadataSet(
            env,
            Object.fromEntries(
              ['root', 'targets', 'snapshot', 'timestamp'].map((role) => [
                role,
                current[(role + '_sha256') as keyof typeof current],
              ]),
            ) as Record<Role, string>,
          );
          acquisitionAvailable = true;
        }
      } catch {
        /* Freshness or custody failure closes package acquisition. */
      }
    }
    return json(
      {
        status: health.status === 'healthy' ? 'ok' : 'degraded',
        registryId: registryIdentity.id,
        catalogMetadata: health.status === 'healthy' ? 'available' : 'unavailable',
        acquisitionAvailable,
        rootSha256: acquisitionAvailable ? env.REGISTRY_TUF_ROOT_SHA256 : null,
        timestamp: new Date().toISOString(),
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  }

  if (url.pathname === '/api/registry/v1/plugins') {
    const page = await repository.listPlugins(pluginQuery(url));
    const versions = url.searchParams.getAll('coreVersion');
    if (!versions.length) return withPublicCache(json(page), 60);
    const result = versions.length === 1 && versions[0] === HF5_CORE_VERSION ? await compatiblePage(env, page) : page;
    return json(result, { headers: { 'cache-control': 'no-store' } });
  }

  if (url.pathname === '/api/registry/v1/categories') {
    return withPublicCache(json({ items: await repository.listCategories() }), 300);
  }

  if (url.pathname === '/api/registry/v1/catalog/snapshot') {
    return withPublicCache(json(await repository.getCatalogSnapshot(registryIdentity.id)), 300);
  }

  const publisherMatch = url.pathname.match(/^\/api\/registry\/v1\/publishers\/([^/]+)$/);
  if (publisherMatch?.[1]) {
    const id = decodeSegment(publisherMatch[1]);
    const publisher = await repository.getPublisher(id);
    if (!publisher) return apiError(404, 'publisher_not_found', `Publisher ${id} was not found.`);
    const plugins = await repository.listPublisherPlugins(id);
    return withPublicCache(json({ publisher, plugins }), 120);
  }

  const artifactMatch = url.pathname.match(/^\/api\/registry\/v1\/artifacts\/([a-f0-9]{64})$/i);
  if (artifactMatch?.[1]) {
    return serveArtifact(request, env, repository, artifactMatch[1]);
  }

  const versionManifestMatch = url.pathname.match(
    /^\/api\/registry\/v1\/plugins\/([^/]+)\/versions\/([^/]+)\/manifest$/,
  );
  if (versionManifestMatch?.[1] && versionManifestMatch[2]) {
    const pluginId = decodeSegment(versionManifestMatch[1]);
    const version = decodeSegment(versionManifestMatch[2]);
    const manifest = await repository.getPublishedManifest(pluginId, version);
    return manifest
      ? servePublishedManifest(request, manifest)
      : apiError(404, 'manifest_not_found', `No manifest exists for ${pluginId}@${version}.`);
  }

  const versionMatch = url.pathname.match(
    /^\/api\/registry\/v1\/plugins\/([^/]+)\/versions\/([^/]+)$/,
  );
  if (versionMatch?.[1] && versionMatch[2]) {
    const pluginId = decodeSegment(versionMatch[1]);
    const version = decodeSegment(versionMatch[2]);
    const plugin = await repository.getPlugin(pluginId);
    if (!plugin) return apiError(404, 'plugin_not_found', `Plugin ${pluginId} was not found.`);
    const descriptor = buildReleaseDescriptor(origin, registryIdentity.id, plugin, version);
    return descriptor
      ? json(descriptor, { headers: { 'cache-control': 'no-store' } })
      : apiError(404, 'version_not_found', `Version ${version} was not found for ${plugin.id}.`);
  }

  const versionsMatch = url.pathname.match(/^\/api\/registry\/v1\/plugins\/([^/]+)\/versions$/);
  if (versionsMatch?.[1]) {
    const id = decodeSegment(versionsMatch[1]);
    const plugin = await repository.getPlugin(id);
    return plugin
      ? withPublicCache(json({ pluginId: plugin.id, items: plugin.versions }), 300)
      : apiError(404, 'plugin_not_found', `Plugin ${id} was not found.`);
  }

  const installMatch = url.pathname.match(
    /^\/api\/registry\/v1\/plugins\/([^/]+)\/install-intent$/,
  );
  if (installMatch?.[1]) {
    return apiError(
      501,
      'local_installation_required',
      'Install this release in your local Branespace instance after confirming this registry signing root. The public website cannot authorize a local installation.',
    );
  }

  const pluginMatch = url.pathname.match(/^\/api\/registry\/v1\/plugins\/([^/]+)$/);
  if (pluginMatch?.[1]) {
    const id = decodeSegment(pluginMatch[1]);
    const plugin = await repository.getPlugin(id);
    return plugin
      ? withPublicCache(json(plugin), 120)
      : apiError(404, 'plugin_not_found', `Plugin ${id} was not found.`);
  }

  if (url.pathname.startsWith('/api/registry/')) {
    return apiError(404, 'endpoint_not_found', 'The requested registry endpoint does not exist.');
  }
  return undefined;
}

async function handleNavigation(request: Request, env: RegistryEnv): Promise<Response> {
  const url = new URL(request.url);
  const origin = effectiveOrigin(request, env);
  const repository = new RegistryRepository(
    env.REGISTRY_DB,
    repositoryMode(env),
    env.REGISTRY_ID === 'ai.branespace.registry.localdev' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
  );

  const pluginMatch = url.pathname.match(/^\/plugins\/([^/]+)$/);
  if (pluginMatch?.[1]) {
    const plugin = await repository.getPlugin(decodeSegment(pluginMatch[1]));
    return serveSpaWithSeo(request, env, plugin ? pluginSeo(origin, plugin) : undefined);
  }

  const publisherMatch = url.pathname.match(/^\/publishers\/([^/]+)$/);
  if (publisherMatch?.[1]) {
    const publisher = await repository.getPublisher(decodeSegment(publisherMatch[1]));
    return serveSpaWithSeo(request, env, publisher ? publisherSeo(origin, publisher) : undefined);
  }

  return env.ASSETS.fetch(request);
}

const worker = {
  async scheduled(
    _event: unknown,
    env: RegistryEnv,
    context: WorkerExecutionContextLike,
  ): Promise<void> {
    context.waitUntil(renewMetadata(env));
    context.waitUntil(resumeValidation(env));
    context.waitUntil(dispatchNotifications(env));
  },
  async fetch(
    request: Request,
    env: RegistryEnv,
    _context: WorkerExecutionContextLike,
  ): Promise<Response> {
    const contributorResponse = await contributorRoutes(request, env, _context);
    if (contributorResponse) return contributorResponse;
    const publicationResponse = await publicationRoutes(request, env);
    if (publicationResponse) return publicationResponse;
    const accountResponse = await accountRoutes(request, env);
    if (accountResponse) return accountResponse;
    try {
      const signedResponse = await tufResponse(request, env);
      if (signedResponse) return signedResponse;
      const apiResponse = await handleApi(request, env);
      if (apiResponse) return apiResponse;
      return await handleNavigation(request, env);
    } catch (error) {
      console.error(error);
      const response = apiError(
        500,
        'internal_error',
        'The registry encountered an unexpected error.',
      );
      if (new URL(request.url).pathname === '/api/registry/v1/health') {
        response.headers.set('cache-control', 'no-store');
      }
      return response;
    }
  },
};

export default worker;
