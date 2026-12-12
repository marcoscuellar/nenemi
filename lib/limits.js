// Limits for signed-out (sync-code) requests. Signed-in Clerk users skip all of this: their identity is already proven.
//
// Counters live in one small table (nenemi_limits), keyed by an HMAC of the address or the code (NENEMI_SYNC_PEPPER), never the raw value.
// A database error always fails OPEN: a broken counter must never lock a person out of their own rooms.
// Every refusal is HTTP 429 { error: 'rate_limited', rule, retry_after } (seconds); the page already treats a non-OK answer as "unavailable".
//
// Defaults (see docs/nenemi-sync-security.md in the handover folder):
//   600 requests/min per address, 300/min per code, 40 unknown-code lookups/hour per address, 30 new codes/day per address,
//   Claude: 40/day per synced code (10 for a code that never synced, 60/day per address across never-synced codes),
//   150/day per address (observe-only; NENEMI_AI_IP_ENFORCE=1 enforces), 600/day per address always.

import { createHmac } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { rowExists } from './codes.js';

const DB_URL =
  process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL || process.env.NEON_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED || '';

export const RULES = {
  addr_min: [600, 60], code_min: [300, 60], miss_hour: [40, 3600], newcode_day: [30, 86400], newrow_day: [30, 86400], delete_hour: [10, 3600],
  ai_code_synced: [40, 86400], ai_code_new: [10, 86400], ai_addr_new: [60, 86400], ai_addr_soft: [150, 86400], ai_addr_hard: [600, 86400],
};

let warned = false;
function pepper() {
  const p = process.env.NENEMI_SYNC_PEPPER || '';
  if (!p && !warned) { warned = true; console.warn('nenemi limits: NENEMI_SYNC_PEPPER is not set; counters use a built-in value'); }
  return p || 'nenemi-unset-pepper';
}
const mac = (kind, v) => createHmac('sha256', pepper()).update(kind + ':' + String(v)).digest('hex').slice(0, 32);

// Where the client is, as far as the platform tells us. Vercel sets these itself; a client-supplied x-forwarded-for is not trusted blindly.
export function addressOf(req) {
  const h = req.headers || {}, one = v => String(Array.isArray(v) ? v[0] : v ?? '').trim();
  const pick = one(h['x-real-ip']) || one(h['x-vercel-forwarded-for']).split(',')[0].trim() || one(h['x-forwarded-for']).split(',').pop().trim();
  return pick || 'unknown';
}

// ---- storage: one fixed window per key. Tests swap the store for an in-memory one. ----
let store = null;
let ready = null;
function dbStore() {
  const sql = neon(DB_URL);
  if (!ready) ready = sql`create table if not exists nenemi_limits (k text primary key, n integer not null, reset_at timestamptz not null)`.catch(e => { ready = null; throw e; });
  return {
    async hit(k, windowSec) {
      await ready;
      const rows = await sql`insert into nenemi_limits (k, n, reset_at) values (${k}, 1, now() + (${windowSec} * interval '1 second'))
        on conflict (k) do update set
          n = case when nenemi_limits.reset_at <= now() then 1 else nenemi_limits.n + 1 end,
          reset_at = case when nenemi_limits.reset_at <= now() then now() + (${windowSec} * interval '1 second') else nenemi_limits.reset_at end
        returning n, extract(epoch from (reset_at - now()))::int as ttl`;
      return { n: rows[0].n, ttl: Math.max(1, rows[0].ttl) };
    },
  };
}
export function __setStore(s) { store = s; } // tests only: a limiter store that needs no database
export function memoryStore(now = () => Date.now()) {
  const m = new Map();
  return { async hit(k, windowSec) { const t = now(), e = m.get(k); if (!e || e.reset <= t) { m.set(k, { n: 1, reset: t + windowSec * 1000 }); return { n: 1, ttl: windowSec }; } e.n++; return { n: e.n, ttl: Math.max(1, Math.ceil((e.reset - t) / 1000)) }; } };
}

