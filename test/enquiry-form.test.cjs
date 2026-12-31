const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync(
  path.join(__dirname, '../assets/js/enquiry-form.js'),
  'utf8',
);
const fixedTime = 1792713600000;

class Element {
  constructor(values = {}) {
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.value = '';
    this.focusCount = 0;
    Object.assign(this, values);
  }
  addEventListener(type, callback) {
    const callbacks = this.listeners.get(type) || [];
    callbacks.push(callback);
    this.listeners.set(type, callbacks);
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  focus() { this.focusCount += 1; }
  async dispatch(type) {
    const event = { preventDefault() { event.prevented = true; }, prevented: false };
    await Promise.all((this.listeners.get(type) || []).map(callback => callback(event)));
    return event;
  }
}

function setup({
  review = true,
  enabled = false,
  sitekey = '',
  protocol = 'https:',
  search = '',
  dark = false,
  errorOnReset = false,
  dataLayer,
  fetchHandler = async () => { throw new Error('Unexpected mocked request'); },
} = {}) {
  const button = new Element({ disabled: true });
  const buttonText = new Element({ textContent: 'Send enquiry' });
  const result = new Element({ hidden: true });
  const emailError = new Element({ hidden: true });
  const spamCheck = new Element();
  const heading = new Element({
    textContent: 'What needs to be clearer?',
    dataset: { trainingCopy: 'Plan a GA4 workshop for your team' },
  });
  const elements = {
    firstname: new Element({ value: '  Jane  ' }),
    lastname: new Element({ value: '  Example  ' }),
    email: new Element({ value: '  jane@example.test  ', validity: { valid: true } }),
    enquiry: new Element({
      value: '  Please review our reporting.  ', maxLength: 4000,
      dataset: { trainingPlaceholder: 'We’re ten marketers in Auckland.' },
    }),
    website: new Element(),
  };
  const selectors = {
    '[data-submit-enquiry]': button,
    '[data-button-text]': buttonText,
    '[data-form-result]': result,
    '#enquiry-email-error': emailError,
    '[data-spam-check]': spamCheck,
  };
  const form = new Element({
    dataset: { review: String(review), enabled: String(enabled), sitekey },
    elements,
    action: 'https://studio46.co.nz/api/enquiry',
    querySelector: selector => selectors[selector] || null,
  });
  const scripts = [];
  const requests = [];
  const renders = [];
  const resets = [];
  const timeouts = [];
  form.appendChild = child => scripts.push(child);
  const widgetId = 0; // A valid falsy ID must still be passed to reset().
  const window = {
    dataLayer,
    turnstile: {
      render(target, options) { renders.push({ target, options }); return widgetId; },
      reset(id) {
        resets.push(id);
        if (errorOnReset) renders.at(-1).options['error-callback']();
      },
    },
  };
  const context = vm.createContext({
    document: {
      querySelector: selector => selector === '[data-s46-enquiry]' ? form : null,
      querySelectorAll: selector => selector === '[data-training-copy]' ? [heading] : [],
      documentElement: { classList: { contains: name => dark && name === 'dark' } },
      createElement: tagName => new Element({ tagName }),
    },
    window,
    location: { protocol, search },
    URLSearchParams,
    Date: { now: () => fixedTime },
    AbortSignal: { timeout(ms) { timeouts.push(ms); return { mockedTimeout: ms }; } },
    fetch(url, options) {
      requests.push({ url, options });
      return fetchHandler(url, options);
    },
  });
  vm.runInContext(source, context, { filename: 'enquiry-form.js' });
  return {
    form, heading, button, buttonText, result, emailError, elements, scripts,
    requests, renders, resets, timeouts, widgetId, spamCheck,
    get dataLayer() { return window.dataLayer; },
    submit: () => form.dispatch('submit'),
    input: () => elements.email.dispatch('input'),
    ready() { window.studio46TurnstileReady(); },
    token(value = 'one-use-token') { renders.at(-1).options.callback(value); },
    expire() { renders.at(-1).options['expired-callback'](); },
    widgetError() { renders.at(-1).options['error-callback'](); },
    rerun() { vm.runInContext(source, context, { filename: 'enquiry-form.js' }); },
  };
}

function configured(options = {}) {
  const harness = setup({ review: false, enabled: true, sitekey: 'public-test-site-key', ...options });
  harness.ready();
  harness.token();
  return harness;
}
function values(harness) {
  return Object.fromEntries(Object.entries(harness.elements).map(([name, field]) => [name, field.value]));
}
function response(ok, body, status = ok ? 200 : 400) { return { ok, status, json: async () => body }; }
function assertNoDeliveryClaim(harness) {
  assert.notEqual(harness.result.dataset.state, 'success');
  assert.doesNotMatch(harness.result.textContent, /thank you|has been received/i);
  assert.notEqual(harness.buttonText.textContent, 'Enquiry sent');
  assert.equal(harness.dataLayer?.length ?? 0, 0);
}

test('training links set the prompts and preserve the topic for an email-only enquiry', async () => {
  const h = configured({
    search: '?utm_source=example&topic=training',
    fetchHandler: async () => response(true, { accepted: true }),
  });
  assert.equal(h.heading.textContent, h.heading.dataset.trainingCopy);
  assert.equal(h.elements.enquiry.placeholder, h.elements.enquiry.dataset.trainingPlaceholder);
  assert.equal(h.buttonText.textContent, 'Send training enquiry');
  h.elements.enquiry.value = '   ';
  h.elements.firstname.value = h.elements.lastname.value = '';
  await h.submit();
  assert.equal(JSON.parse(h.requests[0].options.body).enquiry, 'GA4 training enquiry');
  assert.deepEqual(JSON.parse(JSON.stringify(h.dataLayer)), [{
    event: 'studio46_enquiry_accepted', form_id: 'studio46_enquiry', form_name: 'website_enquiry',
    enquiry_topic: 'ga4_training',
  }]);
});

test('training enquiry reserves room for exactly one topic within the server limit', async () => {
  const h = configured({
    search: '?topic=training',
    fetchHandler: async () => response(true, { accepted: true }),
  });
  h.rerun();
  h.elements.enquiry.value = 'a'.repeat(h.elements.enquiry.maxLength);
  await h.submit();
  const { enquiry } = JSON.parse(h.requests[0].options.body);
  assert.equal(enquiry, 'GA4 training enquiry\n\n' + h.elements.enquiry.value);
  assert.equal(enquiry.length, 4000);
});

test('other topic values leave the generic enquiry and its full message limit unchanged', async () => {
  const h = configured({
    search: '?topic=training-custom',
    fetchHandler: async () => response(true, { accepted: true }),
  });
  assert.equal(h.heading.textContent, 'What needs to be clearer?');
  assert.equal(h.elements.enquiry.maxLength, 4000);
  assert.equal(h.buttonText.textContent, 'Send enquiry');
  await h.submit();
  assert.equal(JSON.parse(h.requests[0].options.body).enquiry, h.elements.enquiry.value.trim());
});

test('review validates locally, retains entered values and never loads or sends externally', async () => {
  const h = setup();
  const original = values(h);
  assert.equal(h.button.disabled, false);
  assert.equal(h.scripts.length, 0);
  assert.equal(h.requests.length, 0);
  const event = await h.submit();
  assert.equal(event.prevented, true);
  assert.equal(h.result.textContent, 'Preview checked. No enquiry has been sent.');
  assert.equal(h.result.hidden, false);
  assert.equal(h.result.dataset.state, 'info');
  assert.equal(h.result.focusCount, 1);
  assert.equal(h.button.disabled, false);
  assert.deepEqual(values(h), original);
  assertNoDeliveryClaim(h);
  assert.equal(h.scripts.length, 0);
  assert.equal(h.requests.length, 0);
  assert.equal(h.renders.length, 0);
});

test('required email blocks empty/invalid input and exposes a clear accessible error', async () => {
  const h = setup();
  h.elements.email.value = '   ';
  await h.submit();
  assert.equal(h.elements.email.getAttribute('aria-invalid'), 'true');
  assert.equal(h.emailError.hidden, false);
  assert.equal(h.emailError.textContent, 'Please enter a valid email address.');
  assert.equal(h.elements.email.focusCount, 1);
  assert.equal(h.result.hidden, true);
  h.elements.email.value = 'not-an-email';
  h.elements.email.validity.valid = false;
  await h.submit();
  assert.equal(h.elements.email.focusCount, 2);
  assert.equal(h.emailError.hidden, false);
  h.elements.email.value = 'jane@example.test';
  h.elements.email.validity.valid = true;
  await h.input();
  assert.equal(h.elements.email.getAttribute('aria-invalid'), 'false');
  assert.equal(h.emailError.hidden, true);
  assert.equal(h.emailError.textContent, '');
  assert.equal(h.requests.length, 0);
  assert.equal(h.scripts.length, 0);
});

test('inactive production and missing site key never load the widget or send', async t => {
  for (const options of [
    { enabled: false, sitekey: 'public-test-site-key' },
    { enabled: true, sitekey: '' },
  ]) {
    await t.test(JSON.stringify(options), async () => {
      const h = setup({ review: false, ...options });
      assert.equal(h.button.disabled, true);
      assert.match(h.result.textContent, /currently unavailable/);
      await h.submit();
      assert.match(h.result.textContent, /not ready/);
      assert.equal(h.scripts.length, 0);
      assert.equal(h.requests.length, 0);
      assertNoDeliveryClaim(h);
    });
  }
});

test('configured production loads only the explicit widget and waits for a token', async () => {
  const h = setup({ review: false, enabled: true, sitekey: 'public-test-site-key', dark: true });
  assert.equal(h.scripts.length, 1);
  assert.equal(h.scripts[0].tagName, 'script');
  assert.equal(h.scripts[0].src, 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=studio46TurnstileReady');
  assert.equal(h.scripts[0].async, true);
  assert.equal(h.button.disabled, true);
  assert.equal(h.requests.length, 0);
  h.ready();
  assert.equal(h.renders.length, 1);
  assert.equal(h.renders[0].target, h.spamCheck);
  assert.equal(h.renders[0].options.sitekey, 'public-test-site-key');
  assert.equal(h.renders[0].options.action, 'contact');
  assert.equal(h.renders[0].options.theme, 'dark');
  assert.equal(h.button.disabled, true);
  await h.submit();
  assert.equal(h.requests.length, 0);
  h.token();
  assert.equal(h.button.disabled, false);
  assert.equal(h.requests.length, 0);
});

test('non-HTTPS production cannot initialize a widget or send a request', async () => {
  const h = setup({ review: false, enabled: true, sitekey: 'public-test-site-key', protocol: 'http:' });
  assert.equal(h.button.disabled, true);
  assert.equal(h.scripts.length, 0);
  await h.submit();
  assert.equal(h.requests.length, 0);
  assertNoDeliveryClaim(h);
});

test('in-flight and completed submissions cannot duplicate a delivery, and values stay visible', async () => {
  let resolveRequest;
  const pending = new Promise(resolve => { resolveRequest = resolve; });
  const h = configured({ fetchHandler: () => pending });
  const original = values(h);
  const first = h.submit();
  assert.equal(h.requests.length, 1);
  assert.equal(h.button.disabled, true);
  assert.equal(h.buttonText.textContent, 'Sending…');
  assert.equal(h.form.getAttribute('aria-busy'), 'true');
  await h.submit();
  assert.equal(h.requests.length, 1);
  const request = h.requests[0];
  assert.equal(request.url, 'https://studio46.co.nz/api/enquiry');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.credentials, 'same-origin');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), {
    firstname: 'Jane', lastname: 'Example', email: 'jane@example.test',
    enquiry: 'Please review our reporting.', website: '',
    turnstileToken: 'one-use-token', startedAt: fixedTime,
  });
  assert.deepEqual(h.timeouts, [25000]);
  resolveRequest(response(true, { accepted: true }));
  await first;
  assert.equal(h.form.getAttribute('aria-busy'), 'false');
  assert.equal(h.result.dataset.state, 'success');
  assert.equal(h.result.textContent, 'Thank you. Your enquiry has been received.');
  assert.equal(h.buttonText.textContent, 'Enquiry sent');
  assert.equal(h.button.disabled, true);
  assert.deepEqual(h.resets, [h.widgetId]);
  assert.deepEqual(values(h), original);
  await h.submit();
  assert.equal(h.requests.length, 1);
});

