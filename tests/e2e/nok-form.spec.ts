import { expect, test, type Page } from '@playwright/test';

// Stand-in for Cloudflare's script, so tests run offline and deterministically.
// It issues a token shortly after rendering and again after each reset.
const FAKE_TURNSTILE = `
  window.turnstile = (() => {
    const widgets = {};
    let n = 0;
    const issue = (id) => setTimeout(() => widgets[id] && widgets[id].callback('XXXX.DUMMY.TOKEN.XXXX'), 50);
    return {
      render(el, opts) { const id = 'w' + ++n; widgets[id] = opts; el.textContent = '[test captcha]'; issue(id); return id; },
      reset(id) { issue(id); },
      remove(id) { delete widgets[id]; },
    };
  })();
`;

async function open(page: Page, path = '/demo/') {
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({ contentType: 'application/javascript', body: FAKE_TURNSTILE }),
  );
  await page.request.post('/mock-exec/reset');
  await page.clock.install();
  await page.goto(path);
}

async function fillValid(page: Page, form: string, email: string) {
  const f = page.locator(form);
  await f.getByLabel('Full name').fill('Thandi Nkosi');
  await f.getByLabel('Email address').fill(email);
  await f.getByRole('group', { name: 'Your details' }).getByLabel('Mobile number').fill('082 123 4567');
  const contact = f.getByRole('group', { name: 'Emergency contact', exact: true });
  await contact.getByLabel('Name').fill('Sipho Nkosi');
  await contact.getByLabel('Relationship to you').fill('Husband');
  await contact.getByLabel('Mobile number').fill('+27 83 765 4321');
  await f.getByLabel('Allergies').fill('Bee stings');
  await f.getByLabel('Blood type').selectOption('O+');
  for (const box of await f.getByRole('checkbox').all()) await box.check();
}

const records = async (page: Page) => (await (await page.request.get('/mock-exec/records')).json()) as Record<string, unknown>[];

const TRAIL = '#trail nok-form';
const CYCLING = '#cycling nok-form';

test('shows an error summary and inline errors for an empty form', async ({ page }) => {
  await open(page);
  const form = page.locator(TRAIL);
  await form.getByRole('button', { name: 'Save my details' }).click();

  const summary = form.getByRole('alert');
  await expect(summary).toBeVisible();
  await expect(summary).toBeFocused();
  await expect(summary).toContainText('Full name: This field is required.');
  await expect(form.getByLabel('Full name')).toHaveAttribute('aria-invalid', 'true');

  // The summary links move focus to the field.
  await summary.getByRole('link', { name: /Full name/ }).click();
  await expect(form.getByLabel('Full name')).toBeFocused();
  expect(await records(page)).toHaveLength(0);
});

test('submits valid details and stores them safely', async ({ page }) => {
  await open(page);
  const form = page.locator(TRAIL);
  await fillValid(page, TRAIL, 'Thandi@Example.co.za');
  await form.getByLabel('Medical conditions').fill('=HYPERLINK("http://evil.example","click")');
  await page.clock.fastForward(5000);
  await form.getByRole('button', { name: 'Save my details' }).click();

  await expect(form.getByText('Thank you')).toBeVisible();
  const rows = await records(page);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    'Full name': "'Thandi Nkosi",
    Email: "'thandi@example.co.za",
    Mobile: "'082 123 4567",
    'Contact 1 mobile': "'+27 83 765 4321",
    'Medical conditions': `''=HYPERLINK("http://evil.example","click")`,
    'Consent: processing': "'Yes",
  });
  expect(rows[0]).not.toHaveProperty('Member number');

  // "Submit again" shows an empty form.
  await form.getByRole('button', { name: 'Submit again' }).click();
  await expect(form.getByLabel('Full name')).toHaveValue('');
});

test('server rejects forms submitted too quickly', async ({ page }) => {
  await open(page);
  const form = page.locator(TRAIL);
  await fillValid(page, TRAIL, 'quick@example.com');
  await page.clock.runFor(200); // let the captcha token arrive, but stay under 3 seconds
  await form.getByRole('button', { name: 'Save my details' }).click();
  await expect(form.getByRole('status')).toContainText('That was quick');
  expect(await records(page)).toHaveLength(0);
});

test('clubs choose whether to collect membership numbers', async ({ page }) => {
  await open(page);
  await expect(page.locator(TRAIL).locator('[name="memberNumber"]')).toHaveCount(0);

  const cycling = page.locator(CYCLING);
  const licence = cycling.getByLabel('Cycling SA licence number');
  await expect(licence).toBeVisible();
  await fillValid(page, CYCLING, 'rider@example.com');
  await licence.fill('CSA-12345');
  await page.clock.fastForward(5000);
  await cycling.getByRole('button', { name: 'Send' }).click();
  await expect(cycling.getByText('Thank you')).toBeVisible();
  expect((await records(page))[0]).toMatchObject({ 'Member number': "'CSA-12345" });
});

test('each club can theme the form', async ({ page }) => {
  await open(page);
  const bg = (sel: string) =>
    page.locator(sel).getByRole('button').first().evaluate((b) => getComputedStyle(b).backgroundColor);
  expect(await bg(TRAIL)).toBe('rgb(46, 125, 79)');
  expect(await bg(CYCLING)).toBe('rgb(245, 158, 11)');
  const transform = await page
    .locator(CYCLING)
    .getByRole('button')
    .first()
    .evaluate((b) => getComputedStyle(b).textTransform);
  expect(transform).toBe('uppercase');
});

test('the built bundle works', async ({ page }) => {
  await open(page, '/demo/bundle.html');
  const form = page.locator(TRAIL);
  await fillValid(page, TRAIL, 'bundle@example.com');
  await page.clock.fastForward(5000);
  await form.getByRole('button', { name: 'Save my details' }).click();
  await expect(form.getByText('Thank you')).toBeVisible();
  expect(await records(page)).toHaveLength(1);
});