// One counted hit. Returns { over, ttl, n }. No database or any error: not over.
async function hit(rule, subject) {
  const [limit, win] = RULES[rule];
  try {
    const s = store || (DB_URL ? (store = dbStore()) : null); if (!s) return { over: false, ttl: 0, n: 0 };
    const r = await s.hit(`${rule}:${mac(rule, subject)}`, win);
    return { over: r.n > limit, ttl: r.ttl, n: r.n };
  } catch (e) { console.error('nenemi limits', e?.message || e); return { over: false, ttl: 0, n: 0 }; }
}
function refuse(res, rule, ttl) {
  res.setHeader('Retry-After', String(ttl || 60));
  res.status(429).json({ error: 'rate_limited', rule, retry_after: ttl || 60 });
  return false;
}

// Signed-out callers only: a per-address and a per-code request rate. true = go on; false = a 429 was already sent.
export async function guardDevice(req, res, who) {
  if (!who || who.kind !== 'device') return true;
  const a = await hit('addr_min', addressOf(req)); if (a.over) return refuse(res, 'addr_min', a.ttl);
  const c = await hit('code_min', who.key); if (c.over) return refuse(res, 'code_min', c.ttl);
  return true;
}

// An unknown code looked up: counted per address, because guessing codes looks exactly like this.
export async function guardMiss(req, res, who) {
  const m = await hit('miss_hour', addressOf(req)); if (m.over) return refuse(res, 'miss_hour', m.ttl);
  return true;
}

// An identity error is answered here. An unregistered strong code in the header also counts as a miss.
export async function fail(req, res, who) {
  if (who && who.miss) { const m = await hit('miss_hour', addressOf(req)); if (m.over) return refuse(res, 'miss_hour', m.ttl); }
  res.status(who.status || 400).json({ error: who.error });
}

// A new code being registered (api/code.js).
export async function guardNewCode(req, res) {
  const n = await hit('newcode_day', addressOf(req)); if (n.over) return refuse(res, 'newcode_day', n.ttl);
  return true;
}

// A code about to write its first row. Existing rows are not counted.
export async function guardNewRow(req, res, who) {
  if (!who || who.kind !== 'device') return true;
  let exists = true; try { exists = await rowExists(who.key); } catch (e) { return true; }
  if (exists) return true;
  const n = await hit('newrow_day', addressOf(req)); if (n.over) return refuse(res, 'newrow_day', n.ttl);
  return true;
}

// Erasing a signed-out person's data: a handful an hour is plenty.
export async function guardDelete(req, res) {
  const n = await hit('delete_hour', addressOf(req)); if (n.over) return refuse(res, 'delete_hour', n.ttl);
  return true;
}

// A code that has made a row is "synced" (a few more Claude calls a day). Remembered per instance; the database is the fallback.
const synced = new Map();
export function markRegistered(key) { synced.set(String(key), Date.now()); }
async function isSynced(key) {
  const t = synced.get(String(key)); if (t && Date.now() - t < 600000) return true;
  try { if (await rowExists(key)) { synced.set(String(key), Date.now()); return true; } } catch (e) {}
  return false;
}

// Claude calls (and anything else that spends money or storage) by a signed-out caller.
export async function guardQuota(req, res, who) {
  if (!who || who.kind !== 'device') return true;
  const addr = addressOf(req), syncedCode = await isSynced(who.key);
  const hard = await hit('ai_addr_hard', addr); if (hard.over) return refuse(res, 'ai_addr_hard', hard.ttl);
  const soft = await hit('ai_addr_soft', addr);
  if (soft.over) { if (process.env.NENEMI_AI_IP_ENFORCE === '1') return refuse(res, 'ai_addr_soft', soft.ttl); if (soft.n === RULES.ai_addr_soft[0] + 1) console.log('nenemi limit observed (ai per address)'); }
  if (!syncedCode) { const g = await hit('ai_addr_new', addr); if (g.over) return refuse(res, 'ai_addr_new', g.ttl); }
  const c = await hit(syncedCode ? 'ai_code_synced' : 'ai_code_new', who.key); if (c.over) return refuse(res, syncedCode ? 'ai_code_synced' : 'ai_code_new', c.ttl);
  return true;
}
