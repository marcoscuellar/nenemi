import { test, expect } from '@playwright/test';
import { register } from 'node:module';
import { mkReq, mkRes, captureLogs } from './fakes/http';

// Strong sync codes (Stage 2A, server only): registration, header-only strong auth, deletion, outage. The real handlers run against an in-memory Neon and Blob.
process.env.DATABASE_URL = 'fake://db'; process.env.NENEMI_SYNC_PEPPER = 'test-pepper'; process.env.BLOB_READ_WRITE_TOKEN = 'fake-blob'; delete process.env.CLERK_SECRET_KEY; delete process.env.NENEMI_STRONG_CODES;
register('./fakes/hooks.mjs', import.meta.url);
const fake = (globalThis as any).__fakeDb ||= { codes: new Map(), states: new Map(), fail: false, queries: 0 };
const blobs: any[] = ((globalThis as any).__fakeBlobs ||= []);
let codes: any, limits: any, stateH: any, codeH: any;
test.beforeAll(async () => {
  codes = await import('../lib/codes.js'); limits = await import('../lib/limits.js'); stateH = (await import('../api/state.js')).default; codeH = (await import('../api/code.js')).default;
});
test.beforeEach(() => { fake.codes.clear(); fake.states.clear(); fake.fail = false; blobs.length = 0; limits.__setStore(limits.memoryStore()); delete process.env.NENEMI_STRONG_CODES; });
const call = async (h: any, method: string, o: any = {}) => { const res = mkRes(); await h(mkReq(method, o), res); return res; };
const GOOD = 'ABCDEFGHJKMNPQRSTVWX'; // 20 Crockford characters

test.describe('what a strong code is', () => {
  test('case, hyphens and spaces are ignored; look-alikes read as Crockford says; anything else is not strong', () => {
    expect(codes.strongForm(GOOD)).toBe(GOOD); expect(codes.strongForm('abcde-fghjk mnpqr-stvwx')).toBe(GOOD); expect(codes.strongForm('0000O00000iiii11110L'.replace(/i/g, 'I'))).toBe('00000000001111111101');
    for (const bad of ['', null, undefined, 'ABCDEFGHJKMNPQRSTVW', GOOD + 'A', 'ABCDEFGHJKMNPQRSTVWU', 'sage-river-1234', 'ABCDEFGHJKMNPQRSTVW!']) expect(codes.strongForm(bad as any), String(bad)).toBeNull();
  });
  test('a new code has the right shape; the state key is opaque and not derived back; the registry holds no raw code', async () => {
    const c = codes.newStrongCode(); expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{20}$/); const k = codes.stateKeyFor(c); expect(k).toMatch(/^s_[0-9a-f]{32}$/); expect(k).not.toContain(c.toLowerCase());
    await call(codeH, 'POST', { body: { code: c } }); expect(JSON.stringify([...fake.codes])).not.toContain(c); expect(JSON.stringify([...fake.codes])).toContain(k);
    expect(codes.stateKeyFor(c)).toBe(k); expect(codes.stateKeyFor(codes.newStrongCode())).not.toBe(k);
  });
});

