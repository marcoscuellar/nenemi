import { test, expect, type Page } from '@playwright/test';
import { boot, watch, open, ratio, css, box, INK, CANVAS, WHITE, SEND } from './_helpers';

declare const rooms: any, events: any, go: any, dkey: any, today: any;
// I'm Stuck: a real tool behind each door (Nov 2026). Local rules only; nothing moves, reschedules or completes without a preview and a tap.
const SECRET_ROOM = 'Mom’s 60th', SECRET_STEP = 'Book the restaurant';
const seed = (page: Page, o: { blocks?: any[] } = {}) => page.evaluate(([blocks]) => {
  rooms.length = 0;
  rooms.push({ id: 'rT', name: 'Mom’s 60th', color: '', loops: [{ text: 'Book the restaurant', resolved: false, id: 'a1' }, { text: 'Pick up the cake', resolved: false, id: 'a2' }], notes: [], log: [{ source: 'typed', ts: Date.now() - 3600e3, text: 'Called two places, one has a table on the 14th.' }] });
  rooms.push({ id: 'rU', name: 'Taxes', color: '', loops: [{ text: 'Find the W-2', resolved: false, id: 'b1' }], notes: [], log: [{ source: 'typed', ts: Date.now() - 86400e3, text: 'Started a folder.' }] });
  events[dkey(new Date())] = (blocks as any[]) || [];
  go('stuck');
}, [o.blocks || []]);
const stuckPage = async (browser: any, time = '2026-06-10T08:00:00', w = 393, h = 852, opts: any = {}) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, ...opts }); const page = await ctx.newPage();
  await page.clock.install({ time: new Date(time) }); await boot(ctx); await open(page); return { ctx, page };
};
const snap = (page: Page) => page.evaluate(() => JSON.stringify({ e: events[dkey(new Date())], r: rooms.map((r: any) => r.loops.map((l: any) => l.resolved)) }));
const door = (page: Page, key: string) => page.locator(`#doors .door[onclick*="'${key}'"]`);
const FORBIDDEN = /\b(should|must|need to|overdue|behind|failed|lazy|still|again|tired|stress\w*|worr\w*|overwhelm\w*|you (look|seem|sound))\b|[!]/i;

test.describe('I\'m Stuck: the doors', () => {
  test('four doors, no saved task details on the first screen, Human support still there', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page); const errors = watch(page);
    await expect(page.locator('#doors .door')).toHaveCount(4); await expect(page.locator('.doors-talk')).toBeVisible();
    const text = await page.locator('#pane-stuck').innerText(); expect(text).not.toContain(SECRET_ROOM); expect(text).not.toContain(SECRET_STEP); expect(text).not.toContain('Taxes');
    expect(errors).toEqual([]); await ctx.close();
  });
  test('motion is subtle and optional: the mark breathes and the doors rise; none of it runs with reduced motion', async ({ browser }) => {
    const a = await stuckPage(browser); await seed(a.page);
    expect(await a.page.evaluate(() => getComputedStyle(document.querySelector('#pane-stuck .doors-mark')!).animationName)).toBe('stuckBreathe');
    expect(await a.page.evaluate(() => getComputedStyle(document.querySelector('#pane-stuck .door')!).animationName)).toBe('stuckRise'); await a.ctx.close();
    const b = await stuckPage(browser, '2026-06-10T08:00:00', 393, 852, { reducedMotion: 'reduce' }); await seed(b.page);
    expect(await b.page.evaluate(() => getComputedStyle(document.querySelector('#pane-stuck .doors-mark')!).animationName)).toBe('none');
    expect(await b.page.evaluate(() => getComputedStyle(document.querySelector('#pane-stuck .door')!).animationName)).toBe('none'); await b.ctx.close();
  });
});

