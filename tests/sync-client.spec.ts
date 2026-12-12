import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, ORIGIN } from './_helpers';

// The page's side of the sync-code security (Stage 2B): the code is made on the device with crypto.getRandomValues, registered before the first
// signed-out call, sent only in the x-nenemi-sync header (never in a URL), and a typed strong code has to exist already.
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
type Server = { reqs: { method: string; url: string; headers: Record<string, string>; body: string }[]; registered: Set<string>; stateRows: Map<string, any>; codeDown: boolean; deleted: string[] };
async function serve(context: BrowserContext, init = ''): Promise<Server> {
  const srv: Server = { reqs: [], registered: new Set(), stateRows: new Map(), codeDown: false, deleted: [] };
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin !== ORIGIN) return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
    if (u.pathname === '/api/config') return route.fulfill({ json: { billing: false, smartRouting: false, authEnabled: false, price: { monthly: 10.99, annual: 59.99 } } });
    if (u.pathname.startsWith('/api/')) {
      const h = req.headers(), body = req.postData() || ''; srv.reqs.push({ method: req.method(), url: u.pathname + u.search, headers: h, body });
      const code = (h['x-nenemi-sync'] || '').toUpperCase().replace(/[\s-]/g, '');
      if (u.pathname === '/api/code') { if (srv.codeDown) return route.fulfill({ status: 503, json: { error: 'temporarily unavailable' } }); const c = JSON.parse(body || '{}').code; const created = !srv.registered.has(c); srv.registered.add(c); return route.fulfill({ json: { ok: true, created } }); }
      if (u.pathname === '/api/state') {
        const strongShaped = /^[0-9A-HJKMNP-TV-Z]{20}$/.test(code), known = strongShaped ? srv.registered.has(code) : true;
        if (strongShaped && !known) return route.fulfill({ status: 403, json: { error: 'register_required' } });
        if (req.method() === 'DELETE') { srv.deleted.push(code || h['x-nenemi-sync']); return route.fulfill({ json: { ok: true } }); }
        if (req.method() === 'PUT') { srv.stateRows.set(code || h['x-nenemi-sync'], JSON.parse(body)); return route.fulfill({ json: { ok: true, plan: 'free', roomLimit: 2 } }); }
        return route.fulfill({ json: { data: srv.stateRows.get(code || h['x-nenemi-sync']) ?? null, plan: 'free', roomLimit: 2, signedIn: false } });
      }
      return route.fulfill({ status: 503, json: {} });
    }
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] ?? 'application/octet-stream' });
  });
  await context.addInitScript(`try { localStorage.setItem('nenemi.onboarded', '1'); localStorage.setItem('nenemi.seen', '1'); } catch (e) {} ${init}`);
  return srv;
}
const go = async (page: Page, hash = '') => { await page.goto(ORIGIN + '/' + hash); await page.locator('#nxSplash').waitFor({ state: 'detached', timeout: 8000 }); await page.waitForTimeout(500); };
const ls = (page: Page, k: string) => page.evaluate(k2 => localStorage.getItem(k2), k);
declare const pushState: any, pullState: any, rooms: any, save: any, changeSync: any, deleteSyncData: any, newSyncCode: any, syncCode: any;
const CROCKFORD = /^[0-9A-HJKMNP-TV-Z]{20}$/;

