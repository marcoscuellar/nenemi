import { test, expect } from '@playwright/test';

// The checks every model answer goes through before it reaches the page (lib/nextstep.js, lib/emaildraft.js).
let N: any, E: any, G: any;
test.beforeAll(async () => { N = await import('../lib/nextstep.js'); E = await import('../lib/emaildraft.js'); G = await import('../lib/grounding.js'); });
const vocab = (...p: any[]) => G.sourceVocabulary(p);
const open = ['Reply to Dana about the invoice', 'Find the form'];

test.describe('next step', () => {
  const v = () => vocab('Sent the invoice to Dana', open, 'Taxes');
  test('an existing step must match one that is really open', () => {
    expect(N.cleanNextStep({ kind: 'existing', existing_step: 'find the form' }, open, v()).existing_step).toBe('Find the form');
    expect(N.cleanNextStep({ kind: 'existing', existing_step: 'Call Maria' }, open, v()).kind).toBe('none');
  });
  test('a new step is grounded, short, and not a copy of an open one', () => {
    expect(N.cleanNextStep({ kind: 'new', step: 'Email the receipt to Dana' }, open, v())).toMatchObject({ kind: 'new', step: 'Email the receipt to Dana' });
    expect(N.cleanNextStep({ kind: 'new', step: 'Email Maria the receipt' }, open, v()).kind).toBe('none');
    expect(N.cleanNextStep({ kind: 'new', step: 'Find the form' }, open, v()).kind).toBe('none');
    expect(N.cleanNextStep({ kind: 'new', step: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen' }, open, v()).kind).toBe('none');
  });
  test('the suggestion line is dropped when it orders the person around, the step survives', () => {
    const r = N.cleanNextStep({ kind: 'new', step: 'Email the receipt to Dana', suggestion: 'Send it now!' }, open, v());
    expect(r.step).toBe('Email the receipt to Dana'); expect(r.suggestion).toBeNull();
    expect(N.cleanNextStep({ kind: 'new', step: 'Email the receipt to Dana', suggestion: 'The receipt could come next.' }, open, v()).suggestion).toBe('The receipt could come next.');
  });
  test('junk in, none out', () => { for (const j of [null, 'x', {}, { kind: 'new' }]) expect(N.cleanNextStep(j, open, v()).kind).toBe('none'); });
});

test.describe('email draft', () => {
  const v = () => vocab('Email Dana about the invoice', 'Taxes');
  test('a plain grounded draft passes', () => {
    const d = E.cleanDraft({ subject: 'The invoice', body: 'Hi,\nHere is the invoice, Dana.\nThanks for waiting.' }, v());
    expect(d).toEqual({ subject: 'The invoice', body: 'Hi,\nHere is the invoice, Dana.\nThanks for waiting.' });
  });
  test('an invented name, a placeholder, or an empty part sinks it', () => {
    expect(E.cleanDraft({ subject: 'The invoice', body: 'Hi Maria,\nHere is the invoice.' }, v())).toBeNull();
    expect(E.cleanDraft({ subject: 'The invoice', body: 'Hi [name],\nHere is the invoice.' }, v())).toBeNull();
    expect(E.cleanDraft({ subject: '', body: 'Hi,' }, v())).toBeNull();
    expect(E.cleanDraft({ subject: 'x'.repeat(91), body: 'Hi,' }, v())).toBeNull();
  });
  test('exclamation marks are removed', () => {
    expect(E.cleanDraft({ subject: 'The invoice', body: 'Hi,\nHere is the invoice!' }, v()).body).not.toContain('!');
  });
});