test('accepted analytics waits for confirmed acceptance and emits one fixed non-personal event', async () => {
  let resolveResponse;
  let resolveBody;
  let bodyRead;
  const pendingResponse = new Promise(resolve => { resolveResponse = resolve; });
  const pendingBody = new Promise(resolve => { resolveBody = resolve; });
  const readingBody = new Promise(resolve => { bodyRead = resolve; });
  const existing = { event: 'existing_event' };
  const dataLayer = [existing];
  let h;
  let observedAtPush;
  let observedAfterWidgetError;
  let duplicateDuringAnalytics;
  const push = dataLayer.push;
  dataLayer.push = function (entry) {
    observedAtPush = { text: h.result.textContent, state: h.result.dataset.state };
    // A synchronous analytics callback cannot disturb the sent lock or message.
    h.widgetError();
    observedAfterWidgetError = h.result.textContent;
    duplicateDuringAnalytics = h.submit();
    return push.call(this, entry);
  };
  h = configured({ dataLayer, fetchHandler: () => pendingResponse });
  h.form.action += '?source=private-campaign&contact_id=private-id';
  const original = values(h);
  const pending = h.submit();
  assert.equal(dataLayer.length, 1);
  assert.equal(h.requests.length, 1);
  await h.submit();
  assert.equal(h.requests.length, 1);
  resolveResponse({ ok: true, status: 200, json() { bodyRead(); return pendingBody; } });
  await readingBody;
  assert.equal(dataLayer.length, 1);
  resolveBody({ accepted: true, email: original.email, contact_id: 'backend-private-id' });
  await pending;
  await duplicateDuringAnalytics;
  assert.equal(h.dataLayer, dataLayer);
  assert.equal(dataLayer[0], existing);
  assert.equal(dataLayer.length, 2);
  const acceptedEvent = JSON.parse(JSON.stringify(dataLayer[1]));
  assert.deepEqual(acceptedEvent, {
    event: 'studio46_enquiry_accepted',
    form_id: 'studio46_enquiry',
    form_name: 'website_enquiry',
  });
  const encoded = JSON.stringify(acceptedEvent);
  for (const value of [original.firstname.trim(), original.lastname.trim(), original.email.trim(),
    original.enquiry.trim(), 'one-use-token', 'private-campaign', 'private-id',
    'backend-private-id', h.form.action, String(fixedTime)]) assert.equal(encoded.includes(value), false);
  assert.deepEqual(observedAtPush, {
    text: 'Thank you. Your enquiry has been received.', state: 'success',
  });
  assert.equal(observedAfterWidgetError, observedAtPush.text);
  for (const callback of [
    () => h.widgetError(), () => h.expire(), () => h.token('late-token'),
    () => h.scripts[0].onerror(), () => h.ready(), () => h.rerun(),
  ]) callback();
  await h.submit();
  assert.equal(dataLayer.length, 2);
  assert.equal(h.requests.length, 1);
  assert.equal(h.result.textContent, observedAtPush.text);
  assert.equal(h.buttonText.textContent, 'Enquiry sent');
  assert.equal(h.button.disabled, true);
  assert.deepEqual(values(h), original);
});