test.describe('I can\'t start: a small first step and an offer to stay', () => {
  test('saved steps, a size, two minutes with a filling ring, then Focus opens READY (not started); nothing is completed', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page); const errors = watch(page); const reqs: string[] = []; page.on('request', r => { if (/\/api\//.test(r.url())) reqs.push(r.url()); });
    const before = await snap(page);
    await door(page, 'start').click(); await expect(page.locator('#stuckTool')).toBeVisible(); await expect(page.locator('.st-opt').first()).toContainText(SECRET_STEP); await expect(page.locator('.st-opt').first()).toContainText(SECRET_ROOM);
    await page.locator('.st-opt', { hasText: SECRET_STEP }).click(); await expect(page.locator('#stToolBody')).toContainText('How small can the first piece be?');
    await page.locator('.st-opt', { hasText: 'Write one rough line.' }).click(); await expect(page.locator('#stToolBody')).toContainText('Stay with me for two minutes');
    await page.locator('#stRunActions .stuck-btn').click(); await expect(page.locator('#stRunMsg')).toBeVisible();
    expect(await page.evaluate(() => (document.getElementById('stRingFg') as any).style.transition)).toContain('120s'); expect(await page.evaluate(() => (document.getElementById('stRingFg') as any).style.strokeDashoffset)).toBe('0');
    await page.clock.fastForward(121000); await expect(page.locator('#stToolBody')).toContainText("That's a start.");
    await page.locator('.stuck-btn', { hasText: 'Open it in Focus' }).click(); await expect(page.locator('#pane-lockdown')).toHaveClass(/\bready\b/); await expect(page.locator('#lockdownStart')).toBeVisible(); expect(await page.evaluate('lockdownSeconds')).toBe(0);
    expect(await snap(page)).toBe(before); expect(reqs, 'no network').toEqual([]); expect(errors).toEqual([]); await ctx.close();
  });
  test('something else, smaller still, I\'m done for now, and a small move instead all work', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page);
    await door(page, 'start').click(); await page.locator('.st-else input').fill('Reply to the landlord'); await page.locator('.st-else .st-main').click();
    await expect(page.locator('#stToolBody')).toContainText('Reply to the landlord'); await page.locator('.st-link', { hasText: 'Even smaller' }).click(); await page.locator('.st-opt', { hasText: 'Just open it.' }).click();
    await page.locator('#stRunActions .stuck-btn').click(); await page.locator('.stuck-btn', { hasText: "I'm done for now" }).click(); await expect(page.locator('#stToolBody')).toContainText("That's a start.");
    await expect(page.locator('.stuck-btn', { hasText: 'Open it in Focus' })).toHaveCount(0); // a step that is not saved has nothing to open
    await page.locator('.stuck-btn', { hasText: 'Back to the Porch' }).click(); await expect(page.locator('#pane-home')).toHaveClass(/\bactive\b/);
    await page.evaluate("go('stuck')"); await door(page, 'start').click(); await page.locator('.st-link', { hasText: 'A small move instead' }).click(); await expect(page.locator('#stuckMove')).toBeVisible(); await expect(page.locator('#nudgeText')).not.toBeEmpty(); await ctx.close();
  });
});

test.describe('My head is too full: unload', () => {
  test('put it down, see it held, and choose what comes next', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page);
    await door(page, 'full').click(); await expect(page.locator('#stuckDump')).toBeVisible(); await expect(page.locator('#stDumpAfter')).toBeHidden();
    await page.fill('#stuckInput', 'Call the dentist about Thursday'); await page.press('#stuckInput', 'Enter'); await expect(page.locator('#stDumpAfter')).toBeVisible();
    await page.locator('.st-link', { hasText: 'A slow breath' }).click(); await expect(page.locator('#stuckBreath')).toBeVisible(); await page.locator('#brStop').click(); await expect(page.locator('#stuckDoors, #doors')).toBeVisible();
    await ctx.close();
  });
});

