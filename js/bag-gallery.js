// Photo gallery inside the bag window: swipe or scroll sideways, use the
// arrow buttons, the arrow keys, or click a thumbnail.
(() => {
  // Translation helper from js/i18n.js (falls back to English)
  const t = window.NIANA_T || ((s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : '')));

  const THUMB_SIZES = '72px';

  function sourceSet(name, widths, ext) {
    return widths.map((w) => `img/${name}-${w}.${ext} ${w}w`).join(', ');
  }

  /** <picture> with AVIF, WebP and JPEG for one generated photo. */
  function picture(photo, { sizes, alt, eager }) {
    const pic = document.createElement('picture');
    ['avif', 'webp'].forEach((ext) => {
      const source = document.createElement('source');
      source.type = `image/${ext}`;
      source.srcset = sourceSet(photo.name, photo.widths, ext);
      source.sizes = sizes;
      pic.append(source);
    });
    const img = document.createElement('img');
    img.src = `img/${photo.name}-${photo.widths[0]}.jpg`;
    img.srcset = sourceSet(photo.name, photo.widths, 'jpg');
    img.sizes = sizes;
    img.width = photo.width;
    img.height = photo.height;
    img.alt = alt;
    img.decoding = 'async';
    img.loading = eager ? 'eager' : 'lazy';
    pic.append(img);
    return pic;
  }

  function button(className, label, text) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.setAttribute('aria-label', label);
    el.innerHTML = `<span aria-hidden="true">${text}</span>`;
    return el;
  }

  /**
   * @param {{name: string, widths: number[], width: number, height: number}[]} photos
   * @param {string} title  bag name, used in alt text
   * @param {string} sizes  sizes attribute for the big photos
   * @returns {{ root: HTMLElement, thumbs: HTMLElement | null }} carousel + thumbnail strip
   */
  function build(photos, title, sizes) {
    const root = document.createElement('div');
    root.className = 'gallery';
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('aria-label', t('Photos of the {title} bag', { title }));

    const track = document.createElement('ul');
    track.className = 'gallery__track';
    track.tabIndex = 0;

    const slides = photos.map((photo, i) => {
      const li = document.createElement('li');
      li.className = 'gallery__slide';
      li.setAttribute('aria-roledescription', 'slide');
      li.setAttribute('aria-label', t('{n} of {total}', { n: i + 1, total: photos.length }));
      li.append(picture(photo, { sizes, alt: t('{title}, photo {n} of {total}', { title, n: i + 1, total: photos.length }), eager: i === 0 }));
      track.append(li);
      return li;
    });
    root.append(track);

    if (photos.length < 2) return { root, thumbs: null };

    const prev = button('gallery__nav gallery__nav--prev', t('Previous photo'), '&#8249;');
    const next = button('gallery__nav gallery__nav--next', t('Next photo'), '&#8250;');
    const count = document.createElement('p');
    count.className = 'gallery__count';
    count.setAttribute('aria-live', 'polite');

    const thumbs = document.createElement('ul');
    thumbs.className = 'gallery__thumbs';
    const thumbButtons = photos.map((photo, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gallery__thumb';
      b.setAttribute('aria-label', t('Show photo {n}', { n: i + 1 }));
      b.append(picture(photo, { sizes: THUMB_SIZES, alt: '', eager: false }));
      li.append(b);
      thumbs.append(li);
      return b;
    });

    root.append(prev, next, count);

    let current = 0;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function render(index) {
      current = index;
      prev.disabled = index === 0;
      next.disabled = index === photos.length - 1;
      count.textContent = `${index + 1} / ${photos.length}`;
      thumbButtons.forEach((b, i) => b.setAttribute('aria-current', String(i === index)));
      slides.forEach((s, i) => s.setAttribute('aria-hidden', String(i !== index)));
    }

    function goTo(index) {
      const target = Math.max(0, Math.min(photos.length - 1, index));
      track.scrollTo({ left: target * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
      render(target);
    }

    // Swiping / trackpad scrolling: follow whichever photo is mostly in view.
    track.addEventListener('scroll', () => {
      const index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      if (index !== current) render(index);
    }, { passive: true });

    prev.addEventListener('click', () => goTo(current - 1));
    next.addEventListener('click', () => goTo(current + 1));
    thumbButtons.forEach((b, i) => b.addEventListener('click', () => goTo(i)));
    root.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(current - 1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); goTo(current + 1); }
    });

    render(0);
    return { root, thumbs };
  }

  window.NIANAGallery = Object.freeze({ build });
})();
