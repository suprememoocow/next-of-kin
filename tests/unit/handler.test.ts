import { describe, expect, it, vi } from 'vitest';
import {
  EMAIL_LIMIT_PER_WINDOW,
  GLOBAL_LIMIT_PER_MINUTE,
  MAX_BODY_BYTES,
  handleSubmission,
  type Deps,
  type ServerConfig,
  type TurnstileResult,
} from '../../src/server/handler';
import { validPayload } from './fixtures';

const NOW = new Date('2026-12-13T10:00:00Z');

function makeDeps(overrides: { config?: Partial<ServerConfig>; turnstile?: TurnstileResult } = {}) {
  const records: Record<string, unknown>[] = [];
  const store = new Map<string, string>();
  const notify = vi.fn();
  const verifyTurnstile = vi.fn((): TurnstileResult => overrides.turnstile ?? { success: true, hostname: 'myclub.co.za' });
  const deps: Deps = {
    config: {
      clubName: 'Test Harriers',
      turnstileSecret: 'secret',
      allowedHostnames: ['myclub.co.za'],
      memberNumberMode: 'off',
      notifyEmail: '',
      ...overrides.config,
    },
    now: () => NOW,
    verifyTurnstile,
    cache: { get: (k) => store.get(k) ?? null, put: (k, v) => void store.set(k, v) },
    withLock: (fn) => fn(),
    appendRecord: (r) => void records.push(r),
    hash: (v) => `h(${v})`,
    notify,
  };
  return { deps, records, store, notify, verifyTurnstile };
}

let counter = 0;
function body(overrides: Record<string, unknown> = {}): string {
  counter += 1;
  return JSON.stringify({
    ...validPayload(),
    website: '',
    elapsedMs: 15000,
    submissionId: `sub-${counter}`,
    consentVersion: '2026-12-13',
    turnstileToken: 'tok',
    ...overrides,
  });
}