test('failed, false and uncertain responses never emit accepted analytics', async t => {
  for (const [name, fetchHandler] of [
    ['failed HTTP with accepted true', async () => response(false, { accepted: true })],
    ['accepted false', async () => response(true, { accepted: false })],
    ['accepted string', async () => response(true, { accepted: 'true' })],
    ['missing accepted', async () => response(true, {})],
    ['array response', async () => response(true, [])],
    ['null response', async () => response(true, null)],
    ['rate limited', async () => response(false, { code: 'rate_limited' }, 429)],
    ['verification rejected', async () => response(false, { code: 'verification_failed' })],
    ['delivery failed', async () => response(false, { code: 'delivery_failed' })],
    ['delivery unconfirmed', async () => response(false, { code: 'delivery_unconfirmed' })],
    ['network failed', async () => { throw new Error('Offline test failure'); }],
    ['invalid JSON', async () => ({ ok: true, status: 200, json() { throw new SyntaxError('Invalid JSON'); } })],
  ]) await t.test(name, async () => {
    const dataLayer = [];
    const h = configured({ dataLayer, fetchHandler });
    await h.submit();
    assertNoDeliveryClaim(h);
    assert.deepEqual(dataLayer, []);
    assert.equal(h.requests.length, 1);
  });
});

test('missing, blocked or malformed analytics cannot change confirmed delivery or unlock repeats', async t => {
  for (const [name, dataLayer] of [
    ['missing queue', undefined],
    ['throwing push', { push() { throw new Error('Analytics blocked'); } }],
    ['frozen queue', Object.freeze([])],
    ['malformed queue', {}],
  ]) await t.test(name, async () => {
    const h = configured({ dataLayer, fetchHandler: async () => response(true, { accepted: true }) });
    await h.submit();
    assert.equal(h.result.textContent, 'Thank you. Your enquiry has been received.');
    assert.equal(h.result.dataset.state, 'success');
    assert.equal(h.buttonText.textContent, 'Enquiry sent');
    assert.equal(h.button.disabled, true);
    if (dataLayer === undefined) assert.deepEqual(JSON.parse(JSON.stringify(h.dataLayer)), [{
      event: 'studio46_enquiry_accepted', form_id: 'studio46_enquiry', form_name: 'website_enquiry',
    }]);
    h.widgetError();
    h.token('late-token');
    await h.submit();
    assert.equal(h.result.dataset.state, 'success');
    assert.equal(h.buttonText.textContent, 'Enquiry sent');
    assert.equal(h.button.disabled, true);
    assert.equal(h.requests.length, 1);
  });
});

