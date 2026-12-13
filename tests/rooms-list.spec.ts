import { test, expect, type Page } from '@playwright/test';
import { boot, watch, open, ratio, css, box, INK, CANVAS, WHITE, LINEN, SEND } from './_helpers';

declare const rooms: any, loose: any, go: any, auth: any, renderRoomList: any, save: any;
// The Rooms list v7 (Nov 2026): a lead card for the most recently visited room, quiet rows for the rest. Scoped to #pane-rooms.
const NOW = '2026-06-10T15:20:00';
const mk = (id: string, name: string, extra: any = {}) => ({ id, name, one_liner: 'One liner for ' + name, brief: '', loops: [], log: [], notes: [], link: null, ...extra });
const seedRooms = (page: Page, o: { history?: boolean; many?: boolean; limit?: number } = {}) => page.evaluate(([o]) => {
  const now = Date.now(); rooms.length = 0;
  rooms.push({ id: 'rA', name: 'Mom’s 60th', one_liner: 'Dinner on the 14th', brief: '', color: 'sage', loops: [{ text: 'Book the restaurant', resolved: false, id: 'a1' }, { text: 'Pick up the cake', resolved: false, id: 'a2' }], log: [{ source: 'typed', ts: now - 3600e3, text: 'Called two places, one has a table on the 14th.' }, { source: 'typed', ts: now - 86400e3, text: 'Mom wants it small.' }], notes: [], link: null, ...(o.history ? { lastVisited: now - 3 * 3600e3 } : {}) });
  rooms.push({ id: 'rB', name: 'Taxes', one_liner: 'The 1099s', brief: '', loops: [{ text: 'Find the W-2', resolved: false, id: 'b1' }], log: [{ source: 'typed', ts: now - 5 * 86400e3, text: 'Started a folder.' }], notes: [], link: null, ...(o.history ? { lastVisited: now - 5 * 86400e3 } : {}) });
  rooms.push({ id: 'rC', name: 'Pitch deck', one_liner: 'Friday with the Harbor team', brief: '', loops: [], log: [], notes: [], link: null, icon: '🎯' });
  if (o.many) for (let i = 0; i < 4; i++) rooms.push({ id: 'x' + i, name: 'Extra room ' + (i + 1), one_liner: 'Another one', brief: '', loops: [{ text: 'Step ' + i, resolved: false, id: 'xs' + i }], log: [], notes: [], link: null });
  loose.length = 0; loose.push({ text: 'Look into passport renewal' });
  if (o.limit) auth.roomLimit = o.limit;
  go('rooms'); renderRoomList();
}, [o]);
const rphone = async (browser: any, w = 393, h = 852, opts: any = {}) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, ...opts }); const page = await ctx.newPage(); await page.clock.install({ time: new Date(NOW) }); await boot(ctx); await open(page); return { ctx, page }; };
const dump = (page: Page) => page.evaluate(() => JSON.stringify({ r: rooms, l: loose }));

