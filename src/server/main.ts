/**
 * Apps Script entry points. scripts/build.mjs bundles this file into an IIFE
 * named NOK and adds top-level stubs (doPost, onOpen, …) that call into it,
 * because Apps Script only discovers top-level function declarations.
 */
import { SCHEMA_VERSION, parseMemberNumberMode, type FieldOptions } from '../shared/fields';
import { handleSubmission, type Deps, type ServerConfig } from './handler';
import { fromSheetCell } from './sanitize';
import {
  appendRecord,
  deleteMemberRows,
  ensureSheets,
  findMemberRows,
  removeSupersededRows,
} from './sheet';
import { verifyTurnstile } from './turnstile';

const PROP = {
  clubName: 'CLUB_NAME',
  turnstileSecret: 'TURNSTILE_SECRET',
  allowedHostnames: 'ALLOWED_HOSTNAMES',
  memberNumberMode: 'MEMBER_NUMBER_MODE',
  notifyEmail: 'NOTIFY_EMAIL',
} as const;

const MENU = 'Next of Kin';

export function parseHostnames(value: string): string[] {
  return value
    .split(/[\s,]+/)
    .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
    .filter(Boolean);
}

function readConfig(): ServerConfig {
  const props = PropertiesService.getScriptProperties();
  return {
    clubName: props.getProperty(PROP.clubName) ?? '',
    turnstileSecret: props.getProperty(PROP.turnstileSecret) ?? '',
    allowedHostnames: parseHostnames(props.getProperty(PROP.allowedHostnames) ?? ''),
    memberNumberMode: parseMemberNumberMode(props.getProperty(PROP.memberNumberMode)),
    notifyEmail: props.getProperty(PROP.notifyEmail) ?? '',
  };
}

function fieldOptions(config: ServerConfig): FieldOptions {
  return { memberNumber: config.memberNumberMode };
}

function sha256Hex(value: string): string {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8)
    .map((b) => ((b + 256) % 256).toString(16).padStart(2, '0'))
    .join('');
}

function json(data: unknown): GoogleAppsScript.Content.TextOutput {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

export function doPost(e: GoogleAppsScript.Events.DoPost): GoogleAppsScript.Content.TextOutput {
  const config = readConfig();
  const cache = CacheService.getScriptCache();
  const deps: Deps = {
    config,
    now: () => new Date(),
    verifyTurnstile,
    cache: {
      get: (k) => cache.get(k),
      put: (k, v, ttl) => cache.put(k, v, ttl),
    },
    withLock: (fn) => {
      const lock = LockService.getScriptLock();
      lock.waitLock(10_000);
      try {
        return fn();
      } finally {
        lock.releaseLock();
      }
    },
    appendRecord: (record) => appendRecord(record, fieldOptions(config)),
    hash: sha256Hex,
    notify: () => {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      // Deliberately no personal information in the email.
      MailApp.sendEmail(
        config.notifyEmail,
        `New emergency details submission${config.clubName ? ` for ${config.clubName}` : ''}`,
        `A member has submitted their emergency details.\n\nOpen the sheet to view them:\n${ss.getUrl()}`,
      );
    },
    log: (m) => console.log(m),
  };
  const body = e?.postData?.contents ?? '';
  return json(handleSubmission(body, deps));
}

/** Health check. Visiting the web app URL in a browser shows whether it is configured. */
export function doGet(): GoogleAppsScript.Content.TextOutput {
  const config = readConfig();
  return json({
    ok: true,
    service: 'next-of-kin',
    schemaVersion: SCHEMA_VERSION,
    configured: config.turnstileSecret !== '',
    memberNumber: config.memberNumberMode,
  });
}

export function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu(MENU)
    .addItem('Configure…', 'nokConfigure')
    .addItem('Set up sheets', 'nokSetup')
    .addSeparator()
    .addItem('Remove superseded entries…', 'nokRemoveSuperseded')
    .addItem('Delete a member…', 'nokDeleteMember')
    .addItem("Export a member's data…", 'nokExportMember')
    .addToUi();
}

export function setup(): void {
  ensureSheets(fieldOptions(readConfig()));
}

export function menuSetup(): void {
  setup();
  SpreadsheetApp.getUi().alert('The Submissions, Current and Lookup sheets are ready.');
}

