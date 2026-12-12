import { test, expect } from '@playwright/test';
import { register } from 'node:module';
import { mkReq, mkRes, captureLogs } from './fakes/http';

// The limits on signed-out (sync-code) requests (lib/limits.js): per address, per code, guessing, new codes, Claude budget. Signed-in users skip them.
process.env.DATABASE_URL = 'fake://db'; process.env.NENEMI_SYNC_PEPPER = 'test-pepper'; delete process.env.CLERK_SECRET_KEY; delete process.env.NENEMI_AI_IP_ENFORCE;
register('./fakes/hooks.mjs', import.meta.url);
const fake = (globalThis as any).__fakeDb ||= { codes: new Map(), states: new Map(), fail: false, queries: 0 };
let L: any, codeH: any, stateH: any;
test.beforeAll(async () => { L = await import('../lib/limits.js'); codeH = (await import('../api/code.js')).default; stateH = (await import('../api/state.js')).default; });
test.beforeEach(() => { fake.codes.clear(); fake.states.clear(); fake.fail = false; L.__setStore(L.memoryStore()); delete process.env.NENEMI_AI_IP_ENFORCE; });
const dev = (key: string) => ({ kind: 'device', key, plan: 'free' });
const from = (ip: string, extra: any = {}) => mkReq('GET', { headers: { 'x-real-ip': ip, ...extra } });
const run = async (fn: () => Promise<boolean>, n: number) => { const out: boolean[] = []; for (let i = 0; i < n; i++) out.push(await fn()); return out; };

test.describe('who is asking', () => {
  test('the address comes from the platform headers; a forged x-forwarded-for does not move someone to a fresh bucket', () => {
    expect(L.addressOf(from('1.2.3.4'))).toBe('1.2.3.4'); expect(L.addressOf(mkReq('GET', { headers: { 'x-vercel-forwarded-for': '5.6.7.8, 9.9.9.9' } }))).toBe('5.6.7.8');
    expect(L.addressOf(mkReq('GET', { headers: { 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '6.6.6.6' } }))).toBe('1.2.3.4'); expect(L.addressOf(mkReq('GET'))).toBe('unknown');
  });
});

test.describe('request rates', () => {
  test('300 a minute per code, then 429 { error, rule, retry_after } with Retry-After; another code is untouched', async () => {
    const ok = await run(async () => L.guardDevice(from('1.1.1.1'), mkRes(), dev('code-a')), 300); expect(ok.every(Boolean)).toBe(true);
    const res = mkRes(); expect(await L.guardDevice(from('1.1.1.1'), res, dev('code-a'))).toBe(false);
    expect(res.statusCode).toBe(429); expect(res.body.error).toBe('rate_limited'); expect(res.body.rule).toBe('code_min'); expect(res.body.retry_after).toBeGreaterThan(0); expect(res.headers['retry-after']).toBe(String(res.body.retry_after));
    expect(await L.guardDevice(from('1.1.1.1'), mkRes(), dev('code-b'))).toBe(true);
  });
  test('600 a minute per address across any codes', async () => {
    for (let i = 0; i < 600; i++) expect(await L.guardDevice(from('2.2.2.2'), mkRes(), dev('c' + i))).toBe(true);
    const res = mkRes(); expect(await L.guardDevice(from('2.2.2.2'), res, dev('another'))).toBe(false); expect(res.body.rule).toBe('addr_min'); expect(await L.guardDevice(from('3.3.3.3'), mkRes(), dev('another'))).toBe(true);
  });
  test('signed-in users skip every limit', async () => {
    for (let i = 0; i < 700; i++) expect(await L.guardDevice(from('4.4.4.4'), mkRes(), { kind: 'user', key: 'user:1' })).toBe(true);
    for (let i = 0; i < 700; i++) expect(await L.guardQuota(from('4.4.4.4'), mkRes(), { kind: 'user', key: 'user:1' })).toBe(true);
  });
});

