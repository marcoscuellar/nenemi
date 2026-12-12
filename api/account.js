// NENEMI account deletion — Apple requires it in any app that lets people make an account.
//
// DELETE /api/account   headers: Authorization: Bearer <clerk token>
//   optional: ?device=<sync code> (or the x-nenemi-sync header) so what this device held before signing in goes too
//   -> { ok: true } once everything is gone:
//      1. any Stripe subscription is cancelled, so nobody keeps paying for an account that no longer exists
//      2. every uploaded file (Blob, under the user's own prefix)
//      3. the synced rooms row in Neon
//      4. the Clerk user itself
// Each piece that isn't configured (no Stripe, no Blob, no database) is skipped, not an error.
// The page clears its own browser copy and signs out after this answers.

import Stripe from 'stripe';
import { getIdentity, deleteUser, readSyncCode } from '../lib/auth.js';
import { lookupCode, purgeState } from '../lib/codes.js';

const STRIPE = process.env.STRIPE_SECRET_KEY || '';

async function cancelStripe(customerId) {
  if (!STRIPE || !customerId) return;
  const stripe = new Stripe(STRIPE);
  const subs = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
  for (const s of subs.data) {
    if (!['canceled', 'incomplete_expired'].includes(s.status)) await stripe.subscriptions.cancel(s.id);
  }
}

// What a sync code opens, if anything: a strong code resolves through its registration; an older code is its own key.
async function keyForSyncCode(req) {
  const sync = readSyncCode(req); if (!sync) return null;
  if (sync.strong) { try { const k = await lookupCode(sync.strong); if (k) return k; } catch (e) { return null; } }
  return sync.code;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'DELETE') { res.setHeader('Allow', 'DELETE'); return res.status(405).json({ error: 'method not allowed' }); }

  const who = await getIdentity(req);
  if (!who) return res.status(400).json({ error: 'missing sign-in' });
  if (who.error) return res.status(who.status).json({ error: who.error });
  if (who.kind !== 'user') return res.status(401).json({ error: 'sign_in' });

  try {
    await cancelStripe(who.meta?.stripeCustomerId);
    await purgeState(who.key);
    const deviceKey = await keyForSyncCode(req); // rows and files saved under this device's sync code before it signed in
    if (deviceKey && deviceKey !== who.key) await purgeState(deviceKey);
    await deleteUser(who.userId);
    console.log('nenemi account deleted', who.userId);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('nenemi /api/account', err?.message || err);
    return res.status(500).json({ error: 'delete failed' });
  }
}
