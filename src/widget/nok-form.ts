import { CONSENTS, CONSENT_VERSION, consentText } from '../shared/consent';
import {
  FIELDS,
  SCHEMA_VERSION,
  SECTIONS,
  parseMemberNumberMode,
  resolveFields,
  type FieldDef,
} from '../shared/fields';
import { validateSubmission, type Payload } from '../shared/validate';
import { styles } from './styles';
import { loadTurnstile, type TurnstileApi } from './turnstile';

const REQUIRED_ATTRIBUTES = ['endpoint', 'turnstile-sitekey', 'club-name', 'privacy-url', 'contact-email'] as const;

export interface SubmittedDetail {
  submissionId: string;
}
export interface ErrorDetail {
  error: string;
}

type ServerResponse =
  | { ok: true }
  | { ok: false; error: string; message?: string; errors?: Record<string, string> };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function newSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Latest date of birth allowed for an 18-year-old, as YYYY-MM-DD. */
function maxBirthDate(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

export class NokForm extends HTMLElement {
  static readonly observedAttributes = [
    ...REQUIRED_ATTRIBUTES,
    'member-number',
    'member-number-label',
    'success-message',
    'submit-label',
  ];

  /** Overridable for tests. */
  static loadTurnstile: () => Promise<TurnstileApi> = () => loadTurnstile();

  readonly #root: ShadowRoot;
  #fields: FieldDef[] = [];
  #startedAt = Date.now();
  #submissionId = newSubmissionId();
  #turnstile: TurnstileApi | null = null;
  #turnstileId: string | null = null;
  #turnstileSitekey = '';
  #turnstileHost: HTMLDivElement | null = null;
  #token: string | null = null;
  #waitingForToken = false;
  #submitting = false;
  #rendered = false;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    this.#render();
  }

  disconnectedCallback(): void {
    if (this.#turnstile && this.#turnstileId) this.#turnstile.remove(this.#turnstileId);
    this.#turnstileId = null;
    this.#turnstileSitekey = '';
  }

  attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
    if (this.#rendered && oldValue !== newValue && !this.#submitting) this.#render();
  }

  get #clubName(): string {
    return this.getAttribute('club-name')?.trim() ?? '';
  }

  #render(): void {
    if (!this.isConnected) return;
    this.#rendered = true;

    const missing = REQUIRED_ATTRIBUTES.filter((a) => !this.getAttribute(a)?.trim());
    if (missing.length > 0) {
      const message = `<nok-form> is missing required attribute${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`;
      console.error(message);
      this.#root.innerHTML = `<style>${styles}</style><p class="config-error" part="status">${esc(
        'This form is not set up correctly. ' + message,
      )}</p>`;
      return;
    }

    this.#fields = resolveFields({
      memberNumber: parseMemberNumberMode(this.getAttribute('member-number')),
      memberNumberLabel: this.getAttribute('member-number-label') ?? '',
    });

    const sections = SECTIONS.filter((s) => s.id !== 'consent')
      .map((section) => {
        const fields = this.#fields.filter((f) => f.section === section.id);
        if (fields.length === 0) return '';
        return `
          <fieldset part="fieldset" data-section="${section.id}">
            <legend part="legend">${esc(section.title)}</legend>
            ${section.description ? `<p class="section-desc" part="hint">${esc(section.description)}</p>` : ''}
            ${fields.map((f) => this.#fieldHtml(f)).join('')}
          </fieldset>`;
      })
      .join('');

    const privacyUrl = this.getAttribute('privacy-url')!;
    const consents = CONSENTS.map((c) => {
      const id = `nok-${c.id}`;
      const link = c.linkPrivacyNotice
        ? ` <a href="${esc(privacyUrl)}" target="_blank" rel="noopener">Read the privacy notice</a> (opens in a new tab).`
        : '';
      return `
        <div class="field checkbox" part="field" data-field="${c.id}">
          <input part="checkbox" type="checkbox" id="${id}" name="${c.id}" required aria-describedby="${id}-error">
          <label part="label" for="${id}">${esc(consentText(c, this.#clubName))}${link}</label>
          <p class="error" part="error" id="${id}-error" hidden></p>
        </div>`;
    }).join('');

    const contactEmail = this.getAttribute('contact-email')!;
    this.#root.innerHTML = `
      <style>${styles}</style>
      <form part="form" novalidate>
        <p class="intro" part="intro">
          ${esc(this.#clubName)} will only use these details if you are injured or unwell at a club activity.
          Only club organisers can see them. To update your details, submit this form again.
          To have them deleted, email <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>.
        </p>
        <p class="required-note">Fields marked <span class="req" aria-hidden="true">*</span><span class="visually-hidden">with an asterisk</span> are required.</p>
        <div class="summary" part="error-summary" role="alert" tabindex="-1" hidden>
          <p>Please correct the following:</p>
          <ul></ul>
        </div>
        ${sections}
        <fieldset part="fieldset" data-section="consent">
          <legend part="legend">Consent</legend>
          ${consents}
        </fieldset>
        <div class="visually-hidden" aria-hidden="true">
          <label>Leave this field empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label>
        </div>
        <slot name="turnstile"></slot>
        <div class="actions">
          <button part="button" type="submit">${esc(this.getAttribute('submit-label') || 'Save my details')}</button>
          <p class="status" part="status" role="status" aria-live="polite"></p>
        </div>
      </form>
      <div class="success" part="success" tabindex="-1" hidden>
        <p class="title">Thank you</p>
        <p>${esc(this.getAttribute('success-message') || `Your emergency details have been saved and shared with ${this.#clubName}.`)}</p>
        <button part="button" type="button" class="secondary" data-action="again">Submit again</button>
      </div>`;
    const form = this.#form;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.#submit();
    });
    form.addEventListener('input', (e) => this.#clearFieldError(e.target as HTMLElement));
    form.addEventListener('change', (e) => this.#clearFieldError(e.target as HTMLElement));
    this.#root.querySelector('.summary')!.addEventListener('click', (e) => {
      const link = (e.target as HTMLElement).closest('a[data-target]');
      if (!link) return;
      e.preventDefault();
      this.#root.getElementById(link.getAttribute('data-target')!)?.focus();
    });
    this.#root.querySelector('[data-action="again"]')!.addEventListener('click', () => this.#showForm());

    this.#startedAt = Date.now();
    void this.#setupTurnstile();
  }

  #fieldHtml(f: FieldDef): string {
    const id = `nok-${f.id}`;
    const describedBy = [f.hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' ');
    const attrs = [
      `id="${id}"`,
      `name="${f.id}"`,
      `part="input${f.type === 'select' ? ' select' : f.type === 'textarea' ? ' textarea' : ''}"`,
      `aria-describedby="${describedBy}"`,
      f.required ? 'required aria-required="true"' : '',
      f.autocomplete ? `autocomplete="${f.autocomplete}"` : '',
      f.type !== 'select' && f.type !== 'date' ? `maxlength="${f.maxLength}"` : '',
    ]
      .filter(Boolean)
      .join(' ');

    let control: string;
    switch (f.type) {
      case 'textarea':
        control = `<textarea ${attrs} rows="3"></textarea>`;
        break;
      case 'select':
        control = `<select ${attrs}><option value="">Choose…</option>${(f.options ?? [])
          .map((o) => `<option value="${esc(o)}">${esc(o)}</option>`)
          .join('')}</select>`;
        break;
      case 'date':
        control = `<input type="date" ${attrs} max="${maxBirthDate()}">`;
        break;
      case 'tel':
        control = `<input type="tel" inputmode="tel" ${attrs}>`;
        break;
      case 'email':
        control = `<input type="email" inputmode="email" spellcheck="false" ${attrs}>`;
        break;
      default:
        control = `<input type="text" ${attrs}>`;
    }

    return `
      <div class="field${f.type === 'textarea' ? ' wide' : ''}" part="field" data-field="${f.id}">
        <label part="label" for="${id}">${esc(f.label)}${f.required ? '<span class="req" aria-hidden="true">*</span>' : ''}</label>
        ${control}
        ${f.hint ? `<p class="hint" part="hint" id="${id}-hint">${esc(f.hint)}</p>` : ''}
        <p class="error" part="error" id="${id}-error" hidden></p>
      </div>`;
  }

  get #form(): HTMLFormElement {
    return this.#root.querySelector('form')!;
  }

  // ---- Turnstile ---------------------------------------------------------

  async #setupTurnstile(): Promise<void> {
    const sitekey = this.getAttribute('turnstile-sitekey')!.trim();
    if (this.#turnstileId && this.#turnstileSitekey === sitekey) return;

    // Turnstile renders into light DOM, shown through <slot name="turnstile">.
    // It doesn't work reliably when rendered inside a shadow root.
    if (!this.#turnstileHost) {
      this.#turnstileHost = document.createElement('div');
      this.#turnstileHost.slot = 'turnstile';
      this.appendChild(this.#turnstileHost);
    }

    try {
      const api = await NokForm.loadTurnstile();
      if (!this.isConnected) return;
      if (this.#turnstileId) api.remove(this.#turnstileId);
      this.#turnstile = api;
      this.#turnstileSitekey = sitekey;
      this.#token = null;
      this.#turnstileId =
        api.render(this.#turnstileHost, {
          sitekey,
          action: 'nok-submit',
          appearance: 'interaction-only',
          theme: (this.getAttribute('turnstile-theme') as 'auto' | 'light' | 'dark' | null) ?? 'auto',
          'response-field': false,
          callback: (token) => {
            this.#token = token;
            if (this.#waitingForToken) {
              this.#waitingForToken = false;
              void this.#submit();
            }
          },
          'expired-callback': () => {
            this.#token = null;
          },
          'error-callback': () => {
            this.#token = null;
            if (this.#waitingForToken) {
              this.#waitingForToken = false;
              this.#setStatus('The spam check could not be completed. Please refresh the page and try again.', true);
            }
          },
        }) ?? null;
    } catch {
      this.#setStatus(
        'The spam check could not load. Check your internet connection, or turn off content blockers for this site, then refresh the page.',
        true,
      );
    }
  }

  #resetTurnstile(): void {
    this.#token = null;
    if (this.#turnstile && this.#turnstileId) this.#turnstile.reset(this.#turnstileId);
  }

  // ---- Submission --------------------------------------------------------

  #collect(): Payload {
    const payload: Payload = {};
    const form = this.#form;
    for (const f of this.#fields) {
      const el = form.elements.namedItem(f.id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (!el) continue;
      payload[f.id] = f.type === 'checkbox' ? (el as HTMLInputElement).checked : el.value;
    }
    return payload;
  }

  async #submit(): Promise<void> {
    if (this.#submitting) return;
    const payload = this.#collect();
    const { errors } = validateSubmission(payload, this.#fields);
    this.#showErrors(errors);
    if (Object.keys(errors).length > 0) {
      this.#setStatus('');
      this.#emitError('invalid');
      return;
    }

    if (!this.#token) {
      // Turnstile usually finishes in the background before people reach the
      // button. If it hasn't, submit automatically once it does.
      this.#waitingForToken = true;
      this.#setStatus('Checking you are not a robot…');
      return;
    }

    this.#setSubmitting(true);
    this.#setStatus('Saving your details…');
    const form = this.#form;
    const body = JSON.stringify({
      ...payload,
      website: (form.elements.namedItem('website') as HTMLInputElement).value,
      elapsedMs: Date.now() - this.#startedAt,
      submissionId: this.#submissionId,
      consentVersion: CONSENT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      turnstileToken: this.#token,
    });

    let result: ServerResponse;
    try {
      const res = await fetch(this.getAttribute('endpoint')!, {
        method: 'POST',
        // text/plain keeps this a "simple" CORS request, which Apps Script requires.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body,
        redirect: 'follow',
        credentials: 'omit',
      });
      result = (await res.json()) as ServerResponse;
    } catch {
      result = {
        ok: false,
        error: 'network',
        message: 'We could not reach the server. Check your internet connection and try again.',
      };
    } finally {
      this.#setSubmitting(false);
    }

    // Turnstile tokens are single use.
    this.#resetTurnstile();

    if (result.ok) {
      this.#onSuccess();
      return;
    }
    if (result.errors) this.#showErrors(result.errors);
    this.#setStatus(result.message || 'Something went wrong. Please try again.', true);
    this.#emitError(result.error);
  }

  #onSuccess(): void {
    const submissionId = this.#submissionId;
    this.#form.reset();
    this.#submissionId = newSubmissionId();
    this.#setStatus('');
    this.#form.hidden = true;
    const success = this.#root.querySelector<HTMLElement>('.success')!;
    success.hidden = false;
    success.focus();
    this.dispatchEvent(
      new CustomEvent<SubmittedDetail>('nok-submitted', { bubbles: true, composed: true, detail: { submissionId } }),
    );
  }

  #showForm(): void {
    this.#root.querySelector<HTMLElement>('.success')!.hidden = true;
    this.#form.hidden = false;
    this.#startedAt = Date.now();
    this.#root.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }

  #emitError(error: string): void {
    this.dispatchEvent(new CustomEvent<ErrorDetail>('nok-error', { bubbles: true, composed: true, detail: { error } }));
  }

  #setSubmitting(on: boolean): void {
    this.#submitting = on;
    const button = this.#form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    button.disabled = on;
    this.#form.setAttribute('aria-busy', String(on));
  }

  #setStatus(message: string, isError = false): void {
    const status = this.#root.querySelector<HTMLElement>('.status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  }

  // ---- Errors ------------------------------------------------------------

  #showErrors(errors: Record<string, string>): void {
    const root = this.#root;
    for (const el of root.querySelectorAll<HTMLElement>('[aria-invalid]')) el.removeAttribute('aria-invalid');
    for (const el of root.querySelectorAll<HTMLElement>('.error')) {
      el.hidden = true;
      el.textContent = '';
    }

    const summary = root.querySelector<HTMLElement>('.summary')!;
    const list = summary.querySelector('ul')!;
    list.replaceChildren();
    const ids = Object.keys(errors);
    if (ids.length === 0) {
      summary.hidden = true;
      return;
    }

    // Report errors in form order, including any for fields this page doesn't
    // show (e.g. the server requires a member number but the embed hides it).
    const order = FIELDS.map((f) => f.id);
    ids.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    for (const id of ids) {
      const message = errors[id]!;
      const input = root.getElementById(`nok-${id}`);
      const errorEl = root.getElementById(`nok-${id}-error`);
      if (input) input.setAttribute('aria-invalid', 'true');
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
      const li = document.createElement('li');
      const name = this.#errorLabel(id);
      if (input) {
        const a = document.createElement('a');
        a.href = `#nok-${id}`;
        a.dataset.target = `nok-${id}`;
        a.textContent = `${name}: ${message}`;
        li.append(a);
      } else {
        li.textContent =
          id === 'memberNumber'
            ? `${name}: the club requires this, but the form on this page doesn't ask for it. Please let the club know.`
            : `${name}: ${message}`;
      }
      list.append(li);
    }
    summary.hidden = false;
    summary.focus();
  }

  #errorLabel(id: string): string {
    const field = this.#fields.find((f) => f.id === id) ?? FIELDS.find((f) => f.id === id);
    if (!field) return id;
    if (field.type === 'checkbox') return CONSENTS.find((c) => c.id === id)?.shortLabel ?? 'Consent';
    const section = SECTIONS.find((s) => s.id === field.section);
    return section && section.id !== 'member' ? `${section.title}: ${field.label}` : field.label;
  }

  #clearFieldError(target: HTMLElement): void {
    if (target.getAttribute('aria-invalid') !== 'true') return;
    target.removeAttribute('aria-invalid');
    const errorEl = this.#root.getElementById(`${target.id}-error`);
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = '';
    }
  }
}
