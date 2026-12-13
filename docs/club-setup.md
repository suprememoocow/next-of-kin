# Club setup guide

This guide is for the person setting up the emergency details form for a club. It takes about 15 minutes. You don't need to be a programmer, but you do need to be able to add some HTML to your club's website.

At the end you will have:

- a Google Sheet, owned by your club, that receives members' details;
- a form on your website where members fill them in;
- spam protection from Cloudflare Turnstile.

The member's browser sends their details straight to **your** Google Sheet. They don't pass through anyone else's servers.

Before you start, read the [POPIA guide](popia.md). Your club is legally responsible for this information.

---

## 1. Use a club Google account

Create the Sheet in a Google account that belongs to the **club**, not to a committee member personally, for example `emergency@myclub.co.za` or a free Gmail account such as `myclub.emergency@gmail.com`.

- Turn on **2-Step Verification** for this account (Google Account → Security).
- Store the password in a password manager that two committee members can reach, so the club never loses access when people change roles.

## 2. Create the Sheet and add the script

1. Signed in as the club account, create a new Google Sheet. Name it something like "Emergency details – DO NOT SHARE".
2. Open **Extensions → Apps Script**.
3. Click the ⚙️ **Project Settings** cog and tick **Show "appsscript.json" manifest file in editor**.
4. Go back to the **Editor** (`< >` icon):
   - Open `appsscript.json` and replace its contents with [`appsscript.json`](https://suprememoocow.github.io/next-of-kin/apps-script/appsscript.json).
   - Open `Code.gs` and replace its contents with [`Code.js`](https://suprememoocow.github.io/next-of-kin/apps-script/Code.js).
   - Click 💾 **Save**.
5. Close the Apps Script tab and **reload the Sheet**. After a few seconds a **Next of Kin** menu appears.

> Developers can use `clasp` instead. See the [README](../README.md#deploying-the-apps-script-with-clasp).

## 3. Create a Turnstile widget (spam protection)

1. Sign up for a free Cloudflare account at <https://dash.cloudflare.com>. You don't need to move your website to Cloudflare.
2. Go to **Turnstile → Add widget**.
3. Name it after your club, and add your website's hostname(s), e.g. `myclub.co.za` and `www.myclub.co.za`.
4. Choose **Managed** mode.
5. Copy the **Site Key** (public; goes on your website) and the **Secret Key** (private; goes in the Sheet only).

## 4. Configure the Sheet

In the Sheet, choose **Next of Kin → Configure…** and answer the prompts. The first time, Google asks you to authorise the script; see "Authorising the script" below.

| Prompt | What to enter |
| --- | --- |
| Club name | e.g. `Magaliesberg Trail Runners` |
| Turnstile secret key | The **Secret Key** from step 3 |
| Allowed websites | Your website hostnames, e.g. `myclub.co.za, www.myclub.co.za` |
| Membership numbers | `off` if your club doesn't use membership numbers (most informal clubs). `optional` or `required` if it does. |
| Notification email | Optional. An address to email when someone submits. The email contains no personal details. Type `none` to turn this off. |

Configure creates three tabs:

- **Submissions**: every submission, newest at the bottom. Don't edit it by hand.
- **Current**: each member's latest details, one row per member, sorted by name.
- **Lookup**: type part of a name, email or phone number in the yellow cell to find a member quickly. This works well in the Google Sheets phone app at an event.

You can run **Configure…** again at any time. Changing membership numbers from `off` to `optional` adds a column on the right. Existing data stays where it is.

### Authorising the script

Google shows a warning because the script was written for your club rather than published by Google. Click **Advanced → Go to (project name) (unsafe) → Allow**. The script asks for permission to:

- see and edit **this spreadsheet only**;
- connect to an external service (Cloudflare, to check the spam token);
- send email as you (only for the optional notification);
- show menus and prompts in the Sheet.

## 5. Deploy the web app

1. Open **Extensions → Apps Script** again.
2. Click **Deploy → New deployment**. Click the ⚙️ next to "Select type" and choose **Web app**.
3. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

"Anyone" means anyone can *send* to the form, just as anyone can fill in a form on your website. It does **not** give anyone access to the Sheet.

To check it works, open the Web app URL in your browser. You should see something like `{"ok":true,"service":"next-of-kin","configured":true,...}`.

> **Updating the script later:** after replacing `Code.gs` with a newer version, use **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. This keeps the same URL. Creating a *new* deployment instead would give you a new URL.

## 6. Add the form to your website

Paste this where you want the form to appear, replacing each value:

```html
<script src="https://suprememoocow.github.io/next-of-kin/nok-form.js" defer></script>

<nok-form
  endpoint="https://script.google.com/macros/s/XXXXXXXX/exec"
  turnstile-sitekey="0x4AAAAAAA..."
  club-name="Magaliesberg Trail Runners"
  privacy-url="https://myclub.co.za/privacy"
  contact-email="committee@myclub.co.za"
></nok-form>
```

| Attribute | Required | Meaning |
| --- | --- | --- |
| `endpoint` | yes | The Web app URL from step 5 |
| `turnstile-sitekey` | yes | The **Site Key** from step 3 |
| `club-name` | yes | Shown in the consent wording |
| `privacy-url` | yes | Your club's privacy notice. Start from the [template](privacy-notice-template.md). |
| `contact-email` | yes | Where members send update and deletion requests |
| `member-number` | no | `off` (default), `optional` or `required`. **Must match** what you chose in Configure. |
| `member-number-label` | no | Rename the field, e.g. `ASA licence number` or `parkrun barcode` |
| `success-message` | no | Text shown after a successful submission |
| `submit-label` | no | Button text (default "Save my details") |
| `turnstile-theme` | no | `auto` (default), `light` or `dark` |

To match your club's colours and fonts, see the [styling guide](styling.md).

You can also host `nok-form.js` on your own website instead of loading it from GitHub Pages. Download it from the link above and change the `src`.

### WordPress

Add a **Custom HTML** block to the page and paste the snippet. Some security plugins strip `<script>` tags. If that happens, put the `<script>` line in your theme's header with a plugin such as "WPCode" and keep only the `<nok-form>` element in the page.

### Squarespace

Add a **Code** block (Business plan or higher), set it to HTML and paste the snippet.

### Wix and other site builders

Use the site builder's "Embed HTML" or "Custom code" element. Wix puts embeds in an iframe, so put the whole snippet, including the CSS for any styling, inside the same embed.

### Content Security Policy

If your site sends a `Content-Security-Policy` header, allow:

- `script-src`: the host serving `nok-form.js`, and `https://challenges.cloudflare.com`
- `frame-src`: `https://challenges.cloudflare.com`
- `connect-src`: `https://script.google.com https://script.googleusercontent.com`

## 7. Lock down sharing

- In the Sheet, click **Share**. Add only the committee members who need emergency access, as **Viewers** where possible. Make sure **General access** is **Restricted**.
- Turn off "Viewers and commenters can see the option to download, print, and copy" (Share → ⚙️).
- Never share the Sheet "with anyone with the link".
- Review who has access at least once a year, and when committee members change.

## 8. Test it

1. Submit the form on your website with your own details.
2. Check that a row appears in **Submissions**, and that you appear in **Current**.
3. Type part of your name into **Lookup**.
4. Submit again with the same email and a different phone number. **Current** should show only the new one.
5. Use **Next of Kin → Delete a member…** to delete your test entries.

## Day-to-day use

| Task | How |
| --- | --- |
| Find someone in an emergency | **Lookup** tab, or **Current**, in the Sheets app |
| A member wants their details deleted | **Next of Kin → Delete a member…** |
| A member asks what you hold about them | **Next of Kin → Export a member's data…**, then send the result to the member's own email address only |
| Tidy up old versions of members' details | **Next of Kin → Remove superseded entries…** (e.g. monthly) |
| A member leaves the club | Delete their details, in line with your retention policy |

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "This form is not set up correctly" on the website | An attribute is missing from `<nok-form>`. The message says which one. |
| "This form is not set up yet. Please let the club know." | Run **Configure…** in the Sheet and enter the Turnstile secret key. |
| "This form cannot be used from this website." | Add the website's hostname to **Allowed websites** in Configure, and to the Turnstile widget's hostnames. |
| "The spam check could not load" | An ad blocker or your CSP is blocking `challenges.cloudflare.com`. |
| The form says the club requires a member number but the form doesn't ask for it | Set `member-number` on `<nok-form>` to match **Configure**. |
| Changes to the script have no effect | Deploy a **new version** (see the note in step 5). |