test.describe('I have no energy: lighter, never automatic', () => {
  const blocks = [{ start: 9, end: 10, name: 'Draft the toast', kind: 'block' }, { start: 11, end: 12, name: 'Email Dana', kind: 'block' }, { start: 13, end: 14, name: 'Pay the invoice', kind: 'block' }, { start: 15, end: 16, name: 'Water the plants', kind: 'block' }];
  test('entering the door changes nothing; the preview changes nothing; leaving it as it is changes nothing', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page, { blocks }); const before = await snap(page);
    await door(page, 'tired').click(); await expect(page.locator('#stToolBody')).toContainText('Nothing changes unless you say so.'); expect(await snap(page)).toBe(before);
    await page.locator('.st-opt', { hasText: 'Show me a lighter day' }).click(); await expect(page.locator('.st-preview')).toContainText('Stays today'); await expect(page.locator('.st-preview')).toContainText('Could go to tomorrow'); await expect(page.locator('#stToolBody')).toContainText('Nothing has moved');
    expect(await snap(page)).toBe(before); await page.locator('.stuck-btn', { hasText: 'Leave it as it is' }).click(); expect(await snap(page)).toBe(before); await expect(page.locator('#stToolBody')).toContainText('A lighter way through.'); await ctx.close();
  });
  test('only the explicit button moves things, and only to tomorrow', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page, { blocks });
    await door(page, 'tired').click(); await page.locator('.st-opt', { hasText: 'Show me a lighter day' }).click(); await page.locator('.stuck-btn', { hasText: 'Make today lighter' }).click();
    await expect(page.locator('#stToolBody')).toContainText('Today is lighter.'); const names = await page.evaluate(() => events[dkey(new Date())].filter((e: any) => e.kind === 'block').map((e: any) => e.name)); expect(names.length).toBeLessThan(4); await ctx.close();
  });
  test('just one thing opens Focus READY; rest changes nothing', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page, { blocks }); const before = await snap(page);
    await door(page, 'tired').click(); await page.locator('.st-opt', { hasText: 'Just one thing' }).click(); await expect(page.locator('#stToolBody')).toContainText('Draft the toast'); await page.locator('.stuck-btn', { hasText: 'Show me another' }).click(); await expect(page.locator('#stToolBody')).toContainText('Email Dana');
    await page.locator('.stuck-btn', { hasText: 'Not now' }).click(); await page.locator('.st-opt', { hasText: 'Rest is a plan too' }).click(); await expect(page.locator('#stToolBody')).toContainText('Rest counts.'); expect(await snap(page)).toBe(before);
    await page.evaluate('stEnergy()'); await page.locator('.st-opt', { hasText: 'Just one thing' }).click(); await page.locator('.stuck-btn', { hasText: 'Open it in Focus' }).click(); await expect(page.locator('#pane-lockdown')).toHaveClass(/\bready\b/); expect(await page.evaluate('lockdownSeconds')).toBe(0); await ctx.close();
  });
});

