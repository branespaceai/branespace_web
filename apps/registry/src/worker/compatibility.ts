export const HF5_CORE_VERSION = '0.1.0-hf5';
export const FINAL_VERSION = /^(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}$/;

export function isNewerStableVersion(candidate: string, previous: string): boolean {
  if (!FINAL_VERSION.test(candidate) || !FINAL_VERSION.test(previous)) return false;
  const old = previous.split('.');
  for (const [index, part] of candidate.split('.').entries()) {
    if (part !== old[index]) return BigInt(part) > BigInt(old[index]!);
  }
  return false;
}
