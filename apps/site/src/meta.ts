import { createEffect } from 'solid-js';
import { SITE } from './config/site';
interface MetaOptions { title: string; description: string; socialDescription?: string; path?: string; noIndex?: boolean; }
function ensureMeta(selector: string, attributes: Record<string,string>): HTMLMetaElement {
  let node = document.querySelector<HTMLMetaElement>(selector);
  if (!node) { node = document.createElement('meta'); for (const [name,value] of Object.entries(attributes)) node.setAttribute(name,value); document.head.appendChild(node); }
  return node;
}
// Every route starts with index.html. Read its homepage copy before the router updates the head.
export const homePageMeta: MetaOptions = {
  path: '/',
  title: document.title,
  description: ensureMeta('meta[name="description"]', { name: 'description' }).content,
  socialDescription: ensureMeta('meta[property="og:description"]', { property: 'og:description' }).content,
};
export function usePageMeta(options: () => MetaOptions): void {
  createEffect(() => {
    const meta = options();
    const socialDescription = meta.socialDescription ?? meta.description;
    const url = new URL(meta.path || window.location.pathname, SITE.origin).href;
    document.title = meta.title;
    ensureMeta('meta[name="description"]',{name:'description'}).content = meta.description;
    ensureMeta('meta[property="og:title"]',{property:'og:title'}).content = meta.title;
    ensureMeta('meta[property="og:description"]',{property:'og:description'}).content = socialDescription;
    ensureMeta('meta[property="og:url"]',{property:'og:url'}).content = url;
    ensureMeta('meta[property="og:image"]',{property:'og:image'}).content = new URL('/visuals/social-preview.jpg', SITE.origin).href;
    ensureMeta('meta[name="twitter:title"]',{name:'twitter:title'}).content = meta.title;
    ensureMeta('meta[name="twitter:description"]',{name:'twitter:description'}).content = socialDescription;
    ensureMeta('meta[name="robots"]',{name:'robots'}).content = meta.noIndex ? 'noindex, follow' : 'index, follow';
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
    canonical.href = url;
  });
}