test.describe('registration', () => {
  test('registers once; the same code again, in any spelling, is safe and says created: false; a bad code is 400', async () => {
    const a = await call(codeH, 'POST', { body: { code: GOOD } }); expect([a.statusCode, a.body]).toEqual([200, { ok: true, created: true }]);
    const b = await call(codeH, 'POST', { body: { code: 'abcde-fghjk-mnpqr-stvwx' } }); expect([b.statusCode, b.body]).toEqual([200, { ok: true, created: false }]); expect(fake.codes.size).toBe(1);
    for (const body of [{}, { code: 'sage-river-1234' }, { code: 12345 }, undefined]) { const r = await call(codeH, 'POST', { body }); expect(r.statusCode).toBe(400); expect(r.body).toEqual({ error: 'bad_code' }); }
    expect(JSON.stringify((await call(codeH, 'POST', { body: { code: GOOD } })).body)).not.toContain(GOOD);
  });
  test('twenty devices racing with the same code make exactly one row', async () => {
    const rs = await Promise.all(Array.from({ length: 20 }, () => call(codeH, 'POST', { body: { code: 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ' } }))); expect(rs.filter(r => r.body.created).length).toBe(1); expect(fake.codes.size).toBe(1);
  });
  test('the migration stub stays shut; GET is 405; switched off is 503', async () => {
    const m = await call(codeH, 'POST', { query: { action: 'migrate' } }); expect([m.statusCode, m.body]).toEqual([403, { error: 'migration_disabled' }]);
    expect((await call(codeH, 'GET')).statusCode).toBe(405);
    process.env.NENEMI_STRONG_CODES = 'off'; const off = await call(codeH, 'POST', { body: { code: GOOD } }); expect([off.statusCode, off.body]).toEqual([503, { error: 'strong_codes_off' }]);
  });
});

test.describe('using a strong code', () => {
  const hdr = (code = GOOD) => ({ 'x-nenemi-sync': code });
  test('unregistered: 403 register_required. Registered: it opens its own row, and only through the header', async () => {
    const miss = await call(stateH, 'GET', { headers: hdr() }); expect([miss.statusCode, miss.body]).toEqual([403, { error: 'register_required' }]);
    await call(codeH, 'POST', { body: { code: GOOD } });
    const g = await call(stateH, 'GET', { headers: hdr() }); expect(g.statusCode).toBe(200); expect(g.body.data).toBeNull();
    const put = await call(stateH, 'PUT', { headers: hdr(), body: { rooms: [{ id: 'r1', name: 'Taxes' }] } }); expect(put.statusCode).toBe(200);
    expect([...fake.states.keys()]).toEqual([codes.stateKeyFor(GOOD)]); expect((await call(stateH, 'GET', { headers: hdr('abcde fghjk mnpqr stvwx') })).body.data.rooms[0].name).toBe('Taxes');
    // the same text in ?device= is only a plain legacy code: it never reads the strong row
    const q = await call(stateH, 'GET', { query: { device: GOOD } }); expect(q.statusCode).toBe(200); expect(q.body.data).toBeNull();
  });
  test('the internal key shape is never a credential, in the header or the query', async () => {
    const key = codes.stateKeyFor(GOOD); fake.states.set(key, { data: { rooms: [{ name: 'secret' }] }, updated_at: 'x' });
    for (const o of [{ headers: { 'x-nenemi-sync': key } }, { query: { device: key } }]) { const r = await call(stateH, 'GET', o as any); expect(r.statusCode, JSON.stringify(o)).toBe(400); expect(JSON.stringify(r.body)).not.toContain('secret'); }
  });
  test('a legacy row that happens to be spelled like a strong code still works; a present malformed header never falls back to the query', async () => {
    fake.states.set(GOOD, { data: { rooms: [{ name: 'old' }] }, updated_at: 'x' }); expect((await call(stateH, 'GET', { headers: hdr() })).body.data.rooms[0].name).toBe('old');
    const r = await call(stateH, 'GET', { headers: { 'x-nenemi-sync': '!!' }, query: { device: 'sage-river-1234' } }); expect(r.statusCode).toBe(400);
  });
  test('legacy codes behave exactly as before, header or query', async () => {
    await call(stateH, 'PUT', { query: { device: 'sage-river-1234' }, body: { rooms: [{ id: 'a', name: 'A' }] } }); expect((await call(stateH, 'GET', { headers: { 'x-nenemi-sync': 'sage-river-1234' } })).body.data.rooms[0].name).toBe('A');
  });
  test('the free plan keeps its room limit and the first save keeps its slack', async () => {
    await call(codeH, 'POST', { body: { code: GOOD } }); const rooms = (n: number) => ({ rooms: Array.from({ length: n }, (_, i) => ({ id: 'r' + i, name: 'R' + i })) });
    expect((await call(stateH, 'PUT', { headers: hdr(), body: rooms(7) })).statusCode).toBe(200); expect((await call(stateH, 'PUT', { headers: hdr(), body: rooms(8) })).statusCode).toBe(402);
  });
});

test.describe('deleting what a signed-out person saved', () => {
  test('two confirmations are needed; then the row, its files and the code itself go, and the code stops working', async () => {
    await call(codeH, 'POST', { body: { code: GOOD } }); await call(stateH, 'PUT', { headers: { 'x-nenemi-sync': GOOD }, body: { rooms: [{ id: 'r1', name: 'x' }] } });
    blobs.push({ pathname: codes.stateKeyFor(GOOD) + '/1-a.png', url: 'https://blob.example/mine' }, { pathname: 's_other/1-b.png', url: 'https://blob.example/theirs' });
    const h = { 'x-nenemi-sync': GOOD };
    expect((await call(stateH, 'DELETE', { headers: h, body: { confirm: 'delete my data' } })).body).toEqual({ error: 'confirm_required' });
    expect((await call(stateH, 'DELETE', { headers: { ...h, 'x-nenemi-confirm': 'delete-my-data' }, body: {} })).body).toEqual({ error: 'confirm_required' });
    expect(fake.states.size).toBe(1);
    const ok = await call(stateH, 'DELETE', { headers: { ...h, 'x-nenemi-confirm': 'delete-my-data' }, body: { confirm: 'delete my data' } }); expect([ok.statusCode, ok.body]).toEqual([200, { ok: true }]);
    expect(fake.states.size).toBe(0); expect(fake.codes.size).toBe(0); expect(blobs.map(b => b.url)).toEqual(['https://blob.example/theirs']);
    expect((await call(stateH, 'GET', { headers: h })).statusCode).toBe(403);
  });
  test('a legacy code can be erased the same way, and only the credential in the request decides what goes', async () => {
    fake.states.set('sage-river-1234', { data: {}, updated_at: 'x' }); fake.states.set('someone-else-9999', { data: {}, updated_at: 'x' });
    const r = await call(stateH, 'DELETE', { headers: { 'x-nenemi-sync': 'sage-river-1234', 'x-nenemi-confirm': 'delete-my-data' }, body: { confirm: 'delete my data' } }); expect(r.statusCode).toBe(200);
    expect([...fake.states.keys()]).toEqual(['someone-else-9999']);
  });
  test('nothing to delete with no credential', async () => { expect((await call(stateH, 'DELETE', { headers: { 'x-nenemi-confirm': 'delete-my-data' }, body: { confirm: 'delete my data' } })).statusCode).toBe(400); });
});

test.describe('outage and logs', () => {
  test('a database outage is 503, never a pass; strong codes do not fall open', async () => {
    await call(codeH, 'POST', { body: { code: GOOD } }); fake.fail = true;
    const r = await call(stateH, 'GET', { headers: { 'x-nenemi-sync': GOOD } }); expect(r.statusCode).toBe(503); expect(r.body.data).toBeUndefined();
    expect((await call(codeH, 'POST', { body: { code: 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ' } })).statusCode).toBe(503);
  });
  test('no log line ever carries a code, a key, or what someone saved', async () => {
    const cap = captureLogs();
    try {
      await call(codeH, 'POST', { body: { code: GOOD } }); await call(stateH, 'PUT', { headers: { 'x-nenemi-sync': GOOD }, body: { rooms: [{ id: 'r', name: 'private words' }] } }); await call(stateH, 'GET', { headers: { 'x-nenemi-sync': 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ' } });
      fake.fail = true; await call(stateH, 'GET', { headers: { 'x-nenemi-sync': GOOD } }); await call(codeH, 'POST', { body: { code: GOOD } });
    } finally { cap.restore(); }
    const all = cap.lines.join('\n'); for (const secret of [GOOD, codes.stateKeyFor(GOOD), 'ZZZZZ', 'private words']) expect(all).not.toContain(secret);
  });
});