test('success requires both an HTTP success and the literal accepted:true', async t => {
  for (const [name, ok, accepted, success] of [
    ['accepted boolean and successful HTTP', true, true, true],
    ['accepted string is not confirmation', true, 'true', false],
    ['accepted false is not confirmation', true, false, false],
    ['missing accepted is not confirmation', true, undefined, false],
    ['failed HTTP cannot claim delivery', false, true, false],
  ]) {
    await t.test(name, async () => {
      const h = configured({ fetchHandler: async () => response(ok, { accepted }) });
      await h.submit();
      assert.equal(h.result.dataset.state === 'success', success);
      if (!success) assertNoDeliveryClaim(h);
      assert.deepEqual(h.resets, [h.widgetId]);
      assert.equal(h.button.disabled, true);
      h.token('replacement-token');
      if (ok && !success) {
        assert.equal(h.buttonText.textContent, 'Please email to confirm');
        assert.equal(h.button.disabled, true);
        await h.submit();
        assert.equal(h.requests.length, 1);
      } else if (!ok) {
        assert.equal(h.button.disabled, false);
      } else {
        assert.equal(h.button.disabled, true);
      }
    });
  }
});

test('terminal delivery messages survive reset errors and late Turnstile callbacks', async t => {
  for (const [name, fetchHandler, expected, state, label] of [
    ['confirmed', async () => response(true, { accepted: true }),
      'Thank you. Your enquiry has been received.', 'success', 'Enquiry sent'],
    ['unconfirmed', async () => response(false, { code: 'delivery_unconfirmed' }),
      'We could not confirm delivery. Please email Warrick before trying again.', 'error', 'Please email to confirm'],
    ['ambiguous success', async () => response(true, {}),
      'We could not confirm delivery. Please email Warrick before trying again.', 'error', 'Please email to confirm'],
    ['network failure', async () => { throw new Error('Offline test failure'); },
      'We could not confirm delivery. Please email Warrick before trying again.', 'error', 'Please email to confirm'],
  ]) await t.test(name, async () => {
    const h = configured({ fetchHandler, errorOnReset: true });
    const original = values(h);
    await h.submit();
    const assertTerminal = () => {
      assert.equal(h.result.textContent, expected);
      assert.equal(h.result.dataset.state, state);
      assert.equal(h.result.hidden, false);
      assert.equal(h.buttonText.textContent, label);
      assert.equal(h.button.disabled, true);
      assert.equal(h.form.getAttribute('aria-busy'), 'false');
      assert.deepEqual(values(h), original);
      assert.equal(h.requests.length, 1);
    };
    // reset() can invoke an error immediately, before the submit handler returns.
    assertTerminal();
    assert.deepEqual(h.resets, [h.widgetId]);
    for (const callback of [
      () => h.widgetError(), () => h.expire(), () => h.token('late-token'),
      () => h.scripts[0].onerror(), () => h.ready(),
    ]) {
      callback();
      assertTerminal();
      await h.submit();
      assertTerminal();
    }
    assert.equal(h.renders.length, 1);
    assert.equal(h.result.focusCount, 1);
  });
});


