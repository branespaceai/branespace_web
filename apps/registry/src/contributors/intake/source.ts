import { bodyBytes } from './body';
import { exact, requireFact, type SubmissionMetadata } from './policy';
import { bytes, hash, hex } from '../../worker/publication_store';

/** Only fixed public GitHub endpoints. Submitted URLs never become fetch destinations. */
export async function verifySource(
  input: SubmissionMetadata,
  publisherId: string,
  registryId: string,
  files: Map<string, Uint8Array>,
  transport: typeof fetch = fetch,
) {
  const match =
    /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100})$/u.exec(
      input.repository,
    );
  requireFact(
    match && !['.', '..'].includes(match[2]!) && /^[a-f0-9]{40}$/u.test(input.commit),
    'source_host_requires_review',
  );
  const repository = match[1] + '/' + match[2];
  const get = async (url: string, limit: number) => {
    const response = await transport(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': 'Branespace-Registry', accept: 'application/vnd.github+json' },
    });
    requireFact(response.ok, 'source_evidence_unavailable', 503);
    return bodyBytes(response, limit);
  };
  const treeRaw = await get(
    `https://api.github.com/repos/${repository}/git/trees/${input.commit}?recursive=1`,
    2 * 1024 * 1024,
  );
  const tree = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(treeRaw)) as {
    truncated: boolean;
    tree: { path: string; mode: string; type: string; sha: string; size?: number }[];
  };
  requireFact(
    tree.truncated === false && Array.isArray(tree.tree) && tree.tree.length <= 20000,
    'incomplete_source_inventory',
  );
  const claimRaw = await get(
    `https://raw.githubusercontent.com/${repository}/${input.commit}/branespace-publisher.json`,
    4096,
  );
  const claim: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(claimRaw));
  exact(claim, 'registryId publisherId');
  requireFact(
    claim.registryId === registryId && claim.publisherId === publisherId,
    'source_namespace_claim_failed',
  );
  const prefix = input.subpath + '/';
  const entries = tree.tree.filter((item) => item.path.startsWith(prefix) && item.type !== 'tree');
  requireFact(
    entries.length === files.size && new Set(entries.map((item) => item.path)).size === files.size,
    'source_inventory_mismatch',
  );
  for (const entry of entries) {
    const data = files.get(entry.path.slice(prefix.length));
    requireFact(
      data && entry.type === 'blob' && entry.mode === '100644' && entry.size === data.length,
      'source_inventory_mismatch',
    );
    const header = new TextEncoder().encode(`blob ${data.length}\0`),
      blob = new Uint8Array(header.length + data.length);
    blob.set(header);
    blob.set(data, header.length);
    requireFact(
      hex(await crypto.subtle.digest('SHA-1', blob)) === entry.sha,
      'source_bytes_mismatch',
    );
  }
  return {
    repository: input.repository,
    commit: input.commit,
    subpath: input.subpath,
    claimSha256: await hash(claimRaw),
    inventorySha256: await hash(bytes(entries)),
    method: 'github-git-tree-v1',
  };
}
