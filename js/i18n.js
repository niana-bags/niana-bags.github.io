// Translates the page into the language picked by js/lang.js.
// Headings, the top menu, small header labels and bag names stay in English.
// Text is matched by its English HTML, so the dictionary in js/i18n-sk.js
// reads like a list of "English -> Slovak" pairs.
(() => {
  const lang = window.NIANA_LANG || 'en';
  const auto = window.NIANA_LANG_AUTO || 'en';
  const dicts = { sk: window.NIANA_I18N_SK };
  const dict = dicts[lang] || null;
  const root = document.documentElement;

  const TEXT_SEL = 'p, li, dt, dd, label, button, blockquote, a, span.pill, span.visually-hidden, span.bag-card__tag, span.shop-card__new, span.bag-card__sold';
  const KEEP_ENGLISH = 'h1, h2, h3, h4, .nav, [class*="eyebrow"], .footer__heading, .footer__title, .footer__credit, .bag-card__name, [data-dialog-title], [data-dialog-type], script, style';
  const ATTRS = ['alt', 'aria-label', 'placeholder'];

  // Legal pages are translated completely, headings included (legal reasons).
  const page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const fullPage = Boolean(dict && dict.fullPages && dict.fullPages.includes(page));
  const textSel = fullPage ? `${TEXT_SEL}, main h1, main h2, main h3, main h4` : TEXT_SEL;
  const keepEnglish = fullPage
    ? '.nav, .footer__heading, .footer__title, .footer__credit, script, style'
    : KEEP_ENGLISH;

  const norm = (html) => html.replace(/\s+/g, ' ').trim();

  /** Translate a JS string; {name} placeholders are filled from vars. */
  function t(english, vars = {}) {
    const text = (dict && dict.js && dict.js[english]) || english;
    return text.replace(/\{(\w+)\}/g, (_, key) => (key in vars ? String(vars[key]) : `{${key}}`));
  }
  window.NIANA_T = t;
  window.NIANA_I18N = dict;

  function translatePage() {
    const meta = dict.meta && dict.meta[page];
    if (meta) {
      document.title = meta[0];
      const description = document.querySelector('meta[name="description"]');
      if (description) description.content = meta[1];
    }

    // Outer elements first; if an element matches, its children are done too.
    const done = new Set();
    document.body.querySelectorAll(textSel).forEach((el) => {
      if (el.closest(keepEnglish)) return;
      for (let up = el.parentElement; up; up = up.parentElement) if (done.has(up)) return;
      const translated = dict.text[norm(el.innerHTML)];
      if (translated === undefined) return;
      el.innerHTML = translated; // trusted, static text from js/i18n-sk.js
      done.add(el);
    });

    document.body.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(',')).forEach((el) => {
      ATTRS.forEach((attr) => {
        const value = el.getAttribute(attr);
        if (value && dict.attr[value]) el.setAttribute(attr, dict.attr[value]);
      });
    });
  }

  /** Keep the chosen language when moving between pages. */
  function carryLanguage() {
    if (lang === auto) return; // the next page will pick the same language by itself
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!href || /^(https?:|mailto:|tel:|#)/i.test(href) || !/\.html(\?|#|$)/i.test(href)) return;
      const url = new URL(href, window.location.href);
      url.searchParams.set('lang', lang);
      a.setAttribute('href', `${url.pathname.split('/').pop()}${url.search}${url.hash}`);
    });
  }

  /** Turns the EN / SK label in the menu into two working links. */
  function buildSwitcher() {
    const holder = document.querySelector('.nav__lang');
    if (!holder) return;
    const link = (code) => {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', code);
      const a = document.createElement('a');
      a.href = `${url.pathname.split('/').pop() || 'index.html'}${url.search}${url.hash}`;
      a.hreflang = code;
      a.lang = code;
      a.textContent = code.toUpperCase();
      a.setAttribute('aria-label', code === 'sk' ? 'Slovensky' : 'English');
      if (code === lang) a.setAttribute('aria-current', 'true');
      return a;
    };
    const slash = document.createElement('span');
    slash.setAttribute('aria-hidden', 'true');
    slash.textContent = '/';
    holder.replaceChildren(link('en'), slash, link('sk'));
  }

  try {
    if (dict) translatePage();
    carryLanguage();
    buildSwitcher();
  } finally {
    root.classList.remove('i18n-pending');
  }
})();
