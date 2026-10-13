/** Public build-time configuration, never a place for credentials. */
export function contactUrl(value: string | undefined): string {
  if (value && /[\r\n]/.test(value)) return '';
  const input = value?.trim();
  if (!input || /[\r\n]/.test(input)) return '';
  try {
    const url = new URL(input);
    if (url.username || url.password) return '';
    return url.protocol === 'https:' || (url.protocol === 'mailto:' && Boolean(url.pathname)) ? url.href : '';
  } catch { return ''; }
}

/** Media is same-origin by design; the shipped CSP does not allow third-party players. */
export function localMediaUrl(value: string | undefined): string {
  if (value && /[\r\n]/.test(value)) return '';
  const input = value?.trim();
  if (!input || !input.startsWith('/') || input.startsWith('//') || /[\\\r\n]/.test(input)) return '';
  const url = new URL(input, 'https://local.invalid');
  return url.origin === 'https://local.invalid' && !url.pathname.startsWith('//') ? `${url.pathname}${url.search}` : '';
}
