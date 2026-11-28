// Bag detail window on shop.html: the full photo, a short description,
// and care notes behind a "Care" button. Text comes from js/bag-details.js.
(() => {
  // Translation helper from js/i18n.js (falls back to English)
  const t = window.NIANA_T || ((s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : '')));

  const dialog = document.querySelector('[data-bag-dialog]');
  const grid = document.querySelector('[data-shop-grid]');
  const details = window.NIANA_BAGS;
  const care = window.NIANA_CARE;
  if (!dialog || !grid || !details || !care || typeof dialog.showModal !== 'function') return;

  const DIALOG_SIZES = '(min-width: 721px) 70vh, 100vw';
  const BAG_HASH = /^#bag-([a-z0-9-]{1,60})$/;
  const gallery = window.NIANAGallery;
  const i18n = window.NIANA_I18N;

  const media = dialog.querySelector('[data-dialog-media]');
  const typeLabel = dialog.querySelector('[data-dialog-type]');
  const title = dialog.querySelector('[data-dialog-title]');
  const desc = dialog.querySelector('[data-dialog-desc]');
  const careToggle = dialog.querySelector('[data-care-toggle]');
  const carePanel = dialog.querySelector('[data-care-panel]');
  const careTitle = dialog.querySelector('[data-care-title]');
  const careList = dialog.querySelector('[data-care-list]');
  const thumbSlot = dialog.querySelector('[data-dialog-thumbs]');

  let lastCard = null;

  /** Copies the card's photo, uncropped, at a size that suits the window. */
  function photoFrom(card) {
    const picture = card.querySelector('picture').cloneNode(true);
    picture.className = 'bag-dialog__picture';
    picture.querySelectorAll('source, img').forEach((el) => el.setAttribute('sizes', DIALOG_SIZES));
    const img = picture.querySelector('img');
    img.loading = 'eager';
    return picture;
  }

  function setCareOpen(open) {
    careToggle.setAttribute('aria-expanded', String(open));
    carePanel.hidden = !open;
  }

  function fill(card) {
    const slug = card.dataset.bag;
    const type = card.closest('li').dataset.type === 'leather' ? 'leather' : 'crochet';
    const nameEl = card.querySelector('.bag-card__name');
    const colour = nameEl.firstChild.textContent.trim();

    const photos = (window.NIANA_GALLERIES || {})[slug];
    const bagTitle = `${colour} ${type}`;
    const cardImg = card.querySelector('img');

    // The window is sized from the widest photo of this bag (width / height).
    const ratio = photos && photos.length
      ? Math.max(...photos.map((p) => p.width / p.height))
      : cardImg.width / cardImg.height;
    dialog.style.setProperty('--ratio', ratio.toFixed(4));

    if (gallery && photos && photos.length) {
      const built = gallery.build(photos, bagTitle, DIALOG_SIZES);
      media.replaceChildren(built.root);
      thumbSlot.replaceChildren(...(built.thumbs ? built.thumbs.children : []));
    } else {
      media.replaceChildren(photoFrom(card));
      thumbSlot.replaceChildren();
    }
    typeLabel.textContent = type;
    title.textContent = bagTitle;
    desc.textContent = (i18n && i18n.bags && i18n.bags[slug]) || details[slug] || '';

    careTitle.textContent = t(type === 'leather' ? 'Caring for leather' : 'Caring for crochet');
    const tips = (i18n && i18n.care && i18n.care[type]) || care[type];
    careList.replaceChildren(...tips.map((tip) => {
      const li = document.createElement('li');
      li.textContent = tip;
      return li;
    }));
    setCareOpen(false);
  }

  function open(card) {
    lastCard = card;
    fill(card);
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  grid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-bag]');
    if (!card) return;
    event.preventDefault();
    open(card);
  });

  careToggle.addEventListener('click', () => {
    setCareOpen(careToggle.getAttribute('aria-expanded') !== 'true');
  });

  dialog.querySelector('[data-dialog-close]').addEventListener('click', () => dialog.close());

  // Left/right arrow keys flip photos from anywhere in the window.
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const photos = media.querySelector('.gallery');
    if (!photos || photos.contains(event.target)) return;
    event.preventDefault();
    photos.dispatchEvent(new KeyboardEvent('keydown', { key: event.key }));
  });

  // Click on the dimmed backdrop (outside the window) closes it.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => {
    if (BAG_HASH.test(window.location.hash)) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (lastCard) lastCard.focus();
  });

  // Direct link to one bag: shop.html#bag-brown-crochet
  const match = window.location.hash.match(BAG_HASH);
  const linked = match && grid.querySelector(`[data-bag="${match[1]}"]`);
  if (linked) open(linked);
})();
