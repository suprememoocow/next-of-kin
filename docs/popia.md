# POPIA guide for clubs

> **This is not legal advice.** It explains how this tool is designed to help a club comply with the Protection of Personal Information Act 4 of 2013 (POPIA), and what the club itself must do. If you are unsure, ask a lawyer or contact the [Information Regulator](https://inforegulator.org.za).

## Who is responsible?

- **Your club is the "responsible party".** It decides why and how members' information is processed, so it is accountable under POPIA.
- **The software authors are not involved in processing.** The form sends details straight from the member's browser to your club's own Google Sheet. The authors never receive, store or see them.
- **Google** stores the Sheet and runs the script on the club's behalf, so it acts as an **operator** (s20–21). Cloudflare checks the spam token but receives no form data.

## Why this information is sensitive

Allergies, medical conditions, medication and blood type are **health information**, which POPIA treats as **special personal information** (s26). The club may only process it with an authorisation such as the member's **consent** (s27(1)(a)). That is why the form requires an explicit consent tick box, and why the wording names the purpose and mentions Google storage outside South Africa.

## The eight conditions

| Condition | What the tool does | What the club must do |
| --- | --- | --- |
| **1. Accountability** (s8) | Nothing on its own. | Appoint an Information Officer (normally the chairperson unless someone else is authorised) and **register them with the Information Regulator**. Make someone responsible for the Sheet. |
| **2. Processing limitation** (s9–12) | Collects only what helps in an emergency. Medical fields are optional. It does **not** ask for SA ID numbers. Requires explicit consent and an 18+ confirmation. Collects directly from the member. | Don't add fields you don't need. Don't use the details for anything other than emergencies (e.g. not for marketing, race entries or debt collection). |
| **3. Purpose specification** (s13–14) | The purpose is stated on the form and in the consent text. Tools to delete superseded entries and individual members. | Decide and publish a **retention period** (e.g. "deleted within 3 months of membership ending"). Run **Remove superseded entries** regularly and delete leavers. |
| **4. Further processing limitation** (s15) | Nothing on its own. | Use the details only for emergencies. |
| **5. Information quality** (s16) | Validates phone numbers, emails and dates. Members can resubmit to update; **Current** always shows the latest. | Remind members once a year to check their details are up to date. |
| **6. Openness** (s17–18) | The form links to your privacy notice and tells members how to ask for deletion. Members confirm they've told their emergency contacts. | Publish a privacy notice. Start from the [template](privacy-notice-template.md). Keep a short record of what you process and where (this document plus your notice will do). |
| **7. Security safeguards** (s19–22) | Spam protection (Turnstile, honeypot, timing check, rate limits). Escapes spreadsheet formulas so nobody can inject them. Logs contain no personal information. The notification email contains no personal information. Nothing is stored in the member's browser. | See [Security checklist](#security-checklist) below. Know what to do if there is a breach. See [If something goes wrong](#if-something-goes-wrong). |
| **8. Data subject participation** (s23–25) | Menu actions to **export** a member's data (access requests) and **delete** a member. Resubmitting the form corrects details. | Answer requests promptly. Check the request really comes from the member before sending them their data. Only reply to the email address on record. |

## Emergency contacts (next of kin)

Members give you their emergency contacts' names and phone numbers. Those contacts are data subjects too, but you haven't collected their details from them directly. This is generally justified because it protects the member's interests and is in the contacts' own interest (s11(1)(d) and (f), s12(2)). POPIA still expects contacts to be told (s18). So the form requires members to confirm that **they have told their emergency contacts** that their details are being shared with the club.

## Information stored outside South Africa (s72)

Google may store the Sheet outside South Africa. POPIA allows this if the recipient is bound by protections similar to POPIA's, or if the person consents. The consent wording mentions this explicitly, and Google's terms include data-protection commitments.

If your club is a registered non-profit, consider **Google Workspace** (free through Google for Nonprofits) rather than a personal Gmail account. Workspace includes Google's Cloud Data Processing Addendum, which acts as the written operator agreement s21 expects.

## Children

The form is for adults only. Members must confirm they are 18 or older, and a date of birth under 18 is rejected. Processing children's information needs a parent or guardian's consent (s34–35). Collect junior members' details another way, with a guardian's consent.

## Security checklist

- [ ] The Sheet is owned by a **club** Google account, not someone's personal account.
- [ ] That account has **2-Step Verification** turned on.
- [ ] The Sheet is shared only with named committee members, as **Viewers** where possible. General access is **Restricted**.
- [ ] Viewers can't download, print or copy (Share → ⚙️).
- [ ] Nobody downloads or prints copies or forwards screenshots, except to emergency services during an emergency.
- [ ] Committee members open the Sheet only on devices with a screen lock.
- [ ] Access is reviewed at least once a year and whenever the committee changes.
- [ ] The Turnstile **secret** key is only stored in the Sheet's settings (via Configure). It is never put on the website.

## Deleting information and version history

**Delete a member** removes their rows from the Sheet. However, Google Sheets **version history** keeps older copies, which anyone with **edit** access can see. To limit this:

- give most committee members **view-only** access (viewers can't see version history);
- if you must fully purge historical data, e.g. after a complaint, make a fresh copy of the Sheet (**File → Make a copy**, which has no history). Then set up and deploy the script in the copy, update the `endpoint` on your website, and delete the old Sheet.

## If something goes wrong

If you think someone has accessed the information without permission (e.g. the Sheet was shared with the wrong person, or the club account was compromised):

1. **Contain it.** Remove the access, change the account password and sign out other sessions (Google Account → Security → Your devices).
2. **Assess it.** Whose information was exposed, and what?
3. **Notify** the Information Regulator and the affected members as soon as reasonably possible (s22). Use the Regulator's prescribed form or e-portal; see [inforegulator.org.za](https://inforegulator.org.za). Tell members what happened, what information was involved and what they can do.
4. **Record** what happened and what you changed so it won't happen again.

## When the club stops using the form

Delete the Sheet (and empty Google Drive's bin), remove the form from your website, and delete the Turnstile widget in Cloudflare.
