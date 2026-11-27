import { test, expect } from '@playwright/test';
const origin = process.env.E2E_BASE_URL || 'http://localhost:5183';
test('report evidence, moderator action and notification are connected end-to-end', async ({
  browser,
}) => {
  const reporter = await browser.newContext(),
    reported = await browser.newContext(),
    moderator = await browser.newContext();
  const suffix = Date.now().toString(36);
  const create = async (ctx, name) => {
    const r = await ctx.request.post(`${origin}/api/auth/register`, {
      headers: { Origin: origin },
      data: {
        username: `${name}${suffix}`,
        displayName: `${name} ${suffix}`,
        email: `${name}${suffix}@example.com`,
        password: 'TestingPassword123!',
      },
    });
    expect(r.status()).toBe(201);
    return (await r.json()).user;
  };
  const a = await create(reporter, 'reporter'),
    b = await create(reported, 'reported');
  const cr = await reporter.request.post(`${origin}/api/conversations`, {
    headers: { Origin: origin },
    data: { type: 'private', userId: b.id },
  });
  const c = await cr.json();
  const sent = await reported.request.post(`${origin}/api/conversations/${c.id}/messages`, {
    headers: { Origin: origin },
    data: {
      clientMessageId: crypto.randomUUID(),
      text: `Evidence message ${suffix}`,
      attachmentIds: [],
    },
  });
  expect(sent.status()).toBe(201);
  const message = await sent.json();
  const page = await reporter.newPage();
  await page.goto('/');
  await page.locator('.conversation-item').filter({ hasText: b.displayName }).click();
  await page.getByRole('button', { name: 'Detail percakapan' }).click();
  await page
    .locator('.member-row')
    .filter({ hasText: b.displayName })
    .getByRole('button')
    .first()
    .click();
  await page.getByRole('button', { name: 'Laporkan', exact: true }).click();
  await page.getByLabel('Kategori', { exact: true }).selectOption('spam');
  await page.getByLabel('Keterangan', { exact: true }).fill(`Browser report ${suffix}`);
  await page.getByLabel('Pesan bukti (opsional)').selectOption(message.id);
  await page.getByRole('button', { name: 'Kirim laporan', exact: true }).click();
  await expect(page.getByText('Laporan dikirim untuk ditinjau.')).toBeVisible();
  const login = await moderator.request.post(`${origin}/api/auth/login`, {
    headers: { Origin: origin },
    data: {
      email: process.env.E2E_MODERATOR_EMAIL || 'admin@chatsphere.local',
      password: process.env.E2E_MODERATOR_PASSWORD || 'ChatSphere2026!',
    },
  });
  expect(login.status(), 'Run npm run seed before E2E moderation tests.').toBe(200);
  const adminPage = await moderator.newPage();
  await adminPage.goto('/');
  await adminPage.getByRole('button', { name: 'Moderasi', exact: true }).click();
  await adminPage.locator('.report-item').filter({ hasText: b.displayName }).click();
  await expect(
    adminPage.locator('.report-evidence').getByText(`Evidence message ${suffix}`),
  ).toBeVisible();
  await adminPage.getByLabel('Status penanganan').selectOption('reviewing');
  await adminPage.getByLabel('Jenis tindakan').selectOption('warn');
  await adminPage
    .getByLabel('Alasan (tercatat di audit & dikirim ke pengguna)')
    .fill(`Review warning ${suffix}`);
  await adminPage.getByRole('button', { name: 'Terapkan tindakan' }).click();
  await expect(adminPage.getByText('Tindakan moderasi dicatat.')).toBeVisible();
  const target = await reported.newPage();
  await target.goto('/');
  await expect(target.locator('.account-notice')).toContainText(`Review warning ${suffix}`);
  await target.getByRole('button', { name: 'Notifikasi', exact: true }).click();
  await expect(
    target.locator('.notification-item').getByText(`Review warning ${suffix}`),
  ).toBeVisible();
  await reporter.close();
  await reported.close();
  await moderator.close();
});
