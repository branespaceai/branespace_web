// Applies the saved or system color theme before the first paint. Keep in sync with src/lib/theme.ts (Registry).
(function () {
  var stored = null;
  try {
    stored = window.localStorage.getItem('branespace-registry-theme');
  } catch (error) {
    stored = null;
  }
  var prefersLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
  var theme = stored === 'light' || stored === 'dark' ? stored : prefersLight ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#060a11');
})();
