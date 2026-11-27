import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
const origin = process.env.E2E_BASE_URL || 'http://localhost:5183';
const browser = await chromium.launch({
  channel: process.env.E2E_CHANNEL || 'msedge',
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
await fs.mkdir('docs/screenshots', { recursive: true });
await page.goto(origin);
await page.screenshot({ path: 'docs/screenshots/login.png', fullPage: true });
await page.getByLabel('Alamat email').fill('dimas@chatsphere.local');
await page.getByLabel('Kata sandi', { exact: true }).fill('ChatSphere2026!');
await page.getByRole('button', { name: 'Masuk ke ChatSphere' }).click();
await page.locator('.conversation-item').first().waitFor();
await page.screenshot({ path: 'docs/screenshots/workspace.png', fullPage: true });
await page.locator('.conversation-item').filter({ hasText: 'Nadia Putri' }).click();
await page.locator('.bubble').first().waitFor();
await page.screenshot({ path: 'docs/screenshots/chat.png', fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'docs/screenshots/mobile.png', fullPage: true });
await browser.close();
console.log('Saved verified app screenshots to docs/screenshots/.');