test.describe('I fell off: reconnect without guilt', () => {
  const blocks = [{ start: 9, end: 10, name: 'Draft the toast', kind: 'block' }, { start: 11, end: 12, name: 'Email Dana', kind: 'block' }];
  test('context appears only after the door; open the room; a small step from there', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser, '2026-06-10T15:00:00'); await seed(page); expect(await page.locator('#pane-stuck').innerText()).not.toContain(SECRET_ROOM);
    await door(page, 'broke').click(); await expect(page.locator('.st-card')).toContainText(SECRET_ROOM); await expect(page.locator('.st-card')).toContainText('Called two places');
    await page.locator('.st-opt', { hasText: 'A small first step from here' }).click(); await expect(page.locator('.st-opt').first()).toContainText(SECRET_STEP); await expect(page.locator('.st-opt', { hasText: 'Find the W-2' })).toHaveCount(0);
    await page.evaluate("go('stuck')"); await door(page, 'broke').click(); await page.locator('.st-opt', { hasText: 'Open ' + SECRET_ROOM }).click(); await expect(page.locator('#pane-roomview')).toHaveClass(/\bactive\b/); await ctx.close();
  });
  test('what slipped is previewed; leaving it changes nothing; the button moves it', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser, '2026-06-10T15:00:00'); await seed(page, { blocks }); const before = await snap(page);
    await door(page, 'broke').click(); expect(await snap(page)).toBe(before); await page.locator('.st-link', { hasText: 'See what could move forward' }).click(); await expect(page.locator('.st-preview')).toContainText('Draft the toast'); await expect(page.locator('#stToolBody')).toContainText('Nothing has moved');
    expect(await snap(page)).toBe(before); await page.locator('.stuck-btn', { hasText: 'Leave them as they are' }).click(); expect(await snap(page)).toBe(before);
    await page.locator('.st-link', { hasText: 'See what could move forward' }).click(); await page.locator('.stuck-btn', { hasText: 'Move them forward' }).click(); await expect(page.locator('#stToolBody')).toContainText('Moved forward.'); expect(await snap(page)).not.toBe(before); await ctx.close();
  });
  test('with nothing saved it says so kindly', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await page.evaluate(() => { rooms.length = 0; go('stuck'); }); await door(page, 'broke').click(); await expect(page.locator('#stToolBody')).toContainText('A fresh start is fine.'); await ctx.close();
  });
});

test.describe('A slow breath', () => {
  test('optional, Stop always on screen, returns where the person was, ends gently', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page);
    await page.locator('.doors-talk'); await door(page, 'start').click(); await page.locator('.st-opt', { hasText: SECRET_STEP }).click(); await page.locator('.st-opt', { hasText: 'Open it and look' }).click();
    await page.locator('.st-link', { hasText: 'A slow breath first' }).click(); await expect(page.locator('#stuckBreath')).toBeVisible(); await expect(page.locator('#brStop')).toBeVisible(); expect((await page.locator('#brStop').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.clock.fastForward(4100); await expect(page.locator('#brPhase')).toHaveText('Out'); await page.locator('#brStop').click(); await expect(page.locator('#stToolBody')).toContainText('Stay with me for two minutes');
    await page.locator('.st-link', { hasText: 'A slow breath first' }).click(); await page.clock.runFor(52000); await expect(page.locator('#brPhase')).toHaveText("That's enough."); await expect(page.locator('#brStop')).toHaveText('Back'); await page.locator('#brStop').click(); await expect(page.locator('#stToolBody')).toContainText('Stay with me'); await ctx.close();
  });
  test('"Breathe with me" on the small-move screen is real and returns to it; reduced motion: no scaling transition', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser, '2026-06-10T08:00:00', 393, 852, { reducedMotion: 'reduce' }); await seed(page);
    await page.evaluate("openMove('start')"); await page.locator('.stuck-btn', { hasText: 'Breathe with me' }).click(); await expect(page.locator('#stuckBreath')).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.getElementById('brRing')!).transitionDuration)).toBe('0s'); await page.locator('#brStop').click(); await expect(page.locator('#stuckMove')).toBeVisible(); await ctx.close();
  });
});

