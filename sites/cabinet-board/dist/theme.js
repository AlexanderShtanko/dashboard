// Light / dark theme. A plain script loaded before the stylesheet, so the page is never painted in the wrong theme.
// The choice ('light' | 'dark', or nothing for "as in the system") is kept per device in localStorage.
(() => {
  const KEY = 'cabinet-board:theme';
  const media = matchMedia('(prefers-color-scheme: dark)');
  const read = () => {
    try { const value = localStorage.getItem(KEY); return value === 'light' || value === 'dark' ? value : 'auto'; }
    catch { return 'auto'; }
  };
  const apply = () => {
    const mode = read();
    document.documentElement.dataset.theme = mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode;
    window.dispatchEvent(new Event('cabinet-theme'));
  };
  window.cabinetTheme = {
    get mode() { return read(); },
    get theme() { return document.documentElement.dataset.theme; },
    set(mode) {
      try { if (mode === 'light' || mode === 'dark') localStorage.setItem(KEY, mode); else localStorage.removeItem(KEY); } catch {}
      apply();
    }
  };
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => { if (event.key === KEY) apply(); });
  apply();
  // Card material: the board decides (app.js); this copy only paints the first frame.
  try { document.documentElement.dataset.cards = localStorage.getItem('cabinet-board:cards') === 'solid' ? 'solid' : 'glass'; }
  catch { document.documentElement.dataset.cards = 'glass'; }
  // Fonts are asked for before the stylesheet is read: when they arrive with the cards, the page is laid out once, not twice.
  let lang = '';
  try { lang = localStorage.getItem('cabinet-board:lang') || (navigator.language || '').slice(0, 2); } catch {}
  for (const name of ['latin-400', 'latin-500', ...(lang === 'ru' ? ['cyrillic-400', 'cyrillic-500'] : [])]) {
    const link = document.createElement?.('link');
    if (!link) break;
    Object.assign(link, {rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: '', href: `./fonts/google-sans-${name}-normal.woff2`});
    document.head.append(link);
  }
})();