test('ambiguous successful HTTP bodies lock repeats without a delivery claim', async t => {
  for (const [name, body] of [
    ['empty object', {}],
    ['empty array', []],
    ['explicit accepted false', { accepted: false }],
  ]) {
    await t.test(name, async () => {
      const h = configured({ fetchHandler: async () => response(true, body) });
      const original = values(h);
      await h.submit();
      assert.equal(h.result.textContent, 'We could not confirm delivery. Please email Warrick before trying again.');
      assert.equal(h.result.dataset.state, 'error');
      assert.equal(h.buttonText.textContent, 'Please email to confirm');
      assert.equal(h.button.disabled, true);
      assert.equal(h.form.getAttribute('aria-busy'), 'false');
      assert.deepEqual(h.resets, [h.widgetId]);
      assert.deepEqual(values(h), original);
      assertNoDeliveryClaim(h);
      h.token('new-token-after-ambiguous-response');
      await h.submit();
      await h.submit();
      assert.equal(h.button.disabled, true);
      assert.equal(h.requests.length, 1);
      assert.deepEqual(h.resets, [h.widgetId]);
      assertNoDeliveryClaim(h);
    });
  }
});

test('known failures explain the issue, retain values and require a fresh token before retry', async t => {
  for (const [code, expected] of [
    ['rate_limited', /Too many attempts/],
    ['invalid_request', /check your details/],
    ['verification_failed', /spam check could not be completed/],
    ['delivery_failed', /could not be sent/],
  ]) {
    await t.test(code, async () => {
      const h = configured({ fetchHandler: async () => response(false, { code }) });
      const original = values(h);
      await h.submit();
      assert.match(h.result.textContent, expected);
      assert.equal(h.result.dataset.state, 'error');
      assert.equal(h.result.focusCount, 1);
      assert.equal(h.button.disabled, true);
      assert.deepEqual(values(h), original);
      assert.deepEqual(h.resets, [h.widgetId]);
      assertNoDeliveryClaim(h);
      await h.submit();
      assert.equal(h.requests.length, 1);
      h.token('fresh-token');
      assert.equal(h.button.disabled, false);
      await h.submit();
      assert.equal(h.requests.length, 2);
      assert.equal(JSON.parse(h.requests[1].options.body).turnstileToken, 'fresh-token');
      assert.deepEqual(h.resets, [h.widgetId, h.widgetId]);
    });
  }
});


