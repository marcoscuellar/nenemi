// Email drafts (Phase 4A). For a step that is an email, the model may write a first draft the person can copy or open
// in their own mail app. NENEMI never sends anything. The draft is checked before it leaves the server:
// no name, place or number nobody said, no exclamation marks, no signature name invented, a sane length.

import { isGrounded, calm } from './grounding.js';

export const DRAFT_LIMITS = { subject: 90, body: 1200 };
// steps that are about writing to someone
export const EMAIL_STEP = /\b(e-?mail|write to|reply to|respond to|follow up with|send (?:a |an |the )?(?:note|message|invoice|update|reminder|thanks)|message|ask)\b/i;

export function cleanDraft(d, vocab) {
  if (!d || typeof d !== 'object') return null;
  let subject = calm(String(d.subject || '').replace(/\s+/g, ' ').trim());
  let body = calm(String(d.body || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim());
  if (!subject || !body) return null;
  if (subject.length > DRAFT_LIMITS.subject || body.length > DRAFT_LIMITS.body) return null;
  if (/[<>]|\[[^\]]*\]|\{\{/.test(subject + body)) return null; // no template placeholders left in
  // each sentence is checked on its own: one invented name sinks the draft rather than being quietly patched
  const lines = (subject + '\n' + body).split(/\n+/).flatMap(l => l.split(/(?<=[.?])\s+/));
  for (const l of lines) { const t = l.trim(); if (t && !isGrounded(t.charAt(0).toLowerCase() + t.slice(1), vocab)) return null; }
  return { subject, body };
}