describe('handleSubmission', () => {
  it('stores a valid submission', () => {
    const { deps, records } = makeDeps();
    expect(handleSubmission(body({ submissionId: 'abc-123' }), deps)).toEqual({ ok: true });
    expect(records).toHaveLength(1);
    const r = records[0]!;
    expect(r.Timestamp).toEqual(NOW);
    expect(r['Submission ID']).toBe('abc-123');
    expect(r['Full name']).toBe("'Thandi Nkosi");
    expect(r.Email).toBe("'thandi@example.co.za");
    expect(r.Mobile).toBe("'082 123 4567");
    expect(r['Consent: processing']).toBe("'Yes");
    expect(r['Consent version']).toBe('2026-12-13');
    expect(r['Schema version']).toBe(1);
    expect(r).not.toHaveProperty('Member number');
  });

  it('escapes formula injection', () => {
    const { deps, records } = makeDeps();
    handleSubmission(body({ medicalNotes: '=IMPORTRANGE("x","y")' }), deps);
    expect(records[0]!['Medical notes']).toBe(`''=IMPORTRANGE("x","y")`);
  });

  it('rejects oversized bodies', () => {
    const { deps, records } = makeDeps();
    const res = handleSubmission(body({ medicalNotes: 'é'.repeat(MAX_BODY_BYTES / 2) }), deps);
    expect(res).toMatchObject({ ok: false, error: 'too_large' });
    expect(records).toHaveLength(0);
  });

  it.each(['not json', '[]', 'null', '"str"'])('rejects malformed body %j', (raw) => {
    const { deps } = makeDeps();
    expect(handleSubmission(raw, deps)).toMatchObject({ ok: false, error: 'bad_request' });
  });

  it('pretends to accept honeypot submissions without storing them', () => {
    const { deps, records, verifyTurnstile } = makeDeps();
    expect(handleSubmission(body({ website: 'http://spam.example' }), deps)).toEqual({ ok: true });
    expect(records).toHaveLength(0);
    expect(verifyTurnstile).not.toHaveBeenCalled();
  });

  it('rejects submissions filled in too quickly', () => {
    const { deps, records } = makeDeps();
    expect(handleSubmission(body({ elapsedMs: 900 }), deps)).toMatchObject({ ok: false, error: 'too_fast' });
    expect(handleSubmission(body({ elapsedMs: 'soon' }), deps)).toMatchObject({ ok: false, error: 'too_fast' });
    expect(records).toHaveLength(0);
  });

  it('requires a well-formed submission id', () => {
    const { deps } = makeDeps();
    expect(handleSubmission(body({ submissionId: '=x' }), deps)).toMatchObject({ error: 'bad_request' });
  });

  it('reports when the sheet is not configured', () => {
    const { deps } = makeDeps({ config: { turnstileSecret: '' } });
    expect(handleSubmission(body(), deps)).toMatchObject({ ok: false, error: 'not_configured' });
  });

  it('rejects missing or failed captcha tokens', () => {
    const missing = makeDeps();
    expect(handleSubmission(body({ turnstileToken: '' }), missing.deps)).toMatchObject({ error: 'captcha' });

    const failed = makeDeps({ turnstile: { success: false, errorCodes: ['invalid-input-response'] } });
    expect(handleSubmission(body(), failed.deps)).toMatchObject({ error: 'captcha' });
    expect(failed.records).toHaveLength(0);
  });

  it('rejects tokens issued for another website', () => {
    const { deps, records } = makeDeps({ turnstile: { success: true, hostname: 'evil.example' } });
    expect(handleSubmission(body(), deps)).toMatchObject({ ok: false, error: 'captcha' });
    expect(records).toHaveLength(0);
  });

  it('skips the hostname check when no hostnames are configured', () => {
    const { deps } = makeDeps({ config: { allowedHostnames: [] }, turnstile: { success: true, hostname: 'any.example' } });
    expect(handleSubmission(body(), deps)).toEqual({ ok: true });
  });

  it('returns field errors for invalid data', () => {
    const { deps, records } = makeDeps();
    const res = handleSubmission(body({ email: 'bad', consentAdult: false }), deps);
    expect(res).toMatchObject({ ok: false, error: 'invalid' });
    expect(res.ok === false && Object.keys(res.errors ?? {}).sort()).toEqual(['consentAdult', 'email']);
    expect(records).toHaveLength(0);
  });

  describe('member numbers', () => {
    it('drops a submitted member number when the club has them off', () => {
      const { deps, records } = makeDeps({ config: { memberNumberMode: 'off' } });
      expect(handleSubmission(body({ memberNumber: 'X-1' }), deps)).toEqual({ ok: true });
      expect(records[0]).not.toHaveProperty('Member number');
    });

    it('stores an optional member number when given', () => {
      const { deps, records } = makeDeps({ config: { memberNumberMode: 'optional' } });
      handleSubmission(body({ memberNumber: 'X-1' }), deps);
      handleSubmission(body({ email: 'other@example.com' }), deps);
      expect(records.map((r) => r['Member number'])).toEqual(["'X-1", '']);
    });

    it('rejects a missing member number when the club requires it', () => {
      const { deps, records } = makeDeps({ config: { memberNumberMode: 'required' } });
      const res = handleSubmission(body(), deps);
      expect(res).toMatchObject({ ok: false, error: 'invalid', errors: { memberNumber: expect.any(String) } });
      expect(records).toHaveLength(0);
    });
  });

  it('treats a retried submission id as already stored', () => {
    const { deps, records } = makeDeps();
    const raw = body({ submissionId: 'retry-1' });
    expect(handleSubmission(raw, deps)).toEqual({ ok: true });
    expect(handleSubmission(raw, deps)).toEqual({ ok: true });
    expect(records).toHaveLength(1);
  });

  it('rate-limits repeated submissions for one email', () => {
    const { deps, records } = makeDeps();
    for (let i = 0; i < EMAIL_LIMIT_PER_WINDOW; i++) {
      expect(handleSubmission(body(), deps)).toEqual({ ok: true });
    }
    expect(handleSubmission(body(), deps)).toMatchObject({ ok: false, error: 'rate_limited' });
    expect(handleSubmission(body({ email: 'someone.else@example.com' }), deps)).toEqual({ ok: true });
    expect(records).toHaveLength(EMAIL_LIMIT_PER_WINDOW + 1);
  });

  it('rate-limits bursts across all members', () => {
    const { deps, records } = makeDeps();
    for (let i = 0; i < GLOBAL_LIMIT_PER_MINUTE; i++) {
      expect(handleSubmission(body({ email: `m${i}@example.com` }), deps)).toEqual({ ok: true });
    }
    expect(handleSubmission(body({ email: 'late@example.com' }), deps)).toMatchObject({ error: 'rate_limited' });
    expect(records).toHaveLength(GLOBAL_LIMIT_PER_MINUTE);
  });

  it('reports busy when the lock cannot be obtained', () => {
    const { deps, records } = makeDeps();
    deps.withLock = () => {
      throw new Error('Lock timeout');
    };
    expect(handleSubmission(body(), deps)).toMatchObject({ ok: false, error: 'busy' });
    expect(records).toHaveLength(0);
  });

  it('sends a notification only when configured and a row was stored', () => {
    const off = makeDeps();
    handleSubmission(body(), off.deps);
    expect(off.notify).not.toHaveBeenCalled();

    const on = makeDeps({ config: { notifyEmail: 'captain@example.com' } });
    const raw = body();
    handleSubmission(raw, on.deps);
    handleSubmission(raw, on.deps); // idempotent retry: no second email
    expect(on.notify).toHaveBeenCalledTimes(1);
  });

  it('still succeeds if the notification fails', () => {
    const { deps, records, notify } = makeDeps({ config: { notifyEmail: 'captain@example.com' } });
    notify.mockImplementation(() => {
      throw new Error('quota');
    });
    expect(handleSubmission(body(), deps)).toEqual({ ok: true });
    expect(records).toHaveLength(1);
  });
});