test.describe('Rooms list v7', () => {
  test('with visit history: the lead card shows the most recent room, its last note and next open step, and one clear action', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true }); const errors = watch(page);
    const lead = page.locator('#roomLead .rl-lead'); await expect(lead).toHaveCount(1); await expect(lead.locator('.rl-lead-label')).toHaveText('Pick up where you left off');
    await expect(lead.locator('.rl-lead-name')).toHaveText('Mom’s 60th'); await expect(lead.locator('.rl-meta')).toHaveText('Visited earlier today');
    await expect(lead.locator('.rl-note')).toContainText('Called two places, one has a table on the 14th.'); await expect(lead.locator('.rl-next')).toContainText('Book the restaurant');
    await expect(lead.locator('button, a, [role=button]')).toHaveCount(1); await expect(lead.locator('.rl-open')).toHaveText('Open Mom’s 60th');
    await expect(page.locator('#roomList .rl-row')).toHaveCount(2); await expect(page.locator('#roomList')).not.toContainText('Mom’s 60th');
    await expect(page.locator('#pane-rooms .hub-sub')).toBeHidden(); expect(errors).toEqual([]); await ctx.close();
  });
  test('without visit history there is no lead card and nothing is invented', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: false });
    await expect(page.locator('#roomLead .rl-lead')).toHaveCount(0); await expect(page.locator('#roomLead')).toBeHidden(); await expect(page.locator('#roomList .rl-row')).toHaveCount(3);
    expect(await page.locator('#pane-rooms').innerText()).not.toMatch(/Visited|Last note|Next step/); await expect(page.locator('#pane-rooms .hub-sub')).toBeVisible(); await ctx.close();
  });
  test('the lead card leaves out a note it would have to make up, and a missing next step', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true });
    await page.evaluate(() => { rooms[0].log = [{ source: 'typed', ts: Date.now(), text: 'Finished "Book the restaurant".' }]; rooms[0].loops.forEach((l: any) => l.resolved = true); renderRoomList(); });
    await expect(page.locator('.rl-lead .rl-note')).toHaveCount(0); await expect(page.locator('.rl-lead .rl-next')).toHaveCount(0); await expect(page.locator('.rl-lead .rl-open')).toBeVisible(); await ctx.close();
  });
  test('the lead card\'s action opens the room and records the visit; rows open rooms by tap and by keyboard', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true });
    await page.locator('.rl-open').click(); await expect(page.locator('#pane-roomview')).toHaveClass(/\bactive\b/); await expect(page.locator('#rvName')).toHaveText('Mom’s 60th');
    await page.evaluate("go('rooms')"); await page.locator('#roomList .rl-row', { hasText: 'Taxes' }).focus(); await page.keyboard.press('Enter'); await expect(page.locator('#rvName')).toHaveText('Taxes');
    await page.evaluate("go('rooms')"); await page.locator('#roomList .rl-row', { hasText: 'Pitch deck' }).focus(); await page.keyboard.press('Space'); await expect(page.locator('#rvName')).toHaveText('Pitch deck'); await ctx.close();
  });
  test('rendering the list changes nothing that is saved', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true }); const before = await dump(page);
    for (let i = 0; i < 3; i++) await page.evaluate('renderRoomList()'); await page.evaluate("go('calendar'); go('rooms')"); expect(await dump(page)).toBe(before); await ctx.close();
  });
  test('each other room has its own mark: its colour, its glyph, or an initial; open counts and the next step are quiet', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true });
    const tax = page.locator('#roomList .rl-row', { hasText: 'Taxes' }); await expect(tax.locator('.rl-mark')).toHaveText('T'); await expect(tax.locator('.rl-open-n')).toHaveText('1 open'); await expect(tax.locator('.rc-oneliner')).toHaveText('Find the W-2');
    const pitch = page.locator('#roomList .rl-row', { hasText: 'Pitch deck' }); await expect(pitch.locator('.rl-mark')).toHaveText('🎯'); await expect(pitch.locator('.rl-open-n')).toHaveCount(0); await expect(pitch.locator('.rc-oneliner')).toHaveText('Friday with the Harbor team');
    await expect(tax.locator('.rc-quiet')).toHaveText("Last visited 5 days ago. It's all still here."); await ctx.close();
    const c2 = await rphone(browser); await seedRooms(c2.page, { history: true }); await c2.page.evaluate(() => { rooms[1].color = 'sky'; renderRoomList(); });
    expect(await c2.page.locator('#roomList .rl-row', { hasText: 'Taxes' }).locator('.rl-mark').evaluate(e => e.getAttribute('style'))).toContain('--rc'); await c2.ctx.close();
  });
  test('the loose shelf stays (after the lead card), and still works', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true });
    await expect(page.locator('#looseShelf')).toContainText('Look into passport renewal'); const a = await box(page, '#roomLead'), b = await box(page, '#looseShelf'), c = await box(page, '#roomList'); expect(a.y).toBeLessThan(b.y); expect(b.y).toBeLessThan(c.y);
    expect(Math.abs((await box(page, '#looseShelf .loose-label')).x - (await box(page, '.rl-lead')).x), 'the shelf lines up with the cards').toBeLessThan(2);
    await page.locator('#looseShelf .lb', { hasText: 'let it go' }).click(); await expect(page.locator('#looseShelf')).toBeEmpty(); await ctx.close();
  });
  test('free plan: the limit is one quiet line with the same words and the same paywall link; limits unchanged', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await page.evaluate(() => { auth.billing = true; }); await seedRooms(page, { history: true, many: true, limit: 2 });
    const note = page.locator('#roomList .new-room-card.limit'); await expect(note).toContainText("That's your 2 free rooms."); await expect(note).toContainText('The calendar is always free.'); await expect(page.locator('#roomList .rl-new')).toHaveCount(0);
    expect(await note.evaluate(e => { const s = getComputedStyle(e); return [s.boxShadow, s.backgroundColor, s.borderTopWidth]; })).toEqual(['none', 'rgba(0, 0, 0, 0)', '0px']);
    const link = note.locator('.mini-btn'); await expect(link).toHaveText('Open full access'); expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await page.evaluate(() => { auth.roomLimit = Infinity; renderRoomList(); }); await expect(page.locator('#roomList .rl-new')).toHaveCount(1); await expect(page.locator('#roomList .rl-new')).toContainText('New room'); await ctx.close();
  });
  test('typography and colour: Inter, forest text, a white card with the Porch depth, terracotta only on the one action and the accent rule', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true });
    expect(await css(page, '#pane-rooms .hub-title', 'font-family')).toContain('Inter'); expect(await css(page, '#pane-rooms .hub-title', 'color')).toBe(INK); expect(await css(page, '#pane-rooms .rl-lead-name', 'color')).toBe(INK);
    expect(await css(page, '#pane-rooms', 'background-color')).toBe(CANVAS); expect(await css(page, '.rl-lead', 'background-color')).toBe(LINEN); expect(await css(page, '.rl-lead', 'box-shadow')).toMatch(/rgba\(16, 42, 32/);
    expect(await css(page, '.rl-open', 'background-color')).toBe(SEND); expect(await css(page, '.rl-open', 'color')).toBe(WHITE); expect(await ratio(page, WHITE, SEND)).toBeGreaterThan(4.5);
    expect(await css(page, '#pane-rooms .kicker', 'font-family')).toContain('Inter'); expect(await ratio(page, await css(page, '.rl-meta', 'color'), WHITE)).toBeGreaterThan(4.5); expect(await ratio(page, await css(page, '.rc-oneliner', 'color'), WHITE)).toBeGreaterThan(4.5); await ctx.close();
  });
  test('tap targets are 44px or more, and the bar never covers the end of the list (393 and 320)', async ({ browser }) => {
    for (const [w, h] of [[393, 852], [320, 568]] as const) {
      const { ctx, page } = await rphone(browser, w, h); await seedRooms(page, { history: true, many: true, limit: 2 }); await page.evaluate(() => { auth.billing = true; renderRoomList(); });
      for (const el of await page.locator('#pane-rooms .rl-open:visible, #pane-rooms .rl-row:visible, #pane-rooms .loose-chip .lb:visible, #pane-rooms .mini-btn:visible').all()) expect((await el.boundingBox())!.height, `${w}`).toBeGreaterThanOrEqual(43.5);
      expect(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), `${w}: nothing sideways`).toBe(true);
      await page.evaluate(() => { const p = document.getElementById('pane-rooms')!; p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(200);
      const nav = await box(page, '#nxNav'); const last = await page.locator('#roomList').evaluate(el => { const k = [...el.children].filter(c => (c as HTMLElement).offsetHeight).pop()!; const b = k.getBoundingClientRect(); return b.bottom; });
      expect(last, `${w}: the last item clears the bar`).toBeLessThanOrEqual(nav.y + 1); await ctx.close();
    }
  });
  test('Reduce Motion: no transitions and no press scaling on the lead action or rows', async ({ browser }) => {
    const { ctx, page } = await rphone(browser, 393, 852, { reducedMotion: 'reduce' }); await seedRooms(page, { history: true });
    for (const sel of ['.rl-open', '#roomList .rl-row']) expect(await css(page, sel, 'transition-duration'), sel).toBe('0s'); await ctx.close();
    const m = await rphone(browser); await seedRooms(m.page, { history: true }); expect(await css(m.page, '.rl-open', 'transition-duration')).not.toBe('0s'); await m.ctx.close();
  });
  test('the five-tab bar stays: Rooms is the current tab; Human support, Stuck and the other tabs still work from here', async ({ browser }) => {
    const { ctx, page } = await rphone(browser); await seedRooms(page, { history: true }); await expect(page.locator('#nxn-rooms')).toHaveAttribute('aria-current', 'page');
    for (const [tab, pane] of [['calendar', 'calendar'], ['focus', 'lockdown'], ['stuck', 'stuck'], ['home', 'home'], ['rooms', 'rooms']] as const) { await page.locator('#nxn-' + tab).click(); await expect(page.locator('#pane-' + pane)).toHaveClass(/\bactive\b/); } await ctx.close();
  });
  test('desktop: the sidebar stays, no five-tab bar, one centred column, rows open rooms', async ({ browser }) => {
    const { ctx, page } = await rphone(browser, 1280, 800); await seedRooms(page, { history: true });
    await expect(page.locator('#nxNav')).toBeHidden(); await expect(page.locator('#tabbar')).toBeVisible(); await expect(page.locator('#tabbar .tab:visible .tab-lb')).toHaveText(['Home', 'Day', 'Rooms', 'Human support', "I'm stuck"]);
    const lead = await box(page, '.rl-lead'); expect(lead.width).toBeLessThanOrEqual(641); expect(lead.x).toBeGreaterThanOrEqual(240);
    await page.locator('#roomList .rl-row', { hasText: 'Taxes' }).click(); await expect(page.locator('#rvName')).toHaveText('Taxes'); await ctx.close();
  });
  test('at 320: a left-aligned single column that fits', async ({ browser }) => {
    const { ctx, page } = await rphone(browser, 320, 568); await seedRooms(page, { history: true, many: true });
    const lead = await box(page, '.rl-lead'); expect(lead.x).toBeGreaterThanOrEqual(11); expect(lead.x + lead.width).toBeLessThanOrEqual(320 - 11); expect((await box(page, '.rl-open')).height).toBeGreaterThanOrEqual(51); await ctx.close();
  });
});
