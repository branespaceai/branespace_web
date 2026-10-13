import { canonical } from '../../worker/publication_store';

export const POLICY_VERSION = 'community-admission-2026-10-13.1';
export const LICENSES = [
  'AGPL-3.0-only',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'MIT',
  'MPL-2.0',
] as const;
export const MAX_UPLOAD = 8 * 1024 * 1024;
export const MAX_METADATA = 16 * 1024;
export const MAX_ACTIVE = 10;
export const MAX_DAILY = 20;
export class SubmissionError extends Error {
  constructor(
    readonly code: string,
    readonly status = 422,
  ) {
    super(code);
  }
}
export function requireFact(value: unknown, code: string, status = 422): asserts value {
  if (!value) throw new SubmissionError(code, status);
}
export function plain(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function exact(value: unknown, fields: string): asserts value is Record<string, unknown> {
  requireFact(
    plain(value) && Object.keys(value).sort().join(' ') === fields.split(' ').sort().join(' '),
    'invalid_fields',
  );
}
export function text(value: unknown, maximum: number, multiline = false): string {
  requireFact(
    typeof value === 'string' &&
      value.length > 0 &&
      value.length <= maximum &&
      value === value.trim() &&
      !/[\uD800-\uDFFF]/u.test(value) &&
      !(
        multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u : /[\u0000-\u001f\u007f]/u
      ).test(value),
    'invalid_text',
  );
  return value;
}
export interface SubmissionMetadata {
  pluginId: string;
  version: string;
  name: string;
  summary: string;
  description: string;
  license: string;
  repository: string;
  commit: string;
  subpath: string;
  packageSha256: string;
  packageSize: number;
  platforms: string[];
  architectures: string[];
  coreVersion: string;
}
export function metadata(value: unknown, publisher: string): SubmissionMetadata {
  exact(
    value,
    'pluginId version name summary description license repository commit subpath packageSha256 packageSize platforms architectures coreVersion',
  );
  const pluginId = text(value.pluginId, 128);
  requireFact(
    pluginId.startsWith(publisher + '.') &&
      /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/u.test(pluginId),
    'namespace_not_owned',
    403,
  );
  const version = text(value.version, 32);
  requireFact(/^\d+\.\d+\.\d+$/u.test(version), 'invalid_version');
  const name = text(value.name, 128),
    summary = text(value.summary, 512),
    description = text(value.description, 4096, true);
  const license = text(value.license, 128);
  requireFact((LICENSES as readonly string[]).includes(license), 'license_not_allowed');
  const repository = text(value.repository, 512);
  let source: URL;
  try {
    source = new URL(repository);
  } catch {
    throw new SubmissionError('invalid_repository');
  }
  requireFact(
    source.protocol === 'https:' &&
      !source.username &&
      !source.password &&
      !source.search &&
      !source.hash &&
      source.hostname.includes('.') &&
      !source.port &&
      !repository.endsWith('/'),
    'invalid_repository',
  );
  const commit = text(value.commit, 64);
  requireFact(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(commit), 'immutable_commit_required');
  const subpath = text(value.subpath, 200);
  requireFact(
    !/[\\:\u0000-\u001f]/u.test(subpath) &&
      subpath.split('/').every((part) => part && part !== '.' && part !== '..'),
    'invalid_source_path',
  );
  const packageSha256 = text(value.packageSha256, 64);
  requireFact(/^[a-f0-9]{64}$/u.test(packageSha256), 'invalid_package_digest');
  requireFact(
    Number.isSafeInteger(value.packageSize) &&
      (value.packageSize as number) > 0 &&
      (value.packageSize as number) <= MAX_UPLOAD,
    'package_too_large',
  );
  const select = (key: string, allowed: string[]) => {
    const items = value[key];
    requireFact(
      Array.isArray(items) &&
        items.length > 0 &&
        items.length <= allowed.length &&
        new Set(items).size === items.length &&
        items.every((item) => typeof item === 'string' && allowed.includes(item)),
      'invalid_compatibility',
    );
    return items as string[];
  };
  const coreVersion = text(value.coreVersion, 64);
  requireFact(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/u.test(coreVersion), 'invalid_compatibility');
  return {
    pluginId,
    version,
    name,
    summary,
    description,
    license,
    repository,
    commit,
    subpath,
    packageSha256,
    packageSize: value.packageSize as number,
    platforms: select('platforms', ['darwin', 'linux', 'win32']),
    architectures: select('architectures', ['arm64', 'x86_64']),
    coreVersion,
  };
}
/** Closed, non-executable subset of the existing Core domain-record contract. */
export function declarativeManifest(id: string, name: string, version: string) {
  const stem = id + '.record';
  return {
    id,
    name,
    version,
    type: 'feature',
    entrypoints: {},
    capabilities: { provides: [], requires: [] },
    brane_types: [stem, stem + '.version'],
    relation_types: [stem + '.has_version', stem + '.content'],
    event_types: [stem + '.created', stem + '.replaced', stem + '.tombstoned'],
    projections: [],
    streams: [],
    migrations: [],
    settings_schema: {},
    domain_record_types: [
      {
        record_type_id: stem + '.v1',
        stable_brane_type: stem,
        version_brane_type: stem + '.version',
        has_version_relation_type: stem + '.has_version',
        version_content_relation_type: stem + '.content',
        created_event_type: stem + '.created',
        replaced_event_type: stem + '.replaced',
        tombstoned_event_type: stem + '.tombstoned',
        record_schema_id: stem + '.schema.v1',
        record_schema: {
          type: 'object',
          additionalProperties: false,
          properties: { title: { type: 'string', minLength: 1, maxLength: 256 } },
          required: ['title'],
        },
        display: { label_field: '/title', summary_fields: [] },
        semantic_fields: [],
        record_references: [],
      },
    ],
  };
}
export function isDeclarative(manifest: unknown, input: SubmissionMetadata): boolean {
  return (
    canonical(manifest) ===
    canonical(declarativeManifest(input.pluginId, input.name, input.version))
  );
}
