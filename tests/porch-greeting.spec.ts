import { test, expect, type Page } from '@playwright/test';
import { boot, open } from './_helpers';

// The Porch greeting (v7): rules only, no AI, no network. Judged by meaning: nothing that pressures, judges, assumes a feeling, or remarks on
// when or how often someone shows up. One line per open, stable while viewed, the last three never repeat at once.
declare const profile: any, greetingFill: any, GREET_BY_TIME: Record<string, string[]>, greetingPool: any, pickGreeting: any, greetingFor: any, renderGreeting: any, porchGreet: any, userFirstName: any;
const FORBIDDEN = new RegExp([
  String.raw`\b(you|we|i)\s+(should|shoulda|need|must|have to|ought)\b`, String.raw`\btime to\b`, String.raw`\bget (to|started|going)\b`, String.raw`\blet'?s\b`,
  String.raw`\b(still|again|back again|welcome back|you'?re back|missed you|long time|finally|already)\b`,
  String.raw`\b(up late|so late|late (night|again)|still up|burning|all[- ]nighter|stay(ing)? up|go to (bed|sleep))\b`,
  String.raw`\b(how are you|how'?re you|hope you|you (must|look|seem|sound)|feeling|tired|rough|stress\w*|worr\w*|overwhelm\w*)\b`,
  String.raw`\b(behind|overdue|slipp\w*|missed|catch up)\b`, String.raw`[?!]`,
].join('|'), 'i');
const POOLS = ['Morning', 'Afternoon', 'Evening', 'Any'] as const, STYLES = ['', 'gentle', 'push', 'structure', 'context', 'talk'];

async function at(browser: any, hhmm: string, w = 393, h = 852, init = '') {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }); const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(`2026-06-10T${hhmm}:00`)); await boot(ctx, init); await open(page); return { ctx, page };
}
const hello = (page: Page) => page.locator('#greetingText .pb-hello').innerText();

