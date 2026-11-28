// Picks the page language before anything is drawn (loaded without defer).
// Order: ?lang=sk / ?lang=en in the address, else the browser's language.
// Nothing is stored on the device: the choice travels in the links instead.
(() => {
  const SUPPORTED = ['en', 'sk'];
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  // First language in the browser's preference list that the site has.
  const preferred = (navigator.languages || [navigator.language || ''])
    .map((code) => String(code).toLowerCase().slice(0, 2))
    .find((code) => SUPPORTED.includes(code));
  const auto = preferred || 'en';
  const lang = SUPPORTED.includes(fromUrl) ? fromUrl : auto;

  window.NIANA_LANG = lang;
  window.NIANA_LANG_AUTO = auto;
  document.documentElement.lang = lang;

  if (lang !== 'en') {
    // Hide the page until js/i18n.js has swapped the text (no flash of English).
    const root = document.documentElement;
    root.classList.add('i18n-pending');
    // Safety net: never keep the page hidden if translation fails to load.
    setTimeout(() => root.classList.remove('i18n-pending'), 2500);
  }
})();
