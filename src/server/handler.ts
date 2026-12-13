import { CONSENT_VERSION } from '../shared/consent';
import { META_HEADERS_AFTER, META_HEADERS_BEFORE, SCHEMA_VERSION, resolveFields, type MemberNumberMode } from '../shared/fields';
import { validateSubmission, type Payload } from '../shared/validate';
import { safeToken, toSheetCell } from './sanitize';

export const MAX_BODY_BYTES = 10 * 1024;
export const MIN_ELAPSED_MS = 3000;
export const GLOBAL_LIMIT_PER_MINUTE = 30;
export const EMAIL_LIMIT_PER_WINDOW = 3;
export const EMAIL_WINDOW_SECONDS = 10 * 60;
export const SUBMISSION_ID_TTL_SECONDS = 6 * 60 * 60;

export interface ServerConfig {
  clubName: string;
  turnstileSecret: string;
  /** Hostnames the form may be embedded on. Empty means rely on Turnstile's own domain list. */
  allowedHostnames: string[];
  memberNumberMode: MemberNumberMode;
  notifyEmail: string;
}

export interface TurnstileResult {
  success: boolean;
  hostname?: string;
  errorCodes?: string[];
}

export interface Cache {
  get(key: string): string | null;
  put(key: string, value: string, ttlSeconds: number): void;
}

export interface Deps {
  config: ServerConfig;
  now(): Date;
  verifyTurnstile(token: string, secret: string): TurnstileResult;
  cache: Cache;
  /** Runs `fn` while holding the script lock. Throws if the lock can't be obtained. */
  withLock<T>(fn: () => T): T;
  /** Appends one row. Keys are sheet headers. */
  appendRecord(record: Record<string, string | Date | number>): void;
  hash(value: string): string;
  notify?(): void;
  log?(message: string): void;
}

export type ErrorCode =
  | 'too_large'
  | 'bad_request'
  | 'too_fast'
  | 'not_configured'
  | 'captcha'
  | 'invalid'
  | 'rate_limited'
  | 'busy';

export type SubmissionResponse =
  | { ok: true }
  | { ok: false; error: ErrorCode; message: string; errors?: Record<string, string> };

function fail(error: ErrorCode, message: string, errors?: Record<string, string>): SubmissionResponse {
  return errors ? { ok: false, error, message, errors } : { ok: false, error, message };
}

const TRY_AGAIN = 'Something went wrong. Please refresh the page and try again.';

function byteLength(s: string): number {
  // Avoid TextEncoder, which Apps Script doesn't provide.
  return unescape(encodeURIComponent(s)).length;
}

export function handleSubmission(body: string, deps: Deps): SubmissionResponse {
  const { config } = deps;

  if (byteLength(body) > MAX_BODY_BYTES) {
    return fail('too_large', 'Your submission is too long. Please shorten some of your answers.');
  }

  let payload: Payload;
  try {
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    payload = parsed as Payload;
  } catch {
    return fail('bad_request', TRY_AGAIN);
  }

  // Honeypot: real people never see this field. Pretend success so bots learn nothing.
  if (typeof payload.website === 'string' && payload.website.trim() !== '') {
    deps.log?.('Honeypot filled; submission discarded.');
    return { ok: true };
  }

  const elapsed = Number(payload.elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed < MIN_ELAPSED_MS) {
    return fail('too_fast', 'That was quick! Please check your details and submit again.');
  }

  const submissionId = safeToken(payload.submissionId, 64);
  if (!submissionId) return fail('bad_request', TRY_AGAIN);

  if (!config.turnstileSecret) {
    deps.log?.('TURNSTILE_SECRET is not set. Run "Next of Kin > Configure" in the sheet.');
    return fail('not_configured', 'This form is not set up yet. Please let the club know.');
  }

  const token = typeof payload.turnstileToken === 'string' ? payload.turnstileToken : '';
  if (!token) return fail('captcha', 'Please complete the spam check and try again.');
  const captcha = deps.verifyTurnstile(token, config.turnstileSecret);
  if (!captcha.success) {
    deps.log?.(`Turnstile rejected: ${(captcha.errorCodes ?? []).join(',')}`);
    return fail('captcha', 'The spam check failed or expired. Please try again.');
  }
  if (config.allowedHostnames.length > 0) {
    const host = (captcha.hostname ?? '').toLowerCase();
    if (!config.allowedHostnames.includes(host)) {
      deps.log?.(`Turnstile hostname not allowed: ${host}`);
      return fail('captcha', 'This form cannot be used from this website.');
    }
  }

  const fields = resolveFields({ memberNumber: config.memberNumberMode });
  const { values, errors } = validateSubmission(payload, fields, deps.now());
  if (Object.keys(errors).length > 0) {
    return fail('invalid', 'Please correct the highlighted fields.', errors);
  }

  const consentVersion = safeToken(payload.consentVersion, 20) ?? CONSENT_VERSION;
  const emailKey = deps.hash(values.email ?? '');

  let stored = false;
  let response: SubmissionResponse;
  try {
    response = deps.withLock((): SubmissionResponse => {
      const idKey = `sub:${submissionId}`;
      // A retry of a submission we already stored (e.g. the response was lost).
      if (deps.cache.get(idKey)) return { ok: true };

      const now = deps.now();
      const minuteKey = `rl:global:${Math.floor(now.getTime() / 60000)}`;
      const globalCount = Number(deps.cache.get(minuteKey) ?? '0');
      if (globalCount >= GLOBAL_LIMIT_PER_MINUTE) {
        return fail('rate_limited', 'We are receiving a lot of submissions right now. Please try again in a minute.');
      }
      const emailRateKey = `rl:email:${emailKey}`;
      const emailCount = Number(deps.cache.get(emailRateKey) ?? '0');
      if (emailCount >= EMAIL_LIMIT_PER_WINDOW) {
        return fail('rate_limited', 'You have submitted this form several times recently. Please try again later.');
      }

      const record: Record<string, string | Date | number> = {
        [META_HEADERS_BEFORE[0]]: now,
        [META_HEADERS_BEFORE[1]]: submissionId,
        [META_HEADERS_AFTER[0]]: consentVersion,
        [META_HEADERS_AFTER[1]]: SCHEMA_VERSION,
      };
      for (const field of fields) {
        record[field.header] = toSheetCell(values[field.id] ?? '', field);
      }
      deps.appendRecord(record);
      stored = true;

      deps.cache.put(idKey, '1', SUBMISSION_ID_TTL_SECONDS);
      deps.cache.put(minuteKey, String(globalCount + 1), 120);
      // CacheService has no atomic increment or TTL refresh, so each new
      // submission restarts the window for that email address.
      deps.cache.put(emailRateKey, String(emailCount + 1), EMAIL_WINDOW_SECONDS);
      return { ok: true };
    });
  } catch (err) {
    deps.log?.(`Failed to store submission: ${String(err)}`);
    if (!stored) {
      return fail('busy', 'We could not save your details just now. Please try again in a moment.');
    }
    // The row was written; only cache bookkeeping failed.
    response = { ok: true };
  }

  if (stored) notifySafely(deps);
  return response;
}

/** Sends the optional notification. Kept separate so a mail failure can't lose a row. */
export function notifySafely(deps: Deps): void {
  if (!deps.config.notifyEmail || !deps.notify) return;
  try {
    deps.notify();
  } catch (err) {
    deps.log?.(`Notification failed: ${String(err)}`);
  }
}
