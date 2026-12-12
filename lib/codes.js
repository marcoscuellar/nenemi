// Strong sync codes (Stage 2A of the sync-code security work). A strong code is 20 characters of Crockford base32 (about 100 bits),
// made on the device, registered once, and only ever stored here as a hash. The state row it opens lives under an opaque key
// ("s_" + 32 hex) that cannot be turned back into the code and is never a credential itself.
//
// Nothing here logs a code, a hash, or a key.

import { createHash, randomBytes } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { list, del } from '@vercel/blob';

const DB_URL =
  process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL || process.env.NEON_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED || '';
const BLOB = process.env.BLOB_READ_WRITE_TOKEN || '';

export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: no I, L, O, U
const STRONG = /^[0-9A-HJKMNP-TV-Z]{20}$/;
export const RESERVED_KEY = /^s_[0-9a-f]{32}$/;

const sha = s => createHash('sha256').update(s).digest('hex');

// What a strong code looks like once case, hyphens and spaces are ignored (and O/I/L read as 0/1/1, as Crockford says).
// Returns the canonical 20 characters, or null when the text is not strong-shaped.
export function strongForm(text) {
  const t = String(text ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return STRONG.test(t) ? t : null;
}
// The opaque state key for a canonical code, and the hash that is stored to recognise it.
export const stateKeyFor = canon => 's_' + sha('state:' + canon).slice(0, 32);
const codeHash = canon => sha('code:' + canon);

// A new random code (the page makes its own with crypto.getRandomValues; this is for tools and tests).
export function newStrongCode() {
  const b = randomBytes(20); let out = '';
  for (let i = 0; i < 20; i++) out += ALPHABET[b[i] & 31];
  return out;
}

export function strongEnabled() { return Boolean(DB_URL) && process.env.NENEMI_STRONG_CODES !== 'off'; }

let ready = null;
function db() {
  const sql = neon(DB_URL);
  if (!ready) {
    ready = sql`create table if not exists nenemi_codes (
      code_hash  text primary key,
      state_key  text not null,
      created_at timestamptz not null default now()
    )`.then(() => sql`create table if not exists nenemi_state (
      device_id  text primary key,
      data       jsonb not null,
      updated_at timestamptz not null default now()
    )`).catch(e => { ready = null; throw e; });
  }
  return ready.then(() => sql);
}

// The state key a registered code opens, or null when it was never registered.
export async function lookupCode(canon) {
  const sql = await db();
  const rows = await sql`select state_key from nenemi_codes where code_hash = ${codeHash(canon)}`;
  return rows[0] ? rows[0].state_key : null;
}

// Register once. Two devices racing with the same code get one row: the second sees created: false and the same key.
export async function registerCode(canon) {
  const sql = await db(); const key = stateKeyFor(canon);
  const rows = await sql`insert into nenemi_codes (code_hash, state_key) values (${codeHash(canon)}, ${key})
                         on conflict (code_hash) do nothing returning state_key`;
  return { created: rows.length > 0, key };
}

// An older, plain sync code that already has a row. Still works exactly as before.
export async function legacyRowExists(code) {
  const sql = await db();
  const rows = await sql`select 1 as x from nenemi_state where device_id = ${code}`;
  return rows.length > 0;
}
export async function rowExists(key) { return legacyRowExists(key); }

// Everything held under one key: its uploaded files, its state row, and (for a strong key) the code that opens it.
export async function purgeState(key) {
  if (BLOB) {
    const prefix = String(key).replace(/[^a-zA-Z0-9_-]/g, '_') + '/'; // the same prefix api/upload.js writes under
    let cursor;
    do {
      const page = await list({ prefix, cursor, limit: 1000, token: BLOB });
      if (page.blobs.length) await del(page.blobs.map(b => b.url), { token: BLOB });
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  const sql = await db();
  await sql`delete from nenemi_state where device_id = ${key}`;
  if (RESERVED_KEY.test(key)) await sql`delete from nenemi_codes where state_key = ${key}`;
}