test('HTTP 429 handles a platform HTML response without attempting JSON or claiming uncertain delivery', async () => {
  let jsonReads = 0;
  const h = configured({ fetchHandler: async () => ({
    ok: false,
    status: 429,
    json: async () => { jsonReads += 1; throw new SyntaxError('Platform HTML response'); },
  }) });
  await h.submit();
  assert.equal(jsonReads, 0);
  assert.match(h.result.textContent, /Too many attempts/);
  assert.equal(h.result.dataset.state, 'error');
  assert.deepEqual(h.resets, [h.widgetId]);
  assertNoDeliveryClaim(h);
  h.token('fresh-after-rate-limit');
  assert.equal(h.button.disabled, false);
});

test('uncertain delivery locks retries without calling the enquiry sent', async t => {
  for (const [name, fetchHandler] of [
    ['explicit uncertain response', async () => response(false, { ok: false, accepted: false, code: 'delivery_unconfirmed' })],
    ['network failure', async () => { throw new Error('Offline test failure'); }],
    ['invalid JSON response', async () => ({ ok: true, json: async () => { throw new SyntaxError('Invalid JSON'); } })],
  ]) {
    await t.test(name, async () => {
      const h = configured({ fetchHandler });
      const original = values(h);
      await h.submit();
      assert.equal(h.result.textContent, 'We could not confirm delivery. Please email Warrick before trying again.');
      assert.equal(h.result.dataset.state, 'error');
      assert.equal(h.buttonText.textContent, 'Please email to confirm');
      assert.equal(h.button.disabled, true);
      assert.equal(h.form.getAttribute('aria-busy'), 'false');
      assert.deepEqual(h.resets, [h.widgetId]);
      assert.deepEqual(values(h), original);
      assertNoDeliveryClaim(h);
      h.token('fresh-but-locked');
      assert.equal(h.button.disabled, true);
      await h.submit();
      assert.equal(h.requests.length, 1);
    });
  }
});

