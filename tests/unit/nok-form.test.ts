// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NokForm } from '../../src/widget/nok-form';
import '../../src/widget/index';
import type { TurnstileOptions } from '../../src/widget/turnstile';

let turnstileOptions: TurnstileOptions | null = null;
const turnstileApi = {
  render: vi.fn((_el: HTMLElement, opts: TurnstileOptions) => {
    turnstileOptions = opts;
    return 'w1';
  }),
  reset: vi.fn(),
  remove: vi.fn(),
};

const ATTRS: Record<string, string> = {
  endpoint: 'https://script.google.com/macros/s/TEST/exec',
  'turnstile-sitekey': '1x00000000000000000000AA',
  'club-name': 'Test Harriers',
  'privacy-url': 'https://example.com/privacy',
  'contact-email': 'privacy@example.com',
};

async function mount(attrs: Record<string, string> = {}): Promise<NokForm> {
  const el = document.createElement('nok-form');
  for (const [k, v] of Object.entries({ ...ATTRS, ...attrs })) el.setAttribute(k, v);
  document.body.append(el);
  await flush();
  return el;
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const $ = <T extends Element = HTMLElement>(el: NokForm, sel: string) => el.shadowRoot!.querySelector<T>(sel);

function fill(el: NokForm, values: Record<string, string | boolean>) {
  for (const [name, value] of Object.entries(values)) {
    const input = $<HTMLInputElement>(el, `[name="${name}"]`)!;
    if (typeof value === 'boolean') input.checked = value;
    else input.value = value;
  }
}

const VALID = {
  fullName: 'Thandi Nkosi',
  email: 'thandi@example.co.za',
  mobile: '082 123 4567',
  contact1Name: 'Sipho Nkosi',
  contact1Relationship: 'Husband',
  contact1Mobile: '083 765 4321',
  consentProcessing: true,
  consentAdult: true,
  consentContactsInformed: true,
};

function submit(el: NokForm) {
  $<HTMLFormElement>(el, 'form')!.dispatchEvent(new Event('submit', { cancelable: true }));
}

describe('<nok-form>', () => {
  beforeEach(() => {
    turnstileOptions = null;
    NokForm.loadTurnstile = () => Promise.resolve(turnstileApi);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('shows a setup error when required attributes are missing', async () => {
    const el = await mount({ endpoint: '', 'privacy-url': '' });
    expect($(el, '.config-error')?.textContent).toContain('endpoint, privacy-url');
    expect($(el, 'form')).toBeNull();
  });

  it('renders the sections, consents and a light-DOM Turnstile slot', async () => {
    const el = await mount();
    const legends = [...el.shadowRoot!.querySelectorAll('legend')].map((l) => l.textContent);
    expect(legends).toEqual([
      'Your details',
      'Emergency contact',
      'Second emergency contact',
      'Medical aid',
      'Medical information for first responders',
      'Consent',
    ]);
    expect($(el, 'label[for="nok-consentContactsInformed"]')?.textContent).toContain('Test Harriers');
    expect($<HTMLAnchorElement>(el, 'label[for="nok-consentProcessing"] a')?.href).toBe(ATTRS['privacy-url']);
    expect(el.querySelector('[slot="turnstile"]')).not.toBeNull();
    expect(turnstileApi.render).toHaveBeenCalled();
    expect(turnstileOptions?.sitekey).toBe(ATTRS['turnstile-sitekey']);
  });

  it('exposes parts for styling', async () => {
    const el = await mount();
    for (const part of ['form', 'fieldset', 'legend', 'field', 'label', 'input', 'checkbox', 'hint', 'error', 'button', 'status']) {
      expect(el.shadowRoot!.querySelector(`[part~="${part}"]`), part).not.toBeNull();
    }
  });

  describe('member number', () => {
    it('is hidden when not configured', async () => {
      const el = await mount();
      expect($(el, '[name="memberNumber"]')).toBeNull();
    });

    it('is hidden when set to off', async () => {
      const el = await mount({ 'member-number': 'off' });
      expect($(el, '[name="memberNumber"]')).toBeNull();
    });

    it('shows as optional with a custom label', async () => {
      const el = await mount({ 'member-number': 'optional', 'member-number-label': 'ASA licence number' });
      expect($(el, '[name="memberNumber"]')?.hasAttribute('required')).toBe(false);
      expect($(el, 'label[for="nok-memberNumber"]')?.textContent?.trim()).toBe('ASA licence number');
    });

    it('shows as required', async () => {
      const el = await mount({ 'member-number': 'required' });
      expect($(el, '[name="memberNumber"]')?.hasAttribute('required')).toBe(true);
      expect($(el, 'label[for="nok-memberNumber"] .req')).not.toBeNull();
    });
  });

  it('shows errors and does not send when the form is invalid', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const el = await mount();
    const onError = vi.fn();
    el.addEventListener('nok-error', onError);
    fill(el, { email: 'nope' });
    submit(el);
    await flush();

    expect(fetchMock).not.toHaveBeenCalled();
    const summary = $(el, '.summary')!;
    expect(summary.hidden).toBe(false);
    expect(el.shadowRoot!.activeElement).toBe(summary);
    expect($(el, '#nok-email')?.getAttribute('aria-invalid')).toBe('true');
    expect($(el, '#nok-email-error')?.textContent).toMatch(/valid email/);
    expect(onError.mock.calls[0]![0].detail).toEqual({ error: 'invalid' });

    // Typing in a field clears its error.
    const email = $<HTMLInputElement>(el, '#nok-email')!;
    email.value = 'thandi@example.co.za';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    expect(email.hasAttribute('aria-invalid')).toBe(false);
  });

  it('waits for Turnstile, then submits and shows success', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const el = await mount();
    const onSubmitted = vi.fn();
    el.addEventListener('nok-submitted', onSubmitted);
    fill(el, VALID);

    submit(el);
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect($(el, '.status')?.textContent).toMatch(/robot/);

    turnstileOptions!.callback!('token-1');
    await flush();
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(ATTRS.endpoint);
    expect((init!.headers as Record<string, string>)['Content-Type']).toBe('text/plain;charset=utf-8');
    const sent = JSON.parse(init!.body as string);
    expect(sent).toMatchObject({
      fullName: 'Thandi Nkosi',
      consentAdult: true,
      turnstileToken: 'token-1',
      website: '',
      consentVersion: expect.any(String),
      submissionId: expect.any(String),
    });
    expect(sent).not.toHaveProperty('memberNumber');

    expect($(el, 'form')!.hidden).toBe(true);
    expect($(el, '.success')!.hidden).toBe(false);
    expect(onSubmitted).toHaveBeenCalledTimes(1);
    expect(turnstileApi.reset).toHaveBeenCalled();
    expect($<HTMLInputElement>(el, '[name="fullName"]')!.value).toBe('');
  });

  it('shows server-side field errors and keeps the same submission id for a retry', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          error: 'invalid',
          message: 'Please correct the highlighted fields.',
          errors: { memberNumber: 'This field is required.' },
        }),
      ),
    );
    const el = await mount();
    fill(el, VALID);
    turnstileOptions!.callback!('t1');
    submit(el);
    await flush();
    await flush();

    expect($(el, '.status')?.textContent).toBe('Please correct the highlighted fields.');
    // The embed hides member numbers but the sheet requires them: explain the mismatch.
    expect($(el, '.summary li')?.textContent).toMatch(/let the club know/);

    turnstileOptions!.callback!('t2');
    submit(el);
    await flush();
    await flush();
    const ids = fetchMock.mock.calls.map((c) => JSON.parse(c[1]!.body as string).submissionId);
    expect(ids[0]).toBe(ids[1]);
  });

  it('reports network failures', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const el = await mount();
    const onError = vi.fn();
    el.addEventListener('nok-error', onError);
    fill(el, VALID);
    turnstileOptions!.callback!('t1');
    submit(el);
    await flush();
    await flush();
    expect($(el, '.status')?.textContent).toMatch(/internet connection/);
    expect(onError.mock.calls[0]![0].detail).toEqual({ error: 'network' });
    expect($<HTMLButtonElement>(el, 'button[type="submit"]')!.disabled).toBe(false);
  });
});