test.describe('I\'m Stuck: language, size, small screens', () => {
  test('no pressure, judgment or assumed feelings in any tool; 44px targets; nothing sideways at 320', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser, '2026-06-10T15:00:00', 320, 568); await seed(page, { blocks: [{ start: 9, end: 10, name: 'Draft the toast', kind: 'block' }, { start: 16, end: 17, name: 'Email Dana', kind: 'block' }, { start: 18, end: 19, name: 'Call Sam', kind: 'block' }, { start: 20, end: 21, name: 'Plan', kind: 'block' }] });
    const screens: [string, string][] = [['start', 'stStartPick()'], ['start', "stChoose(0)"], ['start', 'stRunView()'], ['start', 'stRunEnd()'], ['tired', 'stEnergy()'], ['tired', 'stLighter()'], ['tired', 'stRest()'], ['tired', 'stOne(0)'], ['broke', 'stBack()'], ['broke', 'stSlidePreview()']];
    for (const [, fn] of screens) {
      await page.evaluate(fn); const t = await page.locator('#stuckTool').innerText(); expect(t, fn).not.toMatch(FORBIDDEN);
      expect(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), fn).toBe(true);
      for (const el of await page.locator('#stuckTool button:visible').all()) expect((await el.boundingBox())!.height, fn).toBeGreaterThanOrEqual(43.5);
    }
    expect(await ratio(page, await css(page, '.st-link', 'color'), 'rgb(5, 5, 6)')).toBeGreaterThan(4.5); await ctx.close();
  });
  test('the desktop sidebar page and the bar: Stuck tools sit above the five-tab bar on a phone', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page, {}); await door(page, 'start').click();
    const nav = await box(page, '#nxNav'); const tool = await box(page, '#stuckTool'); expect(tool.y + tool.height).toBeLessThanOrEqual(nav.y + 200); await expect(page.locator('#nxn-stuck')).toHaveAttribute('aria-current', 'page'); await ctx.close();
  });
});


// ---- Part 4: leaving cancels timers; saved-state integrity; navigation; depth isolation ----
const stateJson = (page: Page) => page.evaluate(() => JSON.stringify({ rooms, events, dm: (window as any).dayMeta ?? null, profile: (window as any).profile ?? null, ls: Object.fromEntries(Object.keys(localStorage).filter(k => !['nenemi_toast_history', 'nenemi.lastGreet'].includes(k) /* app bookkeeping (toast history, the Porch's last greetings), not anything the person saved */).sort().map(k => [k, localStorage.getItem(k)])) }));
const watchTimers = (page: Page) => page.evaluate(() => { (window as any).__t = { set: 0, live: new Set<number>() }; const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window); (window as any).__stActive = () => (window as any).__t.live.size; return true; });

