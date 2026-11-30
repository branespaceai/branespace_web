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

/** Bundled hero media in public/media. Keep demoDuration in step with the demo file. */
const HERO_MEDIA = {
  teaser: '/media/branespace-hero.mp4',
  demo: '/media/branespace-demo.mp4',
  demoDuration: '4:17',
  poster: '/media/branespace-hero-poster.webp',
} as const;
const heroVideoOverride = localMediaUrl(env.VITE_BRANESPACE_HERO_VIDEO_URL);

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
  // The hero plays a short silent teaser in place; the full demo opens in a dialog on request.
  heroTeaserUrl: localMediaUrl(env.VITE_BRANESPACE_HERO_TEASER_URL) || HERO_MEDIA.teaser,
  heroVideoUrl: heroVideoOverride || HERO_MEDIA.demo,
  // Shown beside the play control. It describes the bundled demo only, so an override hides it.
  heroVideoDuration: heroVideoOverride ? '' : HERO_MEDIA.demoDuration,
  heroCaptionsUrl: localMediaUrl(env.VITE_BRANESPACE_HERO_CAPTIONS_URL),
  heroPosterUrl: localMediaUrl(env.VITE_BRANESPACE_HERO_POSTER_URL) || HERO_MEDIA.poster,
  registryDescriptorPath: BRAND.registryDescriptorPath,
  defaultLocalBranespaceUrl: BRAND.defaultLocalBranespaceUrl,
} as const;
