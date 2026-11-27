import { test, expect } from '@playwright/test';
const origin = process.env.E2E_BASE_URL || 'http://localhost:5183';
let counter = 0;
const accounts = [];
async function account(context, prefix = 'tester') {
  const username = `${prefix}${Date.now().toString(36)}${counter++}`;
  const credentials = {
    username,
    displayName: `Test ${username}`,
    email: `${username}@example.com`,
    password: 'TestingPassword123!',
  };
  const r = await context.request.post(`${origin}/api/auth/register`, {
    headers: { Origin: origin },
    data: credentials,
  });
  expect(r.status()).toBe(201);
  const data = await r.json();
  accounts.push(credentials);
  return { ...credentials, id: data.user.id };
}
async function post(context, path, data) {
  const r = await context.request.post(`${origin}/api${path}`, {
    headers: { Origin: origin },
    data,
  });
  expect(r.ok(), await r.text()).toBeTruthy();
  return r.json();
}
test('UI registration, profile persistence, privacy, sessions, logout and login', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Daftar sekarang' }).click();
  const username = `ui${Date.now().toString(36)}`;
  await page.getByLabel('Nama tampilan').fill('UI Integration');
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Alamat email').fill(`${username}@example.com`);
  await page.getByLabel('Kata sandi', { exact: true }).fill('TestingPassword123!');
  await page.getByRole('button', { name: 'Buat akun', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Percakapan baru', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
  await page.getByLabel('Nama tampilan').fill('Updated Display');
  await page.getByLabel('Bio', { exact: true }).fill('Profile persisted through the API.');
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Pengaturan berhasil disimpan.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
  await expect(page.getByLabel('Nama tampilan')).toHaveValue('Updated Display');
  await page.getByRole('button', { name: 'Privasi & blokir' }).click();
  await page.getByLabel('Siapa yang dapat melihat status online').selectOption('nobody');
  await page.getByRole('button', { name: 'Simpan privasi' }).click();
  await expect(page.getByText('Pengaturan berhasil disimpan.')).toBeVisible();
  await page.getByRole('button', { name: 'Perangkat & sesi' }).click();
  await expect(page.getByText('Perangkat ini')).toBeVisible();
  await page.getByRole('button', { name: 'Keluar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Masuk ke ChatSphere' })).toBeVisible();
  await page.getByLabel('Alamat email').fill(`${username}@example.com`);
  await page.getByLabel('Kata sandi', { exact: true }).fill('TestingPassword123!');
  await page.getByRole('button', { name: 'Masuk ke ChatSphere' }).click();
  await expect(page.getByRole('button', { name: 'Percakapan baru', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test('two browsers exchange real messages, typing, receipts, attachment, search and reconnect', async ({
  browser,
}) => {
  const ca = await browser.newContext(),
    cb = await browser.newContext();
  const a = await account(ca, 'sender'),
    b = await account(cb, 'receiver');
  const c = await post(ca, '/conversations', { type: 'private', userId: b.id });
  const pa = await ca.newPage(),
    pb = await cb.newPage();
  const errors = [];
  pa.on('pageerror', (e) => errors.push(e.message));
  pb.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([pa.goto('/'), pb.goto('/')]);
  await pa.getByRole('button', { name: new RegExp(b.displayName) }).click();
  await pb.getByRole('button', { name: new RegExp(a.displayName) }).click();
  await pa.getByLabel('Tulis pesan').fill('A live browser-to-browser message ✨');
  await expect(pb.getByText(`${a.displayName} sedang mengetik…`)).toBeVisible();
  await pa.getByRole('button', { name: 'Kirim pesan' }).click();
  await expect(pb.getByText('A live browser-to-browser message ✨', { exact: true })).toBeVisible();
  await pb.bringToFront();
  await pb.getByLabel('Tulis pesan').focus();
  await expect
    .poll(async () => {
      const r = await ca.request.get(`${origin}/api/conversations/${c.id}/messages`);
      return (await r.json()).messages[0]?.receipts[0]?.readAt;
    })
    .toBeTruthy();
  await pb.getByLabel('Tulis pesan').fill('Reply received');
  await pb.getByRole('button', { name: 'Kirim pesan' }).click();
  await expect(pa.getByText('Reply received', { exact: true })).toBeVisible();
  let failOnce = true;
  await pa.route(`**/api/conversations/${c.id}/messages`, async (route) => {
    if (route.request().method() === 'POST' && failOnce) {
      failOnce = false;
      await route.abort('failed');
    } else await route.continue();
  });
  await pa.getByLabel('Tulis pesan').fill('Retry succeeds without duplicates');
  await pa.getByRole('button', { name: 'Kirim pesan' }).click();
  await expect(pa.getByRole('button', { name: 'Coba kirim lagi' })).toBeVisible();
  await pa.getByRole('button', { name: 'Coba kirim lagi' }).click();
  await expect(pb.getByText('Retry succeeds without duplicates', { exact: true })).toBeVisible();
  await expect(
    pa.locator('.bubble p').filter({ hasText: 'Retry succeeds without duplicates' }),
  ).toHaveCount(1);
  await pa.unroute(`**/api/conversations/${c.id}/messages`);
  await pa.getByLabel('Tambah lampiran', { exact: true }).setInputFiles({
    name: 'integration.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('A real private file.'),
  });
  await expect(pa.locator('.file-chips').getByText('integration.txt')).toBeVisible();
  await pa.getByRole('button', { name: 'Kirim pesan' }).click();
  await expect(pb.getByRole('link', { name: /integration.txt/ })).toBeVisible();
  const link = await pb.getByRole('link', { name: /integration.txt/ }).getAttribute('href');
  const file = await cb.request.get(`${origin}${link}`);
  expect(file.status()).toBe(200);
  expect(await file.text()).toBe('A real private file.');
  await pa.getByRole('button', { name: 'Cari pesan', exact: true }).click();
  await pa.getByLabel('Kata kunci pesan').fill('browser-to-browser');
  await pa.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(pa.locator('.search-result')).toHaveCount(1);
  await pa.locator('.search-result').click();
  await expect(pa.locator('.highlight')).toBeVisible();
  await cb.setOffline(true);
  await pa.getByLabel('Tulis pesan').fill('Message while receiver offline');
  await pa.getByRole('button', { name: 'Kirim pesan' }).click();
  await cb.setOffline(false);
  await expect(pb.getByText('Message while receiver offline', { exact: true })).toBeVisible({
    timeout: 20000,
  });
  expect(
    await pb.locator('.bubble p').filter({ hasText: 'Message while receiver offline' }).count(),
  ).toBe(1);
  await pb.reload();
  await pb.getByRole('button', { name: new RegExp(a.displayName) }).click();
  await expect(pb.getByText('Message while receiver offline', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  await ca.close();
  await cb.close();
});
test('friend request UI, group creation, administration, mute and archive', async ({ browser }) => {
  const ca = await browser.newContext(),
    cb = await browser.newContext();
  const a = await account(ca, 'owner'),
    b = await account(cb, 'member');
  const pa = await ca.newPage(),
    pb = await cb.newPage();
  await pa.goto('/');
  await pa.getByRole('button', { name: 'Teman', exact: true }).click();
  await pa.getByLabel('Cari pengguna', { exact: true }).fill(b.username);
  await pa.getByRole('button', { name: 'Cari pengguna', exact: true }).click();
  await pa.getByRole('button', { name: 'Tambah teman' }).click();
  await pb.goto('/');
  await pb.getByRole('button', { name: 'Teman', exact: true }).click();
  await pb.getByRole('button', { name: /Permintaan masuk/ }).click();
  await pb.getByRole('button', { name: 'Terima', exact: true }).click();
  await pa.locator('.nav-rail').getByRole('button', { name: 'Pesan', exact: true }).click();
  await pa.getByRole('button', { name: 'Percakapan baru', exact: true }).click();
  await pa.getByRole('button', { name: 'Grup baru', exact: true }).click();
  await pa.getByLabel('Nama grup', { exact: true }).fill('Browser Group');
  await pa.locator('.picker-person').filter({ hasText: b.displayName }).click();
  await pa.getByRole('button', { name: /Buat grup/ }).click();
  await expect(pa.locator('.chat-header').getByText('Browser Group')).toBeVisible();
  await pa.getByRole('button', { name: 'Detail percakapan' }).click();
  await pa.getByLabel('Nama grup', { exact: true }).fill('Renamed Browser Group');
  await pa.getByLabel('Deskripsi', { exact: true }).fill('A real administered group');
  await pa.getByRole('button', { name: 'Simpan grup' }).click();
  await expect(pa.locator('.profile-hero').getByText('Renamed Browser Group')).toBeVisible();
  await pa.getByRole('button', { name: 'Bisukan', exact: true }).click();
  await expect(pa.getByRole('button', { name: 'Aktifkan notifikasi', exact: true })).toBeVisible();
  await pa.getByRole('button', { name: 'Arsipkan', exact: true }).click();
  await pa.getByRole('button', { name: 'Arsip', exact: true }).click();
  await expect(pa.locator('.conversation-item').getByText('Renamed Browser Group')).toBeVisible();
  await ca.close();
  await cb.close();
});
test('mobile layout remains usable without horizontal overflow', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const a = await account(ctx, 'mobile');
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Percakapan baru', exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.getByRole('button', { name: 'Percakapan baru', exact: true }).click();
  await page.getByRole('button', { name: 'Grup baru', exact: true }).click();
  await page.getByLabel('Nama grup').fill('Mobile notes');
  await page.getByRole('button', { name: 'Buat grup', exact: true }).click();
  await page.getByLabel('Tulis pesan').fill('Sent from mobile');
  await page.getByRole('button', { name: 'Kirim pesan', exact: true }).click();
  await expect(page.locator('.bubble').getByText('Sent from mobile')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.getByRole('button', { name: 'Kembali ke daftar percakapan' }).click();
  await expect(page.locator('.conversation-item').getByText('Mobile notes')).toBeVisible();
  await ctx.close();
});
