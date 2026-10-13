import { BRAND } from '@branespace/brand';

const env = import.meta.env as Record<string, string | undefined>;
const isDevelopment = import.meta.env.DEV;

const exactHttpOrigin = (value: string | undefined, fallback: string): string => {
  const parsed = new URL(value?.trim() || fallback);
  if (
    !['http:', 'https:'].includes(parsed.protocol)
    || parsed.username
    || parsed.password
    || parsed.pathname !== '/'
    || parsed.search
    || parsed.hash
  ) {
    throw new Error('Public application origins must be exact HTTP(S) origins.');
  }
  return parsed.origin;
};

const registryOrigin = exactHttpOrigin(
  env.VITE_BRANESPACE_REGISTRY_ORIGIN,
  isDevelopment ? 'http://127.0.0.1:5179' : BRAND.registryOrigin,
);
const siteOrigin = exactHttpOrigin(
  env.VITE_BRANESPACE_SITE_ORIGIN,
  isDevelopment ? 'http://127.0.0.1:5177' : BRAND.siteOrigin,
);
const docsOrigin = exactHttpOrigin(
  env.VITE_BRANESPACE_DOCS_ORIGIN,
  isDevelopment ? 'http://127.0.0.1:5178' : BRAND.docsOrigin,
);
const localShellOrigin = exactHttpOrigin(
  env.VITE_BRANESPACE_LOCAL_SHELL_ORIGIN,
  'http://127.0.0.1:5173',
);
const localDocsOrigin = exactHttpOrigin(
  env.VITE_BRANESPACE_LOCAL_DOCS_ORIGIN,
  'http://127.0.0.1:5178',
);

export const SITE = {
  name: BRAND.name,
  tagline: BRAND.tagline,
  isDevelopment,
  origin: registryOrigin,
  siteOrigin,
  docsOrigin,
  githubUrl: env.VITE_BRANESPACE_GITHUB_URL?.trim() || BRAND.githubUrl,
  registryOrigin,
  registryDescriptorPath: BRAND.registryDescriptorPath,
  defaultLocalBranespaceUrl: BRAND.defaultLocalBranespaceUrl,
  localShellOrigin,
  localDocsOrigin,
  getStartedHref: isDevelopment ? '/get-started' : `${siteOrigin}/get-started`,
  docsHrefFor: (path = '') => (isDevelopment ? '/docs' : `${docsOrigin}${path}`),
} as const;
