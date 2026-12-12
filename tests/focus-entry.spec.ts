import { test, expect, type Page } from '@playwright/test';
import { boot, watch, open, ratio, css, box } from './_helpers';

declare const rooms: any, events: any, go: any, dkey: any;
// Focus with nothing chosen (Nov 2026): the tab opens a calm list to pick from. It never starts a session by itself.
const seed = (page: Page, n = 1, today = 0) => page.evaluate(([n, today]) => {
  const r: any = { id: 'rT', name: 'Taxes', color: '', loops: [], log: [], notes: [] };
  for (let i = 0; i < (n as number); i++) r.loops.push({ text: 'Room step ' + (i + 1), resolved: false, id: 'tid' + i });
  rooms.push(r); const k = dkey(new Date()); events[k] = [];
  for (let i = 0; i < (today as number); i++) events[k].push({ name: 'Today block ' + (i + 1), room: 'rT', anytime: true, done: false });
  go('home');
}, [n, today]);
const phone = async (browser: any) => { const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true }); const page = await ctx.newPage(); await boot(ctx); await open(page); return { ctx, page }; };

test.describe('Focus entry state', () => {
  test('nothing chosen: a calm list, no timer running, nothing starts by itself', async ({ browser }) => {
    const { ctx, page } = await phone(browser); await page.evaluate(() => { rooms.length = 0; });
    await seed(page, 2, 1); const errors = watch(page);
    await page.locator('#nxn-focus').click(); await expect(page.locator('#pane-lockdown')).toHaveClass(/\bpicking\b/);
    await expect(page.locator('#lockdownPick')).toBeVisible(); await expect(page.locator('#lockdownPick h2')).toHaveText('Pick one thing.');
    await expect(page.locator('.lp-row')).toHaveCount(3); await expect(page.locator('.lp-row').first()).toContainText('Today block 1'); await expect(page.locator('.lp-row').first()).toContainText('Taxes');
    await expect(page.locator('.lockdown-inner')).toBeHidden(); await expect(page.locator('#lockdownDone')).toBeHidden();
    await page.waitForTimeout(1500); expect(await page.evaluate('lockdownSeconds')).toBe(0); expect(await page.evaluate('focusSession')).toBe(false);
    for (const r of await page.locator('.lp-row').all()) { expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44); }
    await expect(page.locator('#nxn-focus')).toHaveAttribute('aria-current', 'page'); expect(errors).toEqual([]); await ctx.close();
  });
  test('choosing a room step starts Focus on it and finishing it closes the step', async ({ browser }) => {
    const { ctx, page } = await phone(browser); await page.evaluate(() => { rooms.length = 0; });
    await seed(page, 1, 0); await page.locator('#nxn-focus').click(); await page.locator('.lp-row', { hasText: 'Room step 1' }).click();
    await expect(page.locator('#lockdownTask')).toHaveText('Room step 1'); await expect(page.locator('#lockdownPick')).toBeHidden(); await expect(page.locator('.lockdown-inner')).toBeVisible();
    // a ready state: an explicit Start, and no timer runs until it is pressed
    await expect(page.locator('#lockdownStart')).toBeVisible(); await expect(page.locator('#lockdownDone')).toBeHidden(); await page.waitForTimeout(1500); expect(await page.evaluate('lockdownSeconds')).toBe(0);
    await page.locator('#lockdownStart').click(); await expect(page.locator('#lockdownStart')).toBeHidden(); await page.waitForTimeout(1300); expect(await page.evaluate('lockdownSeconds')).toBeGreaterThan(0);
    await expect(page.locator('#lockdownDone')).toBeVisible(); await page.locator('#lockdownDone').click(); await page.waitForTimeout(1100);
    expect(await page.evaluate("rooms.find(r => r.id === 'rT').loops[0].resolved")).toBe(true);
    await page.locator('#nxn-focus').click(); await expect(page.locator('#lockdownPick h2')).toHaveText('Nothing open right now.'); await ctx.close();
  });
  test('choosing today\'s block starts it; tapping the tab mid-session keeps the session', async ({ browser }) => {
    const { ctx, page } = await phone(browser); await page.evaluate(() => { rooms.length = 0; });
    await seed(page, 0, 1); await page.locator('#nxn-focus').click(); await page.locator('.lp-row').first().click();
    await expect(page.locator('#lockdownTask')).toHaveText('Today block 1'); await expect(page.locator('#lockdownStart')).toBeVisible();
    await page.locator('#nxn-rooms').click(); await page.locator('#nxn-focus').click(); await expect(page.locator('#lockdownTask')).toHaveText('Today block 1'); await expect(page.locator('#lockdownPick')).toBeHidden();
    await page.locator('.lockdown-exit').click(); await page.locator('#nxn-focus').click(); await expect(page.locator('#lockdownPick')).toBeVisible(); await ctx.close();
  });
  test('more than five: shows five and a way to Rooms; empty state returns to the Porch', async ({ browser }) => {
    const { ctx, page } = await phone(browser); await page.evaluate(() => { rooms.length = 0; });
    await seed(page, 8, 0); await page.locator('#nxn-focus').click(); await expect(page.locator('.lp-row')).toHaveCount(5); await expect(page.locator('#lpMore')).toHaveText('3 more in Rooms');
    await page.locator('#lpMore').click(); await expect(page.locator('#pane-rooms')).toHaveClass(/\bactive\b/);
    await page.evaluate(() => { rooms.length = 0; go('lockdown'); }); await expect(page.locator('#lockdownPick h2')).toHaveText('Nothing open right now.');
    await page.locator('#lpEmpty').click(); await expect(page.locator('#pane-home')).toHaveClass(/\bactive\b/); await ctx.close();
  });
  test('dark ground, readable text, no horizontal scroll at 320', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true }); const page = await ctx.newPage(); await boot(ctx); await open(page);
    await page.evaluate(() => { rooms.length = 0; }); await seed(page, 5, 0); await page.locator('#nxn-focus').click();
    expect(await ratio(page, await css(page, '.lp-row', 'color'), await css(page, '.lp-row', 'background-color'))).toBeGreaterThan(7);
    expect(await ratio(page, await css(page, '.lp-sub', 'color'), 'rgb(10, 10, 10)')).toBeGreaterThan(4.5);
    expect(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1")).toBe(true);
    const nav = await box(page, '#nxNav'); const pick = await box(page, '#lockdownPick'); expect(pick.y + pick.height).toBeLessThanOrEqual(nav.y + 1); await ctx.close();
  });
});
