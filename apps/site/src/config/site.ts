import { BRAND } from '@branespace/brand';
import { contactUrl, localMediaUrl } from '../lib/publicUrls';

const env = import.meta.env as Record<string, string | undefined>;

const normalizeUrl = (value: string | undefined, fallback: string): string => {
  const input = value?.trim();
  if (!input) return fallback.replace(/\/$/, '');
  try {
    return new URL(input).toString().replace(/\/$/, '');
  } catch {
    return input.replace(/\/$/, '');
  }
};

const enterpriseContactUrl = contactUrl(env.VITE_BRANESPACE_ENTERPRISE_CONTACT_URL) || 'mailto:ivans@branespace.ai';

export const SITE = {
  name: BRAND.name,
  tagline: BRAND.tagline,
  origin: normalizeUrl(env.VITE_BRANESPACE_SITE_ORIGIN, BRAND.siteOrigin),
  docsOrigin: normalizeUrl(env.VITE_BRANESPACE_DOCS_ORIGIN, import.meta.env.DEV ? 'http://127.0.0.1:5178' : BRAND.docsOrigin),
  registryOrigin: normalizeUrl(env.VITE_BRANESPACE_REGISTRY_ORIGIN, import.meta.env.DEV ? 'http://127.0.0.1:5179' : BRAND.registryOrigin),
  githubUrl: env.VITE_BRANESPACE_GITHUB_URL?.trim() || BRAND.githubUrl,
  repositoryUrl: env.VITE_BRANESPACE_REPOSITORY_URL?.trim() || BRAND.repositoryUrl,
  enterpriseContactUrl,
  enterpriseContactEmail: env.VITE_BRANESPACE_ENTERPRISE_CONTACT_EMAIL?.trim() || 'ivans@branespace.ai',
  heroVideoUrl: localMediaUrl(env.VITE_BRANESPACE_HERO_VIDEO_URL),
  heroCaptionsUrl: localMediaUrl(env.VITE_BRANESPACE_HERO_CAPTIONS_URL),
  heroPosterUrl: localMediaUrl(env.VITE_BRANESPACE_HERO_POSTER_URL) || '/visuals/film-poster.webp',
  registryDescriptorPath: BRAND.registryDescriptorPath,
  defaultLocalBranespaceUrl: BRAND.defaultLocalBranespaceUrl,
} as const;