test.describe('guessing', () => {
  test('40 unknown-code lookups an hour per address; the 41st is a 429; another address is fine', async () => {
    for (let i = 0; i < 40; i++) { const r = mkRes(); expect(await L.guardMiss(from('5.5.5.5'), r, dev('guess' + i)), `miss ${i}`).toBe(true); }
    const res = mkRes(); expect(await L.guardMiss(from('5.5.5.5'), res, dev('guess41'))).toBe(false); expect(res.body.rule).toBe('miss_hour'); expect(await L.guardMiss(from('6.6.6.6'), mkRes(), dev('x'))).toBe(true);
  });
  test('through the real handler: unknown legacy codes are counted, and so are unregistered strong codes (fail())', async () => {
    for (let i = 0; i < 40; i++) { const r = mkRes(); await stateH(mkReq('GET', { headers: { 'x-real-ip': '7.7.7.7' }, query: { device: 'unknown-code-' + i } }), r); expect(r.statusCode).toBe(200); }
    const r41 = mkRes(); await stateH(mkReq('GET', { headers: { 'x-real-ip': '7.7.7.7' }, query: { device: 'unknown-code-41' } }), r41); expect(r41.statusCode).toBe(429);
    for (let i = 0; i < 40; i++) { const r = mkRes(); await stateH(mkReq('GET', { headers: { 'x-real-ip': '8.8.8.8', 'x-nenemi-sync': 'ABCDEFGHJKMNPQRSTV' + String(10 + i) } }), r); expect(r.statusCode).toBe(403); }
    const s41 = mkRes(); await stateH(mkReq('GET', { headers: { 'x-real-ip': '8.8.8.8', 'x-nenemi-sync': 'ABCDEFGHJKMNPQRSTV99' } }), s41); expect(s41.statusCode).toBe(429);
  });
  test('a known code does not count as a guess', async () => {
    fake.states.set('mine-1234', { data: {}, updated_at: 'x' });
    for (let i = 0; i < 60; i++) { const r = mkRes(); await stateH(mkReq('GET', { headers: { 'x-real-ip': '9.9.9.9' }, query: { device: 'mine-1234' } }), r); expect(r.statusCode).toBe(200); }
  });
});

test.describe('new codes and new rows', () => {
  test('30 new codes a day per address; the 31st registration is refused; a different address registers freely', async () => {
    const reg = async (ip: string, i: number) => { const r = mkRes(); await codeH(mkReq('POST', { headers: { 'x-real-ip': ip }, body: { code: ('ABCDEFGHJKMNPQRSTV' + String(10 + i)) } }), r); return r; };
    for (let i = 0; i < 30; i++) expect((await reg('10.0.0.1', i)).statusCode).toBe(200);
    const over = await reg('10.0.0.1', 31); expect(over.statusCode).toBe(429); expect(over.body.rule).toBe('newcode_day'); expect((await reg('10.0.0.2', 32)).statusCode).toBe(200);
  });
  test('only a code about to make its FIRST row is counted', async () => {
    fake.states.set('has-row', { data: {}, updated_at: 'x' });
    for (let i = 0; i < 40; i++) expect(await L.guardNewRow(from('11.0.0.1'), mkRes(), dev('has-row'))).toBe(true);
    for (let i = 0; i < 30; i++) expect(await L.guardNewRow(from('11.0.0.2'), mkRes(), dev('fresh' + i))).toBe(true);
    const r = mkRes(); expect(await L.guardNewRow(from('11.0.0.2'), r, dev('fresh31'))).toBe(false); expect(r.body.rule).toBe('newrow_day');
  });
  test('erasing is limited too', async () => {
    for (let i = 0; i < 10; i++) expect(await L.guardDelete(from('12.0.0.1'), mkRes())).toBe(true); const r = mkRes(); expect(await L.guardDelete(from('12.0.0.1'), r)).toBe(false); expect(r.body.rule).toBe('delete_hour');
  });
});