test.describe('a new device', () => {
  test('makes its own strong code, registers it BEFORE its first state call, and sends it only in the header', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const srv = await serve(ctx); await go(page);
    const code = await ls(page, 'nenemi.sync'); expect(code).toMatch(CROCKFORD);
    await page.evaluate(() => { rooms.push({ id: 'r1', name: 'Taxes', one_liner: '', loops: [], log: [] }); save(); return pushState(); }); await page.waitForTimeout(500);
    const calls = srv.reqs.filter(r => /^\/api\/(code|state)/.test(r.url)); const iCode = calls.findIndex(r => r.url === '/api/code'), iState = calls.findIndex(r => r.url.startsWith('/api/state'));
    expect(iCode).toBeGreaterThanOrEqual(0); expect(iCode).toBeLessThan(iState); expect(JSON.parse(calls[iCode].body)).toEqual({ code: code });
    for (const r of calls.filter(r => r.url.startsWith('/api/state'))) { expect(r.url, 'never in the address').toBe('/api/state'); expect(r.headers['x-nenemi-sync']).toBe(code); }
    expect(srv.reqs.some(r => /device=/.test(r.url))).toBe(false); expect(await ls(page, 'nenemi.sync.reg')).toBe('ok'); expect([...srv.stateRows.keys()]).toEqual([code]); await ctx.close();
  });
  test('the code is made from crypto.getRandomValues only, never Math.random; two devices never share one', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); await serve(ctx); await go(page);
    const src = await page.evaluate(() => newSyncCode.toString()); expect(src).toContain('getRandomValues'); expect(src).not.toContain('Math.random');
    const codes = await page.evaluate(() => Array.from({ length: 200 }, () => newSyncCode())); expect(new Set(codes).size).toBe(200); for (const c of codes) expect(c).toMatch(CROCKFORD);
    const spread = new Set(codes.join('')); expect(spread.size).toBeGreaterThan(25); await ctx.close();
  });
  test('shown in groups of five to read and type; the stored form has no separators', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); await serve(ctx); await go(page);
    const shown = await page.evaluate(() => (window as any).showCode(syncCode())); expect(shown).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/); expect(shown.replace(/-/g, '')).toBe(await ls(page, 'nenemi.sync')); await ctx.close();
  });
  test('offline or interrupted: the app works, registration stays pending, and the next call finishes it', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const srv = await serve(ctx); srv.codeDown = true; await go(page);
    await page.evaluate(() => { rooms.push({ id: 'r1', name: 'Offline room', one_liner: '', loops: [], log: [] }); save(); return pushState(); }); await page.waitForTimeout(400);
    expect(await ls(page, 'nenemi.sync.reg')).toBe('pending'); expect(await page.evaluate(() => rooms.some((r: any) => r.name === 'Offline room'))).toBe(true);
    srv.codeDown = false; await page.evaluate(() => pushState()); await page.waitForTimeout(500); expect(await ls(page, 'nenemi.sync.reg')).toBe('ok'); expect(srv.registered.size).toBe(1); await ctx.close();
  });
});

test.describe('people who already have a plain code', () => {
  test('it is left exactly as it is: no registration, and it travels in the header too', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const srv = await serve(ctx, `localStorage.setItem('nenemi.sync', 'sage-river-1234');`); await go(page);
    await page.evaluate(() => pushState()); await page.waitForTimeout(400);
    expect(srv.reqs.some(r => r.url === '/api/code')).toBe(false); expect(await ls(page, 'nenemi.sync')).toBe('sage-river-1234'); expect(srv.reqs.filter(r => r.url.startsWith('/api/state')).every(r => r.headers['x-nenemi-sync'] === 'sage-river-1234' && r.url === '/api/state')).toBe(true); await ctx.close();
  });
});

test.describe('typing a code in', () => {
  const answer = new WeakMap<Page, { text: string; msgs: string[] }>();
  const type = async (page: Page, text: string) => {
    let a = answer.get(page); if (!a) { a = { text: '', msgs: [] }; answer.set(page, a); const st = a; page.on('dialog', async d => { st.msgs.push(d.message()); if (d.type() === 'prompt') await d.accept(st.text); else await d.accept(); }); }
    a.text = text; a.msgs.length = 0; await page.evaluate(() => changeSync()); await page.waitForTimeout(700); return [...a.msgs];
  };
  test('a strong code that exists is accepted in any spelling and brings the rooms; the typed text is stored in canonical form', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const srv = await serve(ctx); const other = 'ABCDEFGHJKMNPQRSTVWX'; srv.registered.add(other); srv.stateRows.set(other, { rooms: [{ id: 'x', name: 'From my laptop', one_liner: '', loops: [], log: [] }], savedAt: Date.now() + 1e6 }); await go(page);
    await type(page, 'abcde-fghjk mnpqr-stvwx'); expect(await ls(page, 'nenemi.sync')).toBe(other); expect(await ls(page, 'nenemi.sync.reg')).toBe('ok'); await page.waitForTimeout(500); expect(await page.evaluate(() => rooms.some((r: any) => r.name === 'From my laptop'))).toBe(true); await ctx.close();
  });
  test('a strong code that does not exist is refused, and nothing changes', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); await serve(ctx); await go(page); const mine = await ls(page, 'nenemi.sync');
    const msgs = await type(page, 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ'); expect(msgs.join(' ')).toMatch(/not one NENEMI knows/); expect(await ls(page, 'nenemi.sync')).toBe(mine); await ctx.close();
  });
  test('a plain code is still accepted; junk is not', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); await serve(ctx); await go(page);
    await type(page, 'sage-river-1234'); expect(await ls(page, 'nenemi.sync')).toBe('sage-river-1234'); const msgs = await type(page, 'no way!'); expect(msgs.join(' ')).toMatch(/Letters, numbers, dashes/); expect(await ls(page, 'nenemi.sync')).toBe('sage-river-1234'); await ctx.close();
  });
});