test('token expiry and widget errors disable submission until a new valid token', async () => {
  const h = configured();
  assert.equal(h.button.disabled, false);
  h.expire();
  assert.equal(h.button.disabled, true);
  await h.submit();
  assert.equal(h.requests.length, 0);
  h.token('renewed-token');
  assert.equal(h.button.disabled, false);
  h.widgetError();
  assert.equal(h.button.disabled, true);
  assert.match(h.result.textContent, /spam check could not load/);
  assert.equal(h.result.dataset.state, 'error');
  await h.submit();
  assert.equal(h.requests.length, 0);
  assertNoDeliveryClaim(h);
});

test('widget script loading failure shows an error and cannot send', async () => {
  const h = setup({ review: false, enabled: true, sitekey: 'public-test-site-key' });
  h.scripts[0].onerror();
  assert.match(h.result.textContent, /spam check could not load/);
  assert.equal(h.result.dataset.state, 'error');
  assert.equal(h.button.disabled, true);
  await h.submit();
  assert.equal(h.requests.length, 0);
  assertNoDeliveryClaim(h);
});

test('running the script twice does not register duplicate handlers or widget loaders', async () => {
  const h = setup();
  h.rerun();
  assert.equal(h.form.listeners.get('submit').length, 1);
  await h.submit();
  assert.equal(h.result.focusCount, 1);
  const production = setup({ review: false, enabled: true, sitekey: 'public-test-site-key' });
  production.rerun();
  assert.equal(production.scripts.length, 1);
  assert.equal(production.form.listeners.get('submit').length, 1);
});
