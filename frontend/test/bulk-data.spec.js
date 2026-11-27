import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const origin = process.env.E2E_BASE_URL || 'http://localhost:5183';
const primaryEmail = 'arga.mahendra@nusaloka.example';
const moderatorEmail = 'yasmin.puspitasari@nusaloka.example';
const screenshot = (name) =>
  fileURLToPath(new URL(`../../docs/data-population/${name}.png`, import.meta.url));
test.skip(process.env.BULK_DATA_E2E !== '1', 'Requires npm run seed:bulk and BULK_DATA_E2E=1.');
test.setTimeout(180000);
async function login(context, email = primaryEmail) {
  const response = await context.request.post(`${origin}/api/auth/login`, {
    headers: { Origin: origin },
    data: { email, password: 'ChatSphere2026!' },
  });
  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()).user;
}
async function get(context, endpoint) {
  const response = await context.request.get(`${origin}/api${endpoint}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

test('bulk API: all rooms, files, history pagination, contacts, search, notifications and access', async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext();
  const user = await login(context);
  const started = Date.now();
  const rooms = await get(context, '/conversations');
  expect(rooms.length).toBeGreaterThanOrEqual(128);
  expect(
    rooms.every((c) => c.lastMessage?.text && c.members.every((m) => m.user?.displayName)),
  ).toBeTruthy();
  expect(rooms.some((c) => c.settings.archived)).toBeTruthy();
  expect(rooms.some((c) => c.settings.muted)).toBeTruthy();
  expect(rooms.some((c) => c.unread > 0)).toBeTruthy();
  const roomLoadMs = Date.now() - started;
  const group = rooms.find((c) => c.title === 'Produk & Riset · Jakarta');
  const allMessages = [];
  let before = '',
    more = true;
  while (more) {
    const page = await get(
      context,
      `/conversations/${group.id}/messages?limit=17${before ? `&before=${before}` : ''}`,
    );
    allMessages.push(...page.messages);
    more = page.hasMore;
    before = page.messages[0]?.seq;
  }
  expect(allMessages.length).toBe(group.seq);
  expect(new Set(allMessages.map((m) => m.id)).size).toBe(group.seq);
  expect(allMessages.map((m) => m.seq).sort((a, b) => a - b)).toEqual(
    Array.from({ length: group.seq }, (_, i) => i + 1),
  );
  const synced = await get(context, `/conversations/${group.id}/messages?after=${group.seq - 3}`);
  expect(synced.messages.map((m) => m.seq)).toEqual([group.seq - 2, group.seq - 1, group.seq]);
  const searched = await get(
    context,
    `/conversations/search?q=lampiran&conversationId=${group.id}`,
  );
  expect(searched.length).toBeGreaterThan(0);
  expect(
    searched.every((m) => m.conversationId === group.id && /lampiran/i.test(m.text)),
  ).toBeTruthy();
  const around = await get(
    context,
    `/conversations/${group.id}/messages?around=${searched.at(-1).id}`,
  );
  expect(around.messages.some((m) => m.id === searched.at(-1).id)).toBeTruthy();
  const contacts = await get(context, '/friends');
  expect(contacts.filter((f) => f.status === 'accepted').length).toBeGreaterThanOrEqual(66);
  expect(contacts.some((f) => f.status === 'pending' && f.incoming)).toBeTruthy();
  expect(contacts.some((f) => f.status === 'pending' && !f.incoming)).toBeTruthy();
  expect((await get(context, '/users/search?q=Maya')).length).toBeGreaterThan(0);
  expect((await get(context, '/users/blocks')).length).toBe(3);
  const notifications = await get(context, '/notifications');
  expect(notifications.length).toBe(50);
  const olderNotifications = await get(context, `/notifications?before=${notifications.at(-1).id}`);
  expect(olderNotifications.length).toBeGreaterThan(0);
  expect(
    olderNotifications.every((n) => !notifications.some((first) => first.id === n.id)),
  ).toBeTruthy();
  expect((await context.request.get(`${origin}/api/admin/reports`)).status()).toBe(403);
  let downloaded = 0;
  for (const group of rooms.filter((r) => r.type === 'group')) {
    const recent = await get(context, `/conversations/${group.id}/messages?limit=8`);
    for (const attachment of recent.messages.flatMap((m) => m.attachments)) {
      const response = await context.request.get(`${origin}/api/files/${attachment.id}`);
      expect(response.status()).toBe(200);
      const content = await response.body();
      expect(content.length).toBe(attachment.size);
      expect(content.toString()).toContain('TINDAK LANJUT');
      downloaded++;
    }
  }
  expect(downloaded).toBe(192);
  await testInfo.attach('bulk-api-summary', {
    body: JSON.stringify(
      {
        user: user.email,
        roomCount: rooms.length,
        roomLoadMs,
        historyMessages: allMessages.length,
        downloadedFiles: downloaded,
        contacts: contacts.length,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  });
  await context.close();
});

test('populated desktop: filters, chat, attachments, search, contacts, settings, sessions and notifications', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await login(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('/');
  await expect(page.locator('.conversation-item').first()).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Arsip', exact: true }).click();
  await expect(page.locator('.conversation-item').first()).toBeVisible();
  await page.getByRole('button', { name: /^Belum dibaca/ }).click();
  await expect(page.locator('.conversation-item').first()).toBeVisible();
  await page.getByRole('button', { name: 'Semua', exact: true }).click();
  await page.getByLabel('Cari percakapan').fill('Rekayasa Platform');
  // One matching branch is archived and belongs only in the archive tab.
  await expect(page.locator('.conversation-item')).toHaveCount(7);
  await page.locator('.conversation-item').first().click();
  await expect(page.locator('.bubble').first()).toBeVisible();
  await expect(page.locator('.bubble a[href^="/api/files/"]').first()).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-chat'), fullPage: true });
  const oldCount = await page.locator('.message').count();
  await page.getByRole('button', { name: 'Muat pesan sebelumnya', exact: true }).click();
  await expect.poll(() => page.locator('.message').count()).toBeGreaterThan(oldCount);
  await page.getByRole('button', { name: 'Detail percakapan' }).click();
  await expect(page.getByLabel('Deskripsi')).not.toBeEmpty();
  await expect(page.locator('.member-row').first()).toBeVisible();
  await page.getByRole('button', { name: 'Tutup', exact: true }).click();
  await page.getByRole('button', { name: 'Cari pesan', exact: true }).click();
  await page.getByLabel('Kata kunci pesan').fill('rilis');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(page.locator('.search-result').first()).toBeVisible();
  await page.locator('.search-result').first().click();
  await expect(page.locator('.bubble').first()).toBeVisible();
  await page.getByRole('button', { name: 'Teman', exact: true }).click();
  await expect(page.locator('.contact-row').first()).toBeVisible();
  await page.getByRole('button', { name: /^Permintaan masuk/ }).click();
  await expect(page.locator('.contact-row').first()).toBeVisible();
  await page.getByRole('button', { name: /^Terkirim/ }).click();
  await expect(page.locator('.contact-row').first()).toBeVisible();
  await page.getByLabel('Cari pengguna').fill('Maya');
  await page.getByRole('button', { name: 'Cari pengguna', exact: true }).click();
  await expect(page.locator('.person-card').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
  await expect(page.getByLabel('Nama tampilan')).toHaveValue('Arga Mahendra');
  await expect(page.getByLabel('Bio')).not.toBeEmpty();
  await page.getByRole('button', { name: 'Privasi & blokir', exact: true }).click();
  await expect(page.locator('.settings-content .contact-row').first()).toBeVisible();
  await page.getByRole('button', { name: 'Notifikasi', exact: true }).last().click();
  await expect(page.getByLabel('Notifikasi pesan baru')).toBeVisible();
  await page.getByRole('button', { name: 'Perangkat & sesi', exact: true }).click();
  await expect(page.getByText('Perangkat ini', { exact: true })).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-sessions'), fullPage: true });
  await page.getByRole('button', { name: 'Notifikasi', exact: true }).first().click();
  await expect(page.locator('.notification-item').first()).toBeVisible();
  await page.getByRole('button', { name: 'Tutup', exact: true }).click();
  await page.getByRole('button', { name: 'Pesan', exact: true }).click();
  await page.getByRole('button', { name: 'Percakapan baru', exact: true }).click();
  await page.getByRole('button', { name: 'Grup baru', exact: true }).click();
  await expect(page.locator('.modal').getByText('Alya Mahendra', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test('moderation loads all report pages, every status, evidence and populated audit', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await login(context, moderatorEmail);
  const first = await get(context, '/admin/reports');
  expect(first.length).toBe(50);
  for (const status of ['new', 'reviewing', 'actioned', 'closed']) {
    const reports = await get(context, `/admin/reports?status=${status}`);
    expect(reports.length).toBe(50);
    expect(reports.every((r) => r.status === status && r.reported?.displayName)).toBeTruthy();
    const second = await get(
      context,
      `/admin/reports?status=${status}&before=${reports.at(-1).id}`,
    );
    expect(second.length).toBeGreaterThan(0);
    expect(second.every((r) => !reports.some((p) => p.id === r.id))).toBeTruthy();
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Moderasi', exact: true }).click();
  await expect(page.locator('.report-item')).toHaveCount(50);
  for (const expected of [100, 150, 200]) {
    await page.getByRole('button', { name: 'Muat laporan sebelumnya' }).click();
    await expect(page.locator('.report-item')).toHaveCount(expected);
  }
  await page.getByRole('button', { name: 'Muat laporan sebelumnya' }).click();
  await expect.poll(() => page.locator('.report-item').count()).toBeGreaterThanOrEqual(240);
  await expect(page.getByRole('button', { name: 'Muat laporan sebelumnya' })).toHaveCount(0);
  for (const status of ['new', 'reviewing', 'actioned', 'closed']) {
    await page.getByLabel('Status laporan').selectOption(status);
    await expect(page.locator('.report-item')).toHaveCount(50);
    await expect(page.locator('.report-status').first()).toHaveText(status);
  }
  await page.locator('.report-item').first().click();
  await expect(page.locator('.report-evidence p')).not.toBeEmpty();
  await page.screenshot({ path: screenshot('moderation'), fullPage: true });
  await page.getByRole('button', { name: 'Audit moderasi', exact: true }).click();
  await expect(page.locator('.audit-list article')).toHaveCount(100);
  expect(errors).toEqual([]);
  await context.close();
});

test('populated mobile: conversations, group history, contacts and layout remain usable', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    deviceScaleFactor: 1,
  });
  await login(context);
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.conversation-item').first()).toBeVisible({ timeout: 30000 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.locator('.conversation-item').first().click();
  await expect(page.locator('.bubble').first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: screenshot('mobile-chat'), fullPage: true });
  await page.getByRole('button', { name: 'Kembali ke daftar percakapan' }).click();
  await page.getByRole('button', { name: 'Teman', exact: true }).click();
  await expect(page.locator('.contact-row').first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await context.close();
});

test('public forms: login, registration, SMTP recovery and password reset work with a seeded account', async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Masuk ke ChatSphere' })).toBeVisible();
  await page.getByRole('button', { name: 'Daftar sekarang', exact: true }).click();
  await expect(page.getByLabel('Nama tampilan')).toBeVisible();
  await expect(page.getByLabel('Username', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.getByRole('button', { name: 'Lupa kata sandi?', exact: true }).click();
  await page.getByLabel('Alamat email').fill(primaryEmail);
  await page.getByRole('button', { name: 'Kirim tautan pemulihan', exact: true }).click();
  await expect(page.getByText(/Jika email terdaftar, tautan pemulihan akan dikirim/)).toBeVisible();
  const inbox = await context.request.get('http://localhost:8183/api/v1/messages');
  const mail = (await inbox.json()).messages.find((item) =>
    item.To.some((to) => to.Address === primaryEmail),
  );
  expect(mail).toBeTruthy();
  const detail = await context.request.get(`http://localhost:8183/api/v1/message/${mail.ID}`);
  const resetToken = (await detail.json()).Text.match(/reset=([A-Za-z0-9_-]+)/)[1];
  await page.goto(`/?reset=${resetToken}`);
  await expect(page.getByRole('button', { name: 'Simpan kata sandi', exact: true })).toBeVisible();
  await page.getByLabel('Kata sandi', { exact: true }).fill('ChatSphere2026!');
  await page.getByRole('button', { name: 'Simpan kata sandi', exact: true }).click();
  await expect(page.getByText('Kata sandi diperbarui. Silakan login.')).toBeVisible();
  await page.getByLabel('Alamat email').fill(primaryEmail);
  await page.getByLabel('Kata sandi', { exact: true }).fill('ChatSphere2026!');
  await page.getByRole('button', { name: 'Masuk ke ChatSphere', exact: true }).click();
  await expect(page.locator('.conversation-item').first()).toBeVisible({ timeout: 30000 });
  expect(errors).toEqual([]);
  await context.close();
});