test.describe('deleting the data saved on a code', () => {
  test('two confirmations, then the request carries both; the code is retired and this device keeps its rooms', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const srv = await serve(ctx); await go(page); const mine = await ls(page, 'nenemi.sync');
    await page.evaluate(() => { rooms.push({ id: 'r1', name: 'Keep me', one_liner: '', loops: [], log: [] }); save(); });
    const dialogs: string[] = []; page.on('dialog', d => { dialogs.push(d.type() + ':' + d.message().slice(0, 30)); d.accept(); }); await page.evaluate(() => deleteSyncData()); await page.waitForTimeout(600);
    expect(dialogs.filter(d => d.startsWith('confirm')).length).toBe(2); const del = srv.reqs.find(r => r.method === 'DELETE')!; expect(del.headers['x-nenemi-confirm']).toBe('delete-my-data'); expect(JSON.parse(del.body)).toEqual({ confirm: 'delete my data' }); expect(del.url).toBe('/api/state');
    expect(srv.deleted).toEqual([mine]); const fresh = await ls(page, 'nenemi.sync'); expect(fresh).toMatch(CROCKFORD); expect(fresh).not.toBe(mine); expect(await ls(page, 'nenemi.sync.reg')).toBe('pending'); expect(await page.evaluate(() => rooms.some((r: any) => r.name === 'Keep me'))).toBe(true); await ctx.close();
  });
  test('declining the first or the second confirmation sends nothing', async ({ browser }) => {
    for (const refuseAt of [1, 2]) {
      const ctx = await browser.newContext(); const page = await ctx.newPage(); const srv = await serve(ctx); await go(page); let n = 0; page.on('dialog', d => { n++; if (n === refuseAt) d.dismiss(); else d.accept(); });
      await page.evaluate(() => deleteSyncData()); await page.waitForTimeout(400); expect(srv.reqs.some(r => r.method === 'DELETE')).toBe(false); await ctx.close();
    }
  });
});

test.describe('arriving from www with a handoff', () => {
  const pack = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  test('the fragment is cleared first; only known keys are applied, never over what is already here; a bad code is dropped', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); await serve(ctx);
    const h = '#handoff=' + pack({ 'nenemi.sync': 'ABCDEFGHJKMNPQRSTVWX', 'nenemi.lastRoom': 'r9', 'nenemi.evil': 'x', 'other.key': 'y', 'nenemi.seen': 'zz' });
    await page.goto(ORIGIN + '/' + h); await page.locator('#nxSplash').waitFor({ state: 'detached', timeout: 8000 });
    expect(await page.evaluate(() => location.hash)).toBe(''); expect(await ls(page, 'nenemi.sync')).toBe('ABCDEFGHJKMNPQRSTVWX'); expect(await ls(page, 'nenemi.lastRoom')).toBe('r9'); expect(await ls(page, 'nenemi.evil')).toBeNull(); expect(await ls(page, 'other.key')).toBeNull(); expect(await ls(page, 'nenemi.seen')).toBe('1'); await ctx.close();
    const c2 = await browser.newContext(); const p2 = await c2.newPage(); await serve(c2);
    await p2.goto(ORIGIN + '/#handoff=' + pack({ 'nenemi.sync': '../../etc passwd' })); await p2.locator('#nxSplash').waitFor({ state: 'detached', timeout: 8000 });
    expect(await ls(p2, 'nenemi.sync')).toMatch(CROCKFORD); await c2.close();
  });
});
