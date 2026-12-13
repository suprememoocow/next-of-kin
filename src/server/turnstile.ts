import type { TurnstileResult } from './handler';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Calls Cloudflare's siteverify endpoint from Apps Script. */
export function verifyTurnstile(token: string, secret: string): TurnstileResult {
  const res = UrlFetchApp.fetch(SITEVERIFY_URL, {
    method: 'post',
    payload: { secret, response: token },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    return { success: false, errorCodes: [`http-${res.getResponseCode()}`] };
  }
  const data = JSON.parse(res.getContentText()) as {
    success?: boolean;
    hostname?: string;
    'error-codes'?: string[];
  };
  return {
    success: data.success === true,
    ...(data.hostname !== undefined ? { hostname: data.hostname } : {}),
    errorCodes: data['error-codes'] ?? [],
  };
}
