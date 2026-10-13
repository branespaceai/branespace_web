import type { PluginDetail, PublisherSummary } from '@branespace/registry-contracts';
import type { RegistryEnv } from './env';

interface SeoDescriptor {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function pluginSeo(origin: string, plugin: PluginDetail): SeoDescriptor {
  return {
    title: `${plugin.displayName} — branespace Plugins`,
    description: plugin.summary,
    canonicalUrl: `${origin}/plugins/${plugin.slug}`,
    imageUrl: plugin.screenshots[0] ? `${origin}${plugin.screenshots[0]}` : undefined,
  };
}

export function publisherSeo(origin: string, publisher: PublisherSummary): SeoDescriptor {
  return {
    title: `${publisher.displayName} — branespace Publisher`,
    description: publisher.description,
    canonicalUrl: `${origin}/publishers/${publisher.slug}`,
  };
}

export async function serveSpaWithSeo(
  request: Request,
  env: RegistryEnv,
  descriptor?: SeoDescriptor,
): Promise<Response> {
  // The asset service redirects /index.html to /. Use its canonical index
  // path internally so bookmarked detail URLs stay in the browser address bar.
  const indexUrl = new URL('/', request.url);
  const assetResponse = await env.ASSETS.fetch(new Request(indexUrl, request));
  if (!assetResponse.ok || !descriptor) return assetResponse;

  let html = await assetResponse.text();
  const title = escapeHtml(descriptor.title);
  const description = escapeHtml(descriptor.description);
  const canonical = escapeHtml(descriptor.canonicalUrl);
  const image = descriptor.imageUrl ? escapeHtml(descriptor.imageUrl) : undefined;

  html = html.replace(/<title>.*?<\/title>/s, `<title>${title}</title>`);
  html = html.replace(
    /<meta name="description" content=".*?"\s*\/>/s,
    `<meta name="description" content="${description}" />`,
  );
  html = html.replace(
    '</head>',
    [
      `<link rel="canonical" href="${canonical}" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:url" content="${canonical}" />`,
      image ? `<meta property="og:image" content="${image}" />` : '',
      '</head>',
    ].filter(Boolean).join('\n'),
  );

  const headers = new Headers(assetResponse.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'public, max-age=60, stale-while-revalidate=300');
  return new Response(html, { status: assetResponse.status, headers });
}
