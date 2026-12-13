# Next of Kin

An emergency details form that small South African activity clubs (running, cycling, hiking…) can embed on their own website. Members submit their emergency contacts, medical aid and relevant medical information. The details go straight into a Google Sheet that only the club's organisers can open, so they can look someone up quickly after an accident.

- **No servers to run.** Each club's form posts directly to a Google Apps Script attached to the club's own Sheet.
- **Matches the club's website.** It's a single `<script>` plus a `<nok-form>` element, themed with CSS variables and `::part()`.
- **Spam protection** with Cloudflare Turnstile, a honeypot field, a minimum fill time and rate limits.
- **Designed with POPIA in mind:** explicit consent for health information, data minimisation (no ID numbers), access and deletion tools, and a privacy notice template.
- **Flexible for informal clubs.** Membership numbers are off unless the club turns them on.

![Two clubs embedding the form with different themes](docs/demo.png)

## For clubs

1. [Club setup guide](docs/club-setup.md): set up the Sheet, spam protection and website embed (about 15 minutes).
2. [Styling guide](docs/styling.md): match your club's branding.
3. [POPIA guide](docs/popia.md): what the club is responsible for.
4. [Privacy notice template](docs/privacy-notice-template.md).

```html
<script src="https://suprememoocow.github.io/next-of-kin/nok-form.js" defer></script>
<nok-form
  endpoint="https://script.google.com/macros/s/…/exec"
  turnstile-sitekey="0x4AAAA…"
  club-name="Magaliesberg Trail Runners"
  privacy-url="https://myclub.co.za/privacy"
  contact-email="committee@myclub.co.za"
></nok-form>
```

## How it works

```
Club website                        Club's Google account
┌────────────────────────────┐      ┌──────────────────────────────────────────┐
│ <script src=nok-form.js>   │ POST │ Apps Script web app (bound to the Sheet) │
│ <nok-form endpoint=…>      ├─────►│  honeypot / timing → Turnstile → validate│
│  shadow DOM, CSS variables │ JSON │  → rate limit → escape → append row      │
│  Turnstile (light DOM slot)│◄─────┤ Tabs: Submissions │ Current │ Lookup     │
└────────────────────────────┘      └──────────────────────────────────────────┘
```

- The widget sends `Content-Type: text/plain`, so the browser makes a "simple" CORS request with no preflight, which Apps Script can't answer. Apps Script replies with a redirect to `script.googleusercontent.com`, which allows any origin, so the widget can read the JSON response.
- Every value is written as text (quote-prefixed). Values that start with `= + - @` get a visible apostrophe, so they can never run as formulas, even after a CSV export.
- **Current** uses `SORTN` to show the newest submission per email address. **Lookup** searches name, email and phone.
- The form's fields are defined once in [`src/shared/fields.ts`](src/shared/fields.ts) and validated by the same code in the browser and in Apps Script.

## Development

Requires Node 24 (see `mise.toml`).

```sh
npm install
npm run dev        # demo at http://localhost:5173/demo/ with a mock Apps Script backend
npm test           # unit tests (Vitest; widget tests run in happy-dom)
npm run e2e        # build, then Playwright tests against the demo (desktop + mobile)
npm run typecheck
npm run build      # dist/nok-form.js and dist/apps-script/{Code.js,appsscript.json}
```

The dev server's `/mock-exec` endpoint runs the real `handleSubmission()` from `src/server/handler.ts` with in-memory storage. Rows it stored are listed at `/mock-exec/records`. Add `?memberNumber=optional|required` to the endpoint to simulate a club's setting.

### Layout

```
src/shared/    field schema, consent wording, validation (used by both sides)
src/widget/    <nok-form> custom element, styles, Turnstile loader
src/server/    Apps Script: handler (pure, tested), sheet helpers, entry points
scripts/       esbuild build: widget IIFE + Apps Script bundle with top-level stubs
demo/          demo pages (source and built bundle)
tests/unit/    Vitest
tests/e2e/     Playwright
docs/          guides for clubs
```

### Deploying the Apps Script with clasp

```sh
npm install -g @google/clasp
clasp login
cp apps-script/.clasp.json.example .clasp.json   # set scriptId (Apps Script → Project Settings)
npm run build && clasp push
```

Then create or update the web app deployment in the Apps Script editor (see the [setup guide](docs/club-setup.md#5-deploy-the-web-app)).

### Changing the form

- Add or change fields in `src/shared/fields.ts`. The server writes by header name, so new columns are added to existing Sheets on the right the next time someone submits or runs **Set up sheets**.
- If you change the meaning of the consent wording in `src/shared/consent.ts`, bump `CONSENT_VERSION`. Each row records which version the member agreed to.

### Publishing

On every push to `main`, CI runs the checks and publishes `dist/` to GitHub Pages. That hosts `nok-form.js`, `apps-script/Code.js` and `apps-script/appsscript.json`. Enable Pages with source **GitHub Actions** in the repository settings.

## Licence

[MIT](LICENSE)
