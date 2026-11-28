// Shop filters: All / Crochet / Leather / Keychains / Laptop sleeves.
// Without JS every piece stays visible. With JS, the filter is read from and
// written to the URL hash (shop.html#crochet, shop.html#laptop-sleeves).
// A card joins a category through its data-type, e.g. <li data-type="keychains">.
(() => {
  const filters = document.querySelector('[data-shop-filters]');
  const grid = document.querySelector('[data-shop-grid]');
  const count = document.querySelector('[data-shop-count]');
  if (!filters || !grid || !count) return;

  const buttons = Array.from(filters.querySelectorAll('[data-filter]'));
  const cards = Array.from(grid.children);
  const FILTERS = new Set(buttons.map((button) => button.dataset.filter));
  const DEFAULT_FILTER = 'all';

  const filterFromHash = () => {
    let value = '';
    try {
      value = decodeURIComponent(window.location.hash.slice(1)).toLowerCase();
    } catch {
      return DEFAULT_FILTER; // malformed escape like "#%E0"
    }
    return FILTERS.has(value) ? value : DEFAULT_FILTER;
  };

  const i18n = window.NIANA_I18N;
  const countLabel = (n) => (i18n && i18n.bagCount ? i18n.bagCount(n) : `${n} ${n === 1 ? 'bag' : 'bags'}`);

  const writeHash = (filter) => {
    const base = window.location.pathname + window.location.search;
    const url = filter === DEFAULT_FILTER ? base : `${base}#${filter}`;
    history.replaceState(null, '', url);
  };

  // Restart the fade-in on the visible cards (CSS only animates opacity/transform).
  const replayFade = () => {
    grid.classList.remove('is-filtering');
    void grid.offsetWidth;
    grid.classList.add('is-filtering');
  };

  const t = window.NIANA_T || ((s) => s);
  const catalog = grid.closest('.shop-catalog');

  const apply = (filter, { animate }) => {
    let visible = 0;
    cards.forEach((card) => {
      const show = filter === DEFAULT_FILTER || card.dataset.type === filter;
      card.hidden = !show;
      if (show) visible += 1;
    });

    buttons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });

    // Categories with no pieces yet (keychains, laptop sleeves) say "coming soon".
    if (catalog) catalog.classList.toggle('is-empty', visible === 0);
    const label = visible === 0 ? t('Coming soon') : countLabel(visible);
    if (count.textContent !== label) count.textContent = label;
    if (animate) replayFade();
  };

  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const filter = button.dataset.filter;
    apply(filter, { animate: true });
    writeHash(filter);
  });

  // Footer links (shop.html#crochet) on this page only change the hash.
  window.addEventListener('hashchange', () => {
    apply(filterFromHash(), { animate: true });
  });

  grid.addEventListener('animationend', (event) => {
    if (event.target.parentElement === grid) grid.classList.remove('is-filtering');
  });

  apply(filterFromHash(), { animate: false });
  filters.classList.add('is-ready');
})();
