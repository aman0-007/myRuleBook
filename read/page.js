/**
 * page.js — For the ready-made pages in this folder: follows the reader's theme
 * and text size, and opens the app in the language of the page.
 */
(() => {
  const root = document.documentElement;
  try {
    root.dataset.theme = localStorage.getItem('mrb_theme_v1') || root.dataset.theme;
    root.dataset.fontSize = localStorage.getItem('mrb_font_size_v1') || root.dataset.fontSize;
  } catch {
    // Storage is blocked: keep the defaults
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href*="#"]');
    if (!link) return;
    try {
      localStorage.setItem('mrb_language_v1', root.lang.slice(0, 2));
    } catch {
      // The app opens in its usual language
    }
  });
})();