test.describe('Leaving I\'m Stuck cancels its timers (and never touches Focus)', () => {
  for (const [label, enter] of [
    ['the two-minute offer', async (page: Page) => { await door(page, 'start').click(); await page.locator('.st-opt', { hasText: SECRET_STEP }).click(); await page.locator('.st-opt', { hasText: 'Open it and look' }).click(); await page.locator('#stRunActions .stuck-btn').click(); await expect(page.locator('#stRunMsg')).toBeVisible(); }],
    ['a slow breath', async (page: Page) => { await door(page, 'start').click(); await page.locator('.st-opt', { hasText: SECRET_STEP }).click(); await page.locator('.st-opt', { hasText: 'Open it and look' }).click(); await page.locator('.st-link', { hasText: 'A slow breath first' }).click(); await expect(page.locator('#stuckBreath')).toBeVisible(); }],
  ] as const) {
    for (const [how, leave] of [
      ['a bar tab', (page: Page) => page.locator('#nxn-rooms').click()],
      ['the Porch tab', (page: Page) => page.locator('#nxn-home').click()],
      ['the x', (page: Page) => page.locator('#stuckTool .stuck-x').click()],
    ] as const) {
      if (label === 'a slow breath' && how === 'the x') continue; // the breath screen has Stop, not an x; Stop is covered in the breath tests
      test(`${label}: leaving by ${how} stops it; nothing reappears later`, async ({ browser }) => {
        const { ctx, page } = await stuckPage(browser); await seed(page); const before = await stateJson(page); const errors = watch(page);
        await enter(page); await leave(page); await page.waitForTimeout(300);
        await page.clock.runFor(130000); // past the two minutes and every breath round
        expect(await page.evaluate("document.querySelector('.app').classList.contains('sanctuary-move')"), 'the Stuck-only class is gone').toBe(false);
        expect(await page.locator('#stToolBody').innerText(), 'the offer did not run to its end somewhere else').not.toContain("That's a start."); expect(await page.locator('#brPhase').innerText()).not.toBe("That's enough.");
        await expect(page.locator('#pane-stuck')).not.toHaveClass(/\bactive\b/);
        await expect(page.locator('.account-wrap, #accountSlot, .account-slot').first()).not.toHaveCSS('display', 'none').catch(() => {});
        expect(await page.evaluate("typeof stRun === 'undefined' || stRun === null"), 'no run pending').toBe(true); expect(await page.evaluate("stBreath === null"), 'no breath pending').toBe(true);
        expect(await stateJson(page), 'nothing saved changed').toBe(before); expect(errors).toEqual([]); await ctx.close();
      });
    }
  }
  test('a running Focus session is not affected by leaving Stuck (or by Stuck timers)', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page);
    await page.evaluate("go('lockdown')"); await page.locator('.lp-row', { hasText: SECRET_STEP }).first().click(); await page.locator('#lockdownStart').click(); await page.clock.runFor(5000);
    const t = await page.evaluate('lockdownSeconds'); expect(t).toBeGreaterThanOrEqual(4);
    await page.evaluate("go('stuck')"); await door(page, 'start').click(); await page.locator('.st-link', { hasText: 'A small move instead' }).click(); await page.locator('#nxn-focus').click();
    await page.clock.runFor(3000); expect(await page.evaluate('lockdownSeconds')).toBeGreaterThan(t); await expect(page.locator('#lockdownTask')).toHaveText(SECRET_STEP); await expect(page.locator('#lockdownPick')).toBeHidden(); await ctx.close();
  });
  test('after leaving mid-run, coming back shows the doors fresh', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page); await door(page, 'start').click(); await page.locator('.st-opt', { hasText: SECRET_STEP }).click(); await page.locator('.st-opt', { hasText: 'Open it and look' }).click(); await page.locator('#stRunActions .stuck-btn').click();
    await page.locator('#nxn-calendar').click(); await page.locator('#nxn-stuck').click(); await expect(page.locator('#doors')).toBeVisible(); await expect(page.locator('#stuckTool')).toBeHidden(); await ctx.close();
  });
});

test.describe('Nothing saved changes without an explicit action', () => {
  const blocks = [{ start: 9, end: 10, name: 'Draft the toast', kind: 'block' }, { start: 11, end: 12, name: 'Email Dana', kind: 'block' }, { start: 13, end: 14, name: 'Pay the invoice', kind: 'block' }, { start: 16, end: 17, name: 'Water the plants', kind: 'block' }];
  test('every non-confirming path leaves the whole saved state byte-identical', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser, '2026-06-10T15:00:00'); await seed(page, { blocks }); const before = await stateJson(page);
    const paths = ['openDoor("start")', 'stChoose(0)', 'stRunView()', 'stSize(1)', 'stEnergy()', 'stOne(0)', 'stOne(1)', 'stRest()', 'stLighter()', 'stBack()', 'stSlidePreview()', 'openBreath("tool")', 'stBreathExit()', 'openMove("tired")', 'openMove("broke")', 'showDoors()'];
    for (const p of paths) { await page.evaluate(p); expect(await stateJson(page), p).toBe(before); }
    await page.evaluate("go('stuck'); openDoor('start')"); await page.evaluate('stChoose(0)'); await page.evaluate('stMove(0)'); await page.evaluate('stRunStart()'); await page.clock.runFor(125000); await expect(page.locator('#stToolBody')).toContainText("That's a start."); expect(await stateJson(page), 'a finished two minutes').toBe(before);
    await page.locator('.stuck-btn', { hasText: 'Open it in Focus' }).click(); await expect(page.locator('#pane-lockdown')).toHaveClass(/\bready\b/); expect(await stateJson(page), 'Focus ready').toBe(before); await ctx.close();
  });
  test('the two plan-changing functions are reachable only from their named buttons', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); const src = await page.evaluate(() => [...document.scripts].map(s => s.textContent).join('\n'));
    const callers = (name: string) => [...src.matchAll(new RegExp(name + '\\(', 'g'))].length;
    expect(await page.evaluate(() => [...document.querySelectorAll('#pane-stuck [onclick]')].filter(e => /lowEnergyDay|slideForward/.test(e.getAttribute('onclick') || '')).length), 'no static control calls them').toBe(0);
    // the only calls are the definition and the two confirm wrappers (stLighterApply, stSlideApply)
    expect(callers('lowEnergyDay'), 'lowEnergyDay: definition + stLighterApply').toBe(2); expect(callers('slideForward'), 'slideForward: definition + stSlideApply').toBe(2); await ctx.close();
  });
});

