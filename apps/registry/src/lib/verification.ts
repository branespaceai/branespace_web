import type { PublisherVerification } from '@branespace/registry-contracts';

const LABELS: Record<PublisherVerification, string> = {
  official: 'Registry claim · Official',
  verified: 'Registry claim · Verified',
  community: 'Registry claim · Community',
  unverified: 'Registry claim · Unverified',
};

export function registryVerificationClaimLabel(value: PublisherVerification): string {
  return LABELS[value];
}
