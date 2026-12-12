// Who is asking? Clerk session token -> user, otherwise a legacy sync code.
// Nothing here trusts the client for identity: the token is verified with
// Clerk's public keys, and the plan comes from Clerk's user record or the
// owner list in NENEMI_ADMIN_EMAILS.

import { verifyToken, createClerkClient } from '@clerk/backend';
import { strongForm, strongEnabled, lookupCode, legacyRowExists } from './codes.js';

export const FREE_ROOMS = 2;
// Files (photos, PDFs) a single room can hold. Keeps storage from bloating; nothing saved is ever taken away.
export const ROOM_FILES = { free: 5, paid: 25 };
export function fileLimitFor(plan) { return plan === 'paid' ? ROOM_FILES.paid : ROOM_FILES.free; }

const SECRET = process.env.CLERK_SECRET_KEY || '';
const ADMINS = (process.env.NENEMI_ADMIN_EMAILS || '')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const CODE = /^[A-Za-z0-9_-]{4,64}$/;
console.log('nenemi admins configured:', ADMINS.length);

export function authEnabled() { return Boolean(SECRET); }

// small per-instance cache so we don't hit Clerk's user API on every save.
// A minute, so a fresh payment shows up fast; setPlan() also drops the entry.
const planCache = new Map(); // userId -> { plan, email, meta, at }
const PLAN_TTL = 60 * 1000;
const GRACE_MS = 3 * 24 * 60 * 60 * 1000; // a card that fails on renewal day doesn't lock anyone out that day

function clerk() { return createClerkClient({ secretKey: SECRET }); }

// The switch lives in Clerk publicMetadata: { plan: 'paid'|'lifetime'|'free', planSource: 'stripe'|'apple', planUntil: ISO, trialEnd: ISO|null, stripeCustomerId }
export function planFromMeta(meta, email) {
  if (!meta) meta = {};
  if (ADMINS.includes(String(email || '').toLowerCase())) return 'paid';
  if (meta.plan === 'lifetime') return 'paid';
  if (meta.plan === 'paid') {
    if (!meta.planUntil) return 'paid';
    const until = Date.parse(meta.planUntil);
    return Number.isFinite(until) && until + GRACE_MS > Date.now() ? 'paid' : 'free';
  }
  return 'free';
}

export async function lookupPlan(userId) {
  const hit = planCache.get(userId);
  if (hit && Date.now() - hit.at < PLAN_TTL) return hit;
  let plan = 'free', email = '', meta = {};
  try {
    const u = await clerk().users.getUser(userId);
    email = (u.primaryEmailAddress?.emailAddress || u.emailAddresses?.[0]?.emailAddress || '').toLowerCase();
    meta = u.publicMetadata || {};
    plan = planFromMeta(meta, email);
  } catch (e) {
    console.error('nenemi lookupPlan', e?.message || e);
  }
  // who (the account id), what came out, and whether it was an owner account: enough to debug a plan, no email address in routine logs
  console.log('nenemi plan', userId, plan, ADMINS.includes(email) ? 'owner' : '');
  const entry = { plan, email, meta, at: Date.now() };
  planCache.set(userId, entry);
  return entry;
}

// Billing webhooks write here. Merges into publicMetadata (Clerk merges one level deep) and forgets the cache.
export async function setPlan(userId, patch) {
  if (!SECRET) throw new Error('auth not configured');
  await clerk().users.updateUserMetadata(userId, { publicMetadata: patch });
  planCache.delete(userId);
  const { stripeCustomerId, ...shown } = patch || {}; // billing ids stay out of routine logs
  console.log('nenemi setPlan', userId, JSON.stringify(shown), stripeCustomerId ? 'with customer' : '');
}

// Account deletion (Settings > Delete account). Removes the Clerk user for good.
export async function deleteUser(userId) {
  if (!SECRET) throw new Error('auth not configured');
  await clerk().users.deleteUser(userId);
  planCache.delete(userId);
}

// Returns { kind: 'user', key, userId, plan, roomLimit }
//      or { kind: 'device', key, plan: 'free', roomLimit }
//      or null when the request carries no usable identity.
export async function getIdentity(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (token) {
    if (!SECRET) return { error: 'auth not configured', status: 503 };
    try {
      const claims = await verifyToken(token, { secretKey: SECRET });
      const userId = claims.sub;
      if (!userId) return { error: 'bad token', status: 401 };
      const { plan, email, meta } = await lookupPlan(userId);
      return { kind: 'user', key: `user:${userId}`, userId, email, meta, plan, roomLimit: plan === 'paid' ? Infinity : FREE_ROOMS };
    } catch (e) {
      return { error: 'invalid or expired sign-in', status: 401 };
    }
  }

  const sync = readSyncCode(req);
  if (!sync) return null;
  const legacy = { kind: 'device', key: sync.code, via: sync.via, plan: 'free', roomLimit: FREE_ROOMS };
  if (!sync.strong) return legacy;

  // Strong-shaped code in the header: it must be registered. A legacy row that happens to have this exact spelling still works.
  try {
    if (strongEnabled()) {
      const key = await lookupCode(sync.strong);
      if (key) return { kind: 'device', key, strong: true, via: 'header', plan: 'free', roomLimit: FREE_ROOMS };
    }
    if (await legacyRowExists(sync.code)) return legacy;
    return strongEnabled() ? { error: 'register_required', status: 403, miss: true } : { error: 'strong_codes_off', status: 503 };
  } catch (e) {
    console.error('nenemi identity', e?.message || e);
    return { error: 'temporarily unavailable', status: 503 };
  }
}

// A code travels in the x-nenemi-sync header (kept out of URLs and access logs) or, for pages that predate it, ?device=.
// A header that is present wins and is never second-guessed: if it is malformed there is no fall back to the query string.
// A strong code (20 base32 characters, hyphens/spaces/case ignored) is recognised in the header only; in ?device= it stays a plain legacy code.
// Returns { code: the text as sent, via, strong: canonical 20 characters | null } or null.
export function readSyncCode(req) {
  const one = v => String(Array.isArray(v) ? v[0] : v ?? '').trim();
  // "s_" + 32 hex is the shape of a strong code's internal key (it appears in file paths). It is a row id, never a credential,
  // so it can't be presented as a legacy code to read that row.
  const RESERVED = /^s_[0-9a-f]{32}$/;
  const h = req.headers?.['x-nenemi-sync'];
  if (h !== undefined && one(h) !== '') {
    const code = one(h), strong = strongForm(code);
    return (CODE.test(code) && !RESERVED.test(code)) || strong ? { code, via: 'header', strong } : null;
  }
  const q = one(req.query?.device);
  return CODE.test(q) && !RESERVED.test(q) ? { code: q, via: 'query', strong: null } : null;
}