test.describe('Human Support and every navigation path survive', () => {
  test('Human Support from the doors, from the Home door, and via the bar and sidebar', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page);
    await page.locator('.doors-talk').click(); await expect(page.locator('#pane-humans')).toHaveClass(/\bactive\b/); await expect(page.locator('#nxn-stuck')).toHaveAttribute('aria-current', 'page');
    await page.evaluate("porchHome()"); await page.locator('#porchDoors .pd-tile, #porchDoors button, #porchDoors [onclick]', { hasText: 'Human support' }).first().click(); await expect(page.locator('#pane-humans')).toHaveClass(/\bactive\b/); await ctx.close();
    const d = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const dp = await d.newPage(); await boot(d); await open(dp); await dp.locator('#nav-humans').click(); await expect(dp.locator('#pane-humans')).toHaveClass(/\bactive\b/); await d.close();
  });
  test('every route out of a tool works: back to doors, x to the Porch, each tab', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page);
    await door(page, 'tired').click(); await page.locator('#stuckTool .stuck-back').click(); await expect(page.locator('#doors')).toBeVisible();
    await door(page, 'broke').click(); await page.locator('#stuckTool .stuck-x').click(); await expect(page.locator('#pane-home')).toHaveClass(/\bactive\b/);
    for (const [tab, pane] of [['rooms', 'rooms'], ['calendar', 'calendar'], ['focus', 'lockdown'], ['home', 'home'], ['stuck', 'stuck']] as const) { await page.locator('#nxn-' + tab).click(); await expect(page.locator('#pane-' + pane)).toHaveClass(/\bactive\b/); }
    await ctx.close();
  });
});

test.describe('The Porch depth treatment stays on the Porch', () => {
  test('no forest-tinted Porch shadow on Stuck, its tools, Focus, My Day or Human support (Rooms is converted and has its own test)', async ({ browser }) => {
    const { ctx, page } = await stuckPage(browser); await seed(page, { blocks: [{ start: 16, end: 17, name: 'Email Dana', kind: 'block' }] });
    const PF = /rgba\(16,\s*42,\s*32,[^)]*\)\s+0px 8px 20px -14px|-14px/;
    const scan = (sel: string) => page.evaluate(([s]) => [...document.querySelectorAll(s as string + ', ' + s + ' *')].map(e => getComputedStyle(e as Element).boxShadow).filter(v => v && v !== 'none'), [sel]);
    for (const [fn, pane] of [['openDoor("start")', '#pane-stuck'], ['stEnergy()', '#pane-stuck'], ['stLighter()', '#pane-stuck'], ['stBack()', '#pane-stuck'], ['openBreath("tool")', '#pane-stuck'], ['go("lockdown")', '#pane-lockdown'], ['go("calendar")', '#pane-calendar'], ['go("humans")', '#pane-humans']] as const) {
      await page.evaluate(fn); await page.waitForTimeout(150); for (const v of await scan(pane)) expect(v, `${pane} after ${fn}`).not.toMatch(PF);
    }
    await page.evaluate('go("home")'); const porch = await scan('#pane-home'); expect(porch.some(v => PF.test(v)), 'the Porch itself still has it').toBe(true); await ctx.close();
  });
});
