import { expect, test, type Page } from '@playwright/test';

// The evaluator's click path. Runs against local dev or the deployed site (E2E_BASE_URL).
// When the demo has an access code, E2E_ACCESS_CODE must hold it; never commit the value.
const ACCESS_CODE = process.env.E2E_ACCESS_CODE;
const SCENARIO_SITE = 'Toimitalo Länsi';
const CLEANER = 'Laura Salo';

/** Passes the access gate when it shows; with the gate off the app goes straight to login. */
async function passAccessGate(page: Page) {
  await page.goto('/');
  if (!page.url().includes('/paasy')) return;
  if (!ACCESS_CODE) throw new Error('The access gate is on: set E2E_ACCESS_CODE.');
  await page.getByLabel('Pääsykoodi').fill(ACCESS_CODE);
  await page.getByRole('button', { name: 'Jatka' }).click();
  // The action redirects to / and the proxy on to the login page; the URL may stay at /.
  await expect(page.getByRole('heading', { name: 'Kirjaudu sisään' })).toBeVisible();
}

async function loginAs(page: Page, demoButton: string) {
  await page.goto('/kirjaudu');
  await page.getByRole('button', { name: demoButton }).click();
  await page.getByRole('button', { name: 'Kirjaudu', exact: true }).click();
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'Kirjaudu ulos' }).click();
  await expect(page).toHaveURL(/\/kirjaudu$/);
}

async function resetDemo(page: Page) {
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Palauta demodata' }).click();
  await expect(page.getByText('Demodata palautettu.')).toBeVisible();
}

test('AC3: the access gate rejects a wrong code and lets the right one in', async ({ page }) => {
  test.skip(!ACCESS_CODE, 'Gate check needs E2E_ACCESS_CODE (gate on).');
  await page.goto('/tyonjohto');
  await expect(page).toHaveURL(/\/paasy$/);
  await expect(page.getByRole('heading', { name: 'Demon pääsykoodi' })).toBeVisible();

  await page.getByLabel('Pääsykoodi').fill(`${ACCESS_CODE}-vaara`);
  await page.getByRole('button', { name: 'Jatka' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Väärä pääsykoodi.' })).toBeVisible();
  await page.goto('/kirjaudu');
  await expect(page).toHaveURL(/\/paasy$/);

  await page.getByLabel('Pääsykoodi').fill(ACCESS_CODE!);
  await page.getByRole('button', { name: 'Jatka' }).click();
  // The action redirects to / and the proxy on to the login page; the URL may stay at /.
  await expect(page.getByRole('heading', { name: 'Kirjaudu sisään' })).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === 'demo_access');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.value).not.toContain(ACCESS_CODE!);
});

test('AC7: supervisor assigns Laura to scenario 3 and customer 2 sees it approved', async ({
  page,
}) => {
  await passAccessGate(page);

  await loginAs(page, 'Työvuorosuunnittelija');
  await expect(page).toHaveURL(/\/tyonjohto$/);
  await resetDemo(page);
  await expect(page.getByRole('link', { name: /^Avaa pyyntö: / })).toHaveCount(4);

  await page.getByRole('link', { name: `Avaa pyyntö: ${SCENARIO_SITE}` }).click();
  await expect(page).toHaveURL(/\/tyonjohto\/pyynnot\//);
  await page.getByRole('button', { name: `Näytä pisteiden peruste: ${CLEANER}` }).click();
  await page.getByRole('button', { name: `Valitse ${CLEANER}` }).click();
  await expect(
    page.getByRole('heading', { name: 'Pyyntö hyväksytty ja siivooja määrätty' }),
  ).toBeVisible();
  await logout(page);

  await loginAs(page, 'Asiakas 2');
  await expect(page).toHaveURL(/\/asiakas$/);
  const approved = page
    .getByRole('listitem')
    .filter({ hasText: SCENARIO_SITE })
    .filter({ hasText: 'Hyväksytty' });
  await expect(approved).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText(CLEANER);
  await expect(page.locator('body')).not.toContainText('Salo');
  await logout(page);

  await loginAs(page, 'Työvuorosuunnittelija');
  await expect(page).toHaveURL(/\/tyonjohto$/);
  await resetDemo(page);
  await expect(page.getByRole('link', { name: /^Avaa pyyntö: / })).toHaveCount(4);
});
