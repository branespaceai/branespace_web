import type { PoolConfig } from 'pg';

export interface DatabaseTransport {
  mode?: 'verified-tls' | 'loopback-development';
  certificateAuthority?: string;
}

// pg 8.23.1 parses connectionString after explicit Pool options. URL ssl/sslmode
// can therefore replace an ssl object; an absent ssl option reads PGSSLMODE.
// Validate the input and remove its TLS switch before supplying explicit policy.
export function postgresConfiguration(connectionString: string, transport: DatabaseTransport = {}): PoolConfig {
  let url: URL;
  try { url = new URL(connectionString); }
  catch { throw new Error('ID database URL is invalid.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
      !url.username || !url.password || url.pathname.length < 2 || url.hash) {
    throw new Error('ID requires a complete PostgreSQL URL from its protected credential file.');
  }
  const names = [...url.searchParams.keys()];
  if (new Set(names).size !== names.length || names.some((name) => !['sslmode', 'options', 'application_name'].includes(name))) {
    throw new Error('ID database URL contains unsupported or repeated options. Configure TLS through ID database transport settings.');
  }
  const requested = url.searchParams.get('sslmode');
  if (requested !== null && requested !== 'verify-full') {
    throw new Error('ID database URL may request only sslmode=verify-full.');
  }
  url.searchParams.delete('sslmode');
  url.port ||= '5432';
  if (transport.certificateAuthority !== undefined && !transport.certificateAuthority.trim()) throw new Error('ID database CA file must not be empty.');
  const mode = transport.mode ?? 'verified-tls';
  if (!['verified-tls', 'loopback-development'].includes(mode)) throw new Error('Unknown ID database transport policy.');
  if (mode === 'loopback-development') {
    if (!['127.0.0.1', '[::1]'].includes(url.hostname) || requested || transport.certificateAuthority) {
      throw new Error('Plaintext development requires a numeric loopback database and no TLS options.');
    }
  }
  return {
    connectionString: String(url), max: 10, connectionTimeoutMillis: 5_000,
    ssl: mode === 'verified-tls'
      ? { rejectUnauthorized: true, minVersion: 'TLSv1.2', ...(transport.certificateAuthority ? { ca: transport.certificateAuthority } : {}) }
      : false,
  };
}