/** Prompts for one setting. Returns null if the user cancelled. */
function ask(
  ui: GoogleAppsScript.Base.Ui,
  title: string,
  message: string,
  current: string,
  { secret = false } = {},
): string | null {
  const shown = secret ? (current ? '(set; leave blank to keep it)' : '(not set)') : current || '(not set)';
  const res = ui.prompt(title, `${message}\n\nCurrent value: ${shown}`, ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return null;
  const text = res.getResponseText().trim();
  return text === '' ? current : text;
}

export function menuConfigure(): void {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const get = (k: string) => props.getProperty(k) ?? '';

  const clubName = ask(ui, 'Club name', 'Your club name, as members know it.', get(PROP.clubName));
  if (clubName === null) return;
  const secret = ask(
    ui,
    'Turnstile secret key',
    'The secret key from your Cloudflare Turnstile widget (not the site key).',
    get(PROP.turnstileSecret),
    { secret: true },
  );
  if (secret === null) return;
  const hosts = ask(
    ui,
    'Allowed websites',
    'The website hostnames the form is embedded on, separated by commas.\nFor example: myclub.co.za, www.myclub.co.za',
    get(PROP.allowedHostnames),
  );
  if (hosts === null) return;
  let mode = ask(
    ui,
    'Membership numbers',
    'Does your club use membership numbers?\nType off, optional or required. Use "off" if your club does not have them.',
    get(PROP.memberNumberMode) || 'off',
  );
  if (mode === null) return;
  mode = parseMemberNumberMode(mode);
  const notify = ask(
    ui,
    'Notification email (optional)',
    'An address to email when a new submission arrives. The email contains no personal details.\nType "none" to turn notifications off.',
    get(PROP.notifyEmail),
  );
  if (notify === null) return;

  props.setProperties({
    [PROP.clubName]: clubName,
    [PROP.turnstileSecret]: secret,
    [PROP.allowedHostnames]: parseHostnames(hosts).join(','),
    [PROP.memberNumberMode]: mode,
    [PROP.notifyEmail]: notify.toLowerCase() === 'none' ? '' : notify,
  });
  setup();
  ui.alert(
    'Saved',
    `Settings saved.\n\nMembership numbers: ${mode}. Set member-number="${mode}" on the <nok-form> element on your website to match.`,
    ui.ButtonSet.OK,
  );
}

export function menuRemoveSuperseded(): void {
  const ui = SpreadsheetApp.getUi();
  const ok = ui.alert(
    'Remove superseded entries',
    'This permanently deletes older submissions from members who have since submitted updated details. ' +
      "Each member's latest submission is kept. Continue?",
    ui.ButtonSet.YES_NO,
  );
  if (ok !== ui.Button.YES) return;
  const removed = withScriptLock(removeSupersededRows);
  ui.alert(`Removed ${removed} superseded ${removed === 1 ? 'entry' : 'entries'}.`);
}

function promptEmail(ui: GoogleAppsScript.Base.Ui, title: string): string | null {
  const res = ui.prompt(title, "The member's email address:", ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return null;
  const email = res.getResponseText().trim();
  return email || null;
}

export function menuDeleteMember(): void {
  const ui = SpreadsheetApp.getUi();
  const email = promptEmail(ui, 'Delete a member');
  if (!email) return;
  const { rows } = findMemberRows(email);
  if (rows.length === 0) {
    ui.alert(`No submissions found for ${email}.`);
    return;
  }
  const ok = ui.alert(
    'Delete a member',
    `Permanently delete ${rows.length} submission${rows.length === 1 ? '' : 's'} for ${email}?\n\n` +
      'Note: Google Sheets version history still holds old copies. See the POPIA guide for how to handle this.',
    ui.ButtonSet.YES_NO,
  );
  if (ok !== ui.Button.YES) return;
  const deleted = withScriptLock(() => deleteMemberRows(email));
  ui.alert(`Deleted ${deleted} submission${deleted === 1 ? '' : 's'} for ${email}.`);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function menuExportMember(): void {
  const ui = SpreadsheetApp.getUi();
  const email = promptEmail(ui, "Export a member's data");
  if (!email) return;
  const { headers, rows } = findMemberRows(email);
  if (rows.length === 0) {
    ui.alert(`No submissions found for ${email}.`);
    return;
  }
  const tz = Session.getScriptTimeZone();
  const sections = rows.map((r, n) => {
    const items = headers
      .map((h, i) => {
        const v = r.values[i];
        const text = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm') : fromSheetCell(v);
        return text ? `${h}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');
    return `Submission ${n + 1} of ${rows.length}\n${items}`;
  });
  const text = sections.join('\n\n');
  const html = HtmlService.createHtmlOutput(
    `<p style="font-family:sans-serif">Copy this into your reply to the member's access request. ` +
      `Only send it to the member's own email address.</p>` +
      `<textarea style="width:100%;height:340px;font-family:monospace" readonly>${escapeHtml(text)}</textarea>`,
  )
    .setWidth(640)
    .setHeight(460);
  ui.showModalDialog(html, `Data held for ${email}`);
}

function withScriptLock<T>(fn: () => T): T {
  const lock = LockService.getScriptLock();
  lock.waitLock(30_000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}
