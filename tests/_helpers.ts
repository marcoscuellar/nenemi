import { type Page, type BrowserContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Shared helpers for the redesign specs: the page is served from this folder as https://app.mynenemi.com with every request intercepted.
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ORIGIN = 'https://app.mynenemi.com';
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
export const INK = 'rgb(16, 42, 32)', CANVAS = 'rgb(255, 255, 255)', WHITE = 'rgb(255, 255, 255)', LINEN = 'rgb(246, 243, 237)', SEND = 'rgb(172, 92, 66)';

export async function boot(context: BrowserContext, extra = '') {
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== ORIGIN) return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
    if (u.pathname === '/api/config') return route.fulfill({ json: { billing: false, smartRouting: false, authEnabled: false, price: { monthly: 10.99, annual: 59.99 } } });
    if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: {} });
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] ?? 'application/octet-stream' });
  });
  await context.addInitScript(`try { localStorage.setItem('nenemi.onboarded', '1'); localStorage.setItem('nenemi.seen', '1'); } catch (e) {} ${extra}`);
}
export const watch = (page: Page) => { const e: string[] = []; page.on('pageerror', x => e.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load|net::ERR/.test(m.text())) e.push(m.text()); }); return e; };
export const open = async (page: Page) => { await page.goto(ORIGIN + '/'); await page.locator('#nxSplash').waitFor({ state: 'detached', timeout: 8000 }); await page.waitForTimeout(400); };
// WCAG contrast of two computed colors, in the page
export const ratio = (page: Page, fg: string, bg: string) => page.evaluate(([f, b]) => {
  const rgb = (c: string) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = ([r, g, b]: number[]) => { const k = [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]; };
  const a = lum(rgb(f)), c = lum(rgb(b)); return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
}, [fg, bg]);
export const css = (page: Page, sel: string, prop: string, pseudo?: string) => page.evaluate(([s, p, ps]) => getComputedStyle(document.querySelector(s as string)!, (ps as string) || null).getPropertyValue(p as string), [sel, prop, pseudo || '']);
export const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;
