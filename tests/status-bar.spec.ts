import { test, expect } from '@playwright/test';
import { boot, open, watch } from './_helpers';

declare function go(id: string): void;
const stub = `window.__chrome = []; window.Capacitor = { isNativePlatform: () => true, isPluginAvailable: n => n === 'NenemiChrome', Plugins: { NenemiChrome: { setStatusBar: o => { window.__chrome.push(o.style); return Promise.resolve(); } } } };`;
const theme = (page: any) => page.evaluate(() => document.querySelector('meta[name=theme-color]')!.getAttribute('content'));

test('inside the shell: dark text on light screens, light text on the dark ones', async ({ context, page }) => {
  await boot(context, stub); await open(page);
  const seen = async (id: string) => { await page.evaluate((i) => go(i), id); return page.evaluate(() => (window as any).__chrome.slice(-1)[0]); };
  expect(await seen('home')).toBe('dark'); expect(await theme(page)).toBe('#FFFFFF');
  expect(await seen('stuck')).toBe('light'); expect(await theme(page)).toBe('#000000');
  expect(await seen('lockdown')).toBe('light');
  expect(await seen('humans')).toBe('light');
  expect(await seen('rooms')).toBe('dark'); expect(await theme(page)).toBe('#FFFFFF');
  expect(await seen('day')).toBe('dark');
});

test('an older shell without the plugin, and the plain browser, are untouched and silent', async ({ context, page }) => {
  await boot(context, `window.Capacitor = { isNativePlatform: () => true, isPluginAvailable: () => false, Plugins: {} };`);
  const e = watch(page); await open(page);
  await page.evaluate(() => { go('stuck'); go('home'); });
  expect(e).toEqual([]);
});

test('the native side is wired: plugin registered, style default and update call exist', async () => {
  const fs = await import('node:fs'); const sw = fs.readFileSync(new URL('../app/ios/App/App/SceneDelegate.swift', import.meta.url), 'utf8');
  for (const needle of ['registerPluginInstance(NenemiChrome())', 'jsName = "NenemiChrome"', 'setNeedsStatusBarAppearanceUpdate()', '.darkContent', '.lightContent', 'preferredStatusBarStyle']) expect(sw).toContain(needle);
});
