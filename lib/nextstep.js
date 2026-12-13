// Next-step suggestions (Phase 3). After a step is finished, the model may offer what could come next in that room:
// an existing open step to bring forward, a new small step, or nothing. Everything it says is checked here first.
// It is an offer, never an order: nothing is added or moved until the person taps a named button.

import { isGrounded, calm } from './grounding.js';
import { cleanCue } from './cues.js';

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;

// d: { kind: 'existing'|'new'|'none', existing_step, step, suggestion }
// openSteps: the room's open step texts as the person wrote them; vocab: sourceVocabulary of what they said and their rooms
export function cleanNextStep(d, openSteps, vocab) {
  const none = { kind: 'none', existing_step: null, step: null, suggestion: null };
  if (!d || typeof d !== 'object') return none;
  const open = (Array.isArray(openSteps) ? openSteps : []).map(String);
  const suggestion = d.suggestion ? cleanCue(d.suggestion, vocab, 16) : null;
  if (d.kind === 'existing') {
    const hit = open.find(o => norm(o) === norm(d.existing_step)); // only a step that really exists, matched exactly
    return hit ? { kind: 'existing', existing_step: hit, step: null, suggestion } : none;
  }
  if (d.kind === 'new') {
    let step = calm(String(d.step || '').replace(/\s+/g, ' ').trim()).replace(/[.]+$/, '');
    if (!step || words(step) > 14 || step.length > 120) return none;
    if (open.some(o => norm(o) === norm(step))) return none; // already there
    if (!isGrounded(step.charAt(0).toLowerCase() + step.slice(1), vocab)) return none;
    return { kind: 'new', existing_step: null, step: step.charAt(0).toUpperCase() + step.slice(1), suggestion };
  }
  return none;
}