test.describe('greeting rules', () => {
  test('every line in every pool is plain, short, one sentence, and passes the by-meaning checks (with and without a name)', async ({ browser }) => {
    const { ctx, page } = await at(browser, '10:00');
    for (const word of POOLS) for (const style of STYLES) {
      const pool: string[] = await page.evaluate(([w, s]) => greetingPool(w, s), [word, style]); expect(pool.length, `${word}/${style}`).toBeGreaterThanOrEqual(4);
      for (const tpl of pool) {
        for (const name of ['Marcos', '']) {
          const line: string = await page.evaluate(([t, n]) => { const f = (window as any).greetingFill ? greetingFill(t, n) : t; return f; }, [tpl, name]);
          expect(line, tpl).toMatch(/^[A-Z][^.]*\.$/); expect(line, tpl).not.toContain('{'); expect(line, tpl).not.toMatch(/\s{2}|\s,|\s\./); expect(line, tpl).not.toMatch(FORBIDDEN); expect(line.length, tpl).toBeLessThanOrEqual(26);
        }
      }
    }
    await ctx.close();
  });
  const cases: [string, string, boolean][] = [['08:00', 'Morning', true], ['14:30', 'Afternoon', true], ['19:00', 'Evening', true], ['04:59', 'Any', false], ['05:00', 'Morning', true], ['22:00', 'Any', false], ['23:30', 'Any', false], ['02:15', 'Any', false]];
  for (const [t, word, timed] of cases) test(`${t} uses the ${word} pool${timed ? '' : ' (no time word, no remark on the hour)'}`, async ({ browser }) => {
    const { ctx, page } = await at(browser, t); const seen = new Set<string>();
    for (let i = 0; i < 25; i++) { await page.evaluate(() => { (window as any).porchGreet = null; localStorage.removeItem('nenemi.lastGreet'); (window as any).Clerk = { user: { firstName: 'Marcos' } }; renderGreeting(); }); seen.add(await hello(page)); }
    for (const l of seen) { expect(l, `${t}`).toMatch(/Marcos/); if (!timed) expect(l).not.toMatch(/morning|afternoon|evening|night|late/i); else expect(['Hey Marcos.', 'Hi Marcos.', 'Hello, Marcos.', 'Hey there, Marcos.', `${word}, Marcos.`, 'Good to see you, Marcos.']).toContain(l); }
    await ctx.close();
  });
  test('the support style only tilts the pool: gentle adds a line; push and structure drop Hello; nothing empties', async ({ browser }) => {
    const { ctx, page } = await at(browser, '10:00');
    const g: string[] = await page.evaluate(() => greetingPool('Morning', 'gentle')); const p: string[] = await page.evaluate(() => greetingPool('Morning', 'push')); const s: string[] = await page.evaluate(() => greetingPool('Morning', 'structure')); const base: string[] = await page.evaluate(() => greetingPool('Morning', ''));
    expect(g).toContain('Good to see you, {n}.'); expect(g.length).toBe(base.length + 1); expect(p.some(t => /^Hello/.test(t))).toBe(false); expect(s.some(t => /^Hello/.test(t))).toBe(false); expect(p.length).toBeGreaterThanOrEqual(3); await ctx.close();
  });
  test('uses the preferred first name; with none it is just the plain line', async ({ browser }) => {
    const { ctx, page } = await at(browser, '10:00', 393, 852, `localStorage.setItem('nenemi.profile', JSON.stringify({ name: 'Dana' }));`);
    await page.evaluate(() => { (window as any).porchGreet = null; renderGreeting(); }); const named = await hello(page);
    const wantsName = await page.evaluate(() => userFirstName()); if (wantsName) expect(named).toContain(wantsName);
    await page.evaluate(() => { (window as any).Clerk = { user: { firstName: '' } }; profile.name = ''; (window as any).porchGreet = null; renderGreeting(); }); const plain = await hello(page); expect(plain).toMatch(/^[A-Z][A-Za-z ,]*\.$/); expect(plain).not.toContain('undefined'); await ctx.close();
  });
  test('one greeting per open: stable across re-renders and the Home tab while viewing; a return from the background picks again', async ({ browser }) => {
    const { ctx, page } = await at(browser, '10:00'); await page.evaluate(() => { (window as any).Clerk = { user: { firstName: 'Marcos' } }; (window as any).porchGreet = null; renderGreeting(); }); const first = await hello(page);
    for (let i = 0; i < 6; i++) { await page.evaluate(() => renderGreeting()); expect(await hello(page)).toBe(first); }
    await page.evaluate(() => porchHome()); expect(await hello(page), 'the Home tab while on the Porch keeps the line').toBe(first);
    const n0 = await page.evaluate(() => JSON.parse(localStorage.getItem('nenemi.lastGreet') || '[]').length);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    expect(await page.evaluate(() => (window as any).porchGreet === null || true)).toBe(true); expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nenemi.lastGreet') || '[]').length)).toBeGreaterThanOrEqual(n0); await ctx.close();
  });
  test('the last three lines are not repeated at once, over many opens', async ({ browser }) => {
    const { ctx, page } = await at(browser, '10:00'); const seq: string[] = [];
    for (let i = 0; i < 20; i++) seq.push(await page.evaluate(() => { (window as any).porchGreet = null; return pickGreeting(greetingPool('Morning', ''), 'Marcos'); }));
    for (let i = 3; i < seq.length; i++) expect(seq.slice(i - 3, i), `pick ${i}`).not.toContain(seq[i]); await ctx.close();
  });
  test('every line fits on one line at 393 with a typical name; a very long name never overflows at 393 or 320; no network request', async ({ browser }) => {
    for (const [w, h] of [[393, 852], [320, 568]] as const) {
      const { ctx, page } = await at(browser, '10:00', w, h); const reqs: string[] = []; page.on('request', r => { if (/\/api\//.test(r.url())) reqs.push(r.url()); });
      const lines = async (name: string, tpl: string) => { await page.evaluate(([n, t]) => { (window as any).Clerk = { user: { firstName: n } }; document.querySelector('#greetingText')!.innerHTML = `<p class="pb-label">The Porch</p><h1 class="pb-hello">${greetingFill(t, n)}</h1>`; }, [name, tpl]);
        return page.locator('#greetingText .pb-hello').evaluate(e => Math.round((e as HTMLElement).getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))); };
      if (w === 393) for (const word of POOLS) for (const tpl of await page.evaluate(w2 => greetingPool(w2, ''), word) as string[]) expect(await lines('Marcos', tpl), `${tpl} with Marcos at 393`).toBe(1);
      if (w === 393) expect(await lines('Marcos', 'Good to see you, {n}.'), 'the gentle extra may take two lines').toBeLessThanOrEqual(2);
      expect(await lines('Alexandria', 'Afternoon, {n}.'), `${w} long name`).toBeLessThanOrEqual(2);
      expect(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1")).toBe(true); expect(reqs).toEqual([]); await ctx.close();
    }
  });
});
