// Contact form: validation, spam traps, and sending to Web3Forms over HTTPS.
// Nothing is stored by this site; the message goes straight to Nina's inbox.
(() => {
  // Translation helper from js/i18n.js (falls back to English)
  const t = window.NIANA_T || ((s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : '')));

  const ENDPOINT = 'https://api.web3forms.com/submit';
  const KEY_PLACEHOLDER = 'YOUR_WEB3FORMS_ACCESS_KEY';
  const MIN_FILL_MS = 3000; // real people take longer than this to fill the form
  const TIMEOUT_MS = 15000;
  const BAG_SLUG = /^[a-z0-9-]{1,60}$/;
  // Plain addresses only: no commas, semicolons, spaces or <> that could smuggle extra recipients
  const EMAIL = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
  const INSTAGRAM = /^@?[A-Za-z0-9._]{1,30}$/;
  const MAX = Object.freeze({ name: 100, email: 254, message: 3000, instagram: 31 });
  const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g; // keeps \t \n \r
  const LINE_BREAKS = /[\r\n\t]+/g;

  const MESSAGES = Object.freeze({
    sending: t('Sending…'),
    sent: t("Thank you! Your message is on its way. I'll get back to you soon."),
    fixFields: t('Please check the highlighted fields.'),
    notSetUp: t("The form isn't connected yet. Please message me on Instagram for now."),
    tooMany: t('Too many messages right now. Please try again in a few minutes.'),
    failed: t("Sorry, your message couldn't be sent. Please try again, or message me on Instagram."),
    tooFast: t('That was quick! Please wait a moment and press Submit again.'),
  });

  const form = document.querySelector('[data-contact-form]');
  if (!form) return;

  const status = form.querySelector('[data-status]');
  const submitButton = form.querySelector('[data-submit]');
  const startedAt = Date.now();

  revealEmail();
  prefillBag();

  /** Builds the email link in JS so simple spam bots can't scrape it from the HTML. */
  function revealEmail() {
    const wrap = document.querySelector('.contact-email');
    const link = wrap && wrap.querySelector('[data-email-link]');
    if (!link) return;
    const address = `${wrap.dataset.emailUser}@${wrap.dataset.emailDomain}`;
    link.href = `mailto:${address}`;
    link.textContent = address;
    wrap.hidden = false;
  }

  /** shop.html links here with ?bag=<slug>; show which bag the visitor asks about. */
  function prefillBag() {
    const slug = new URLSearchParams(window.location.search).get('bag');
    if (!slug || !BAG_SLUG.test(slug)) return;

    const words = slug.split('-');
    const bagName = [words[0].charAt(0).toUpperCase() + words[0].slice(1), ...words.slice(1)].join(' ');
    form.querySelector('[data-bag-field]').value = bagName;
    form.querySelector('[data-bag-name]').textContent = bagName;
    form.querySelector('[data-bag-note]').hidden = false;

    const message = form.elements.message;
    if (!message.value) message.value = t("Hi Nina, I'm interested in the {bag} bag.", { bag: bagName });
  }

  /** @returns {Record<string, string>} field name -> error text (empty when valid) */
  function validate(values) {
    const tooLong = t('This is too long.');
    return {
      name: !values.name ? t('Please enter your name.')
        : values.name.length > MAX.name ? tooLong : '',
      email: values.email.length <= MAX.email && EMAIL.test(values.email)
        ? '' : t('Please enter a valid email address.'),
      message: values.message.length < 5 ? t('Please write a short message.')
        : values.message.length > MAX.message ? tooLong : '',
      instagram: !values.instagram || INSTAGRAM.test(values.instagram)
        ? '' : t('Letters, numbers, dots and underscores only.'),
    };
  }

  function showErrors(errors) {
    Object.entries(errors).forEach(([name, text]) => {
      const input = form.elements[name];
      const error = document.getElementById(`${input.id}-error`);
      input.setAttribute('aria-invalid', String(Boolean(text)));
      input.setAttribute('aria-describedby', error.id);
      error.textContent = text;
    });
  }

  function setStatus(text, kind) {
    status.textContent = text;
    status.dataset.kind = kind;
  }

  function readValues() {
    const data = new FormData(form);
    // Strip invisible control characters; single-line fields also lose line breaks,
    // so nothing can be smuggled into email headers (name, subject, reply-to).
    const text = (key) => String(data.get(key) || '').replace(CONTROL_CHARS, '').trim();
    const line = (key) => text(key).replace(LINE_BREAKS, ' ');
    return {
      access_key: line('access_key'),
      subject: line('subject'),
      from_name: line('from_name'),
      bag: line('bag'),
      name: line('name'),
      email: line('email'),
      message: text('message'),
      instagram: line('instagram'),
    };
  }

  async function send(payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'strict-origin-when-cross-origin',
      });
      if (response.status === 429) return { ok: false, reason: 'tooMany' };
      const result = await response.json().catch(() => ({}));
      return { ok: response.ok && result.success === true, reason: 'failed' };
    } catch {
      return { ok: false, reason: 'failed' };
    } finally {
      clearTimeout(timer);
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    // Bots tick the hidden box: pretend it worked, send nothing.
    if (form.elements.botcheck.checked) {
      form.reset();
      setStatus(MESSAGES.sent, 'success');
      return;
    }
    // Too fast to be a person (or autofill + Enter): ask to try again, never fake success.
    if (Date.now() - startedAt < MIN_FILL_MS) {
      setStatus(MESSAGES.tooFast, 'error');
      return;
    }

    const values = readValues();
    const errors = validate(values);
    showErrors(errors);
    const firstInvalid = Object.keys(errors).find((name) => errors[name]);
    if (firstInvalid) {
      setStatus(MESSAGES.fixFields, 'error');
      form.elements[firstInvalid].focus();
      return;
    }

    if (!values.access_key || values.access_key === KEY_PLACEHOLDER) {
      setStatus(MESSAGES.notSetUp, 'error');
      return;
    }

    const payload = { ...values };
    if (!payload.bag) delete payload.bag;
    if (!payload.instagram) delete payload.instagram;

    submitButton.disabled = true;
    form.setAttribute('aria-busy', 'true');
    setStatus(MESSAGES.sending, 'pending');

    const result = await send(payload);

    submitButton.disabled = false;
    form.removeAttribute('aria-busy');
    if (result.ok) {
      form.reset();
      setStatus(MESSAGES.sent, 'success');
    } else {
      setStatus(MESSAGES[result.reason], 'error');
    }
  });
})();