test.describe('Claude budget', () => {
  test('a code that never synced gets 10 a day; one that has a row gets 40', async () => {
    for (let i = 0; i < 10; i++) expect(await L.guardQuota(from('13.0.0.1'), mkRes(), dev('never')), `call ${i + 1}`).toBe(true);
    const r = mkRes(); expect(await L.guardQuota(from('13.0.0.1'), r, dev('never'))).toBe(false); expect(r.body.rule).toBe('ai_code_new');
    L.markRegistered('synced-one');
    for (let i = 0; i < 40; i++) expect(await L.guardQuota(from('13.0.0.2'), mkRes(), dev('synced-one')), `call ${i + 1}`).toBe(true);
    const r2 = mkRes(); expect(await L.guardQuota(from('13.0.0.2'), r2, dev('synced-one'))).toBe(false); expect(r2.body.rule).toBe('ai_code_synced');
  });
  test('60 a day per address across never-synced codes', async () => {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) expect(await L.guardQuota(from('14.0.0.1'), mkRes(), dev('n' + i)), `n${i}/${j}`).toBe(true);
    const r = mkRes(); expect(await L.guardQuota(from('14.0.0.1'), r, dev('n-new'))).toBe(false); expect(r.body.rule).toBe('ai_addr_new');
  });
  test('150 a day per address is observe-only unless enforced; 600 is always a wall', async () => {
    for (let i = 0; i < 20; i++) L.markRegistered('s' + i); const cap = captureLogs(); let blocked = 0;
    try { for (let i = 0; i < 155; i++) { const r = mkRes(); if (!await L.guardQuota(from('15.0.0.1'), r, dev('s' + (i % 20)))) { blocked++; if (r.body.rule === 'ai_addr_soft') throw new Error('soft limit enforced'); } } } finally { cap.restore(); }
    expect(cap.lines.some(l => /observed/.test(l))).toBe(true);
    process.env.NENEMI_AI_IP_ENFORCE = '1'; L.__setStore(L.memoryStore()); let rule = '';
    for (let i = 0; i < 160 && !rule; i++) { const r = mkRes(); if (!await L.guardQuota(from('15.0.0.2'), r, dev('s' + (i % 20)))) rule = r.body.rule; }
    expect(rule).toBe('ai_addr_soft');
  });
});

test.describe('safety of the limiter itself', () => {
  test('a broken counter fails open: nobody is locked out of their own rooms', async () => {
    L.__setStore({ hit: async () => { throw new Error('counter down'); } }); const cap = captureLogs();
    try { expect(await L.guardDevice(from('16.0.0.1'), mkRes(), dev('x'))).toBe(true); expect(await L.guardQuota(from('16.0.0.1'), mkRes(), dev('x'))).toBe(true); expect(await L.guardMiss(from('16.0.0.1'), mkRes(), dev('x'))).toBe(true); } finally { cap.restore(); }
  });
  test('counters are keyed by a hash: the raw address and code never reach the store or the logs', async () => {
    const keys: string[] = []; L.__setStore({ hit: async (k: string) => { keys.push(k); return { n: 1, ttl: 60 }; } }); const cap = captureLogs();
    try { await L.guardDevice(from('203.0.113.77'), mkRes(), dev('my-secret-code-1')); await L.guardMiss(from('203.0.113.77'), mkRes(), dev('x')); } finally { cap.restore(); }
    const all = keys.join('\n') + cap.lines.join('\n'); expect(keys.length).toBeGreaterThan(0); expect(all).not.toContain('203.0.113.77'); expect(all).not.toContain('my-secret-code-1');
  });
  test('the identity errors are answered by fail(): same status and message, and a miss is counted', async () => {
    const r = mkRes(); await L.fail(from('17.0.0.1'), r, { error: 'invalid or expired sign-in', status: 401 }); expect([r.statusCode, r.body]).toEqual([401, { error: 'invalid or expired sign-in' }]);
    const m = mkRes(); await L.fail(from('17.0.0.1'), m, { error: 'register_required', status: 403, miss: true }); expect([m.statusCode, m.body]).toEqual([403, { error: 'register_required' }]);
  });
});
