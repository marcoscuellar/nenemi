// Registering a strong sync code.
//
// POST /api/code   body { code }   -> { ok: true, created: boolean }
//   The page makes the code itself (crypto.getRandomValues, 20 Crockford base32 characters) and registers it once before its first signed-out call.
//   Registering the same code twice (two devices, a retry after an interrupted request) is safe: one row, created: false the second time.
//   The server stores only a hash of the code and an opaque state key. It never echoes the code back.
// POST /api/code?action=migrate  -> 403 { error: 'migration_disabled' }   (the legacy-code migration is not turned on)
//
// Signed-out callers are limited per address (see lib/limits.js): 30 new codes a day.

import { strongForm, strongEnabled, registerCode } from '../lib/codes.js';
import { guardNewCode } from '../lib/limits.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (String(req.query?.action || '') === 'migrate') return res.status(403).json({ error: 'migration_disabled' });
  if (!strongEnabled()) return res.status(503).json({ error: 'strong_codes_off' });

  const canon = strongForm(req.body && req.body.code);
  if (!canon) return res.status(400).json({ error: 'bad_code' });
  if (!await guardNewCode(req, res)) return; // 429 already sent

  try {
    const { created } = await registerCode(canon);
    return res.status(200).json({ ok: true, created });
  } catch (err) {
    console.error('nenemi /api/code', err?.message || err);
    return res.status(503).json({ error: 'temporarily unavailable' });
  }
}
