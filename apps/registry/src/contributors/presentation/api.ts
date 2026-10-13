export interface PublisherProfile {
  notifications?: null | { email: string; enabled: number; expires_at: number };
  publisher: null | { id: string; displayName: string };
  reviewer: boolean;
  registryId: string;
  policyVersion: string;
  licenses: string[];
  maxPackageBytes: number;
}
export interface SubmissionView {
  id: string;
  publisherId: string;
  state: string;
  revision: number;
  policyVersion: string;
  createdAt: string;
  updatedAt: string;
  metadata: {
    pluginId: string;
    name: string;
    version: string;
    license: string;
    repository: string;
    commit: string;
    subpath: string;
    packageSha256: string;
    packageSize: number;
    platforms: string[];
    architectures: string[];
    coreVersion: string;
  };
  report: null | {
    error?: string;
    profile?: string;
    checkedAt?: string;
    checks?: Record<string, string>;
    blockers?: string[];
    reviewReasons?: string[];
    reviewDecision?: { decision: string; reason: string };
  };
  approval: null | { kind: string; approvedAt: string };
  publicationGeneration: string | null;
  history?: { revision: number; state: string; actor_kind: string; recorded_at: string }[];
}
export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api/contributors/' + path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(String(result.error ?? 'request_failed').replaceAll('_', ' '));
  return result as T;
}
