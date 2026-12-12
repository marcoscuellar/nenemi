import { test, expect, type Page } from '@playwright/test';
import { boot, watch, open, ratio, css, box, INK, WHITE } from './_helpers';

// The phone's five-tab bar (Nov 2026): Porch, Rooms, My Day, Focus, I'm Stuck. Phone only; the desktop keeps its sidebar.
const TABS = [['Porch', 'home', 'home'], ['Rooms', 'rooms', 'rooms'], ['My Day', 'calendar', 'calendar'], ['Focus', 'focus', 'lockdown'], ["I'm Stuck", 'stuck', 'stuck']] as const;
const phone = async (browser: any, w = 393, h = 852) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }); const page = await ctx.newPage(); await boot(ctx); await open(page); return { ctx, page }; };

test.describe('the five-tab bar (phone)', () => {
  test('five tabs in order, each a real destination, the current one marked', async ({ browser }) => {
    const { ctx, page } = await phone(browser); const errors = watch(page);
    await expect(page.locator('#nxNav')).toBeVisible(); await expect(page.locator('#nxNav')).toHaveAttribute('aria-label', 'Main'); await expect(page.locator('#nxNav .nx-tab span')).toHaveText(TABS.map(t => t[0]));
    await expect(page.locator('#nxn-home')).toHaveAttribute('aria-current', 'page');
    for (const [label, id, pane] of TABS) { await page.locator('#nxn-' + id).click(); await expect(page.locator('#pane-' + pane), label).toHaveClass(/\bactive\b/); await expect(page.locator('#nxn-' + id)).toHaveAttribute('aria-current', 'page'); await expect(page.locator('#nxNav [aria-current="page"]')).toHaveCount(1); }
    expect(errors).toEqual([]); await ctx.close();
  });
  test('related screens keep their tab lit: a room, notes, Human support', async ({ browser }) => {
    const { ctx, page } = await phone(browser);
    await page.evaluate("go('humans')"); await expect(page.locator('#nxn-stuck')).toHaveAttribute('aria-current', 'page');
    await page.evaluate("go('notes')"); await expect(page.locator('#nxn-calendar')).toHaveAttribute('aria-current', 'page');
    await page.evaluate("go('rooms')"); await page.evaluate("openRoom(rooms[0].id)"); await expect(page.locator('#pane-roomview')).toHaveClass(/\bactive\b/); await expect(page.locator('#nxn-rooms')).toHaveAttribute('aria-current', 'page'); await ctx.close();
  });
  test('it sits at the bottom edge on every screen with 44px targets; flat white with a hairline; the old tab bar is hidden', async ({ browser }) => {
    const { ctx, page } = await phone(browser);
    for (const pane of ['home', 'rooms', 'calendar', 'lockdown', 'stuck']) {
      await page.evaluate(`go('${pane}')`); const nav = await box(page, '#nxNav'); expect(Math.abs(nav.y + nav.height - 852), pane).toBeLessThan(1);
      for (const t of await page.locator('#nxNav .nx-tab').all()) expect((await t.boundingBox())!.height, pane).toBeGreaterThanOrEqual(44);
    }
    await page.evaluate("go('home')"); expect(await css(page, '#nxNav', 'background-color')).toBe(WHITE); expect(await css(page, '#nxNav', 'border-top-width')).toBe('1px'); await expect(page.locator('#tabbar')).toBeHidden();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--navh')).then(v => v.trim())).toContain('64px'); await ctx.close();
  });
  test('active tab: forest with a terracotta underline; inactive tabs are muted and readable', async ({ browser }) => {
    const { ctx, page } = await phone(browser);
    expect(await css(page, '#nxn-home', 'color')).toBe(INK); expect(await css(page, '#nxn-home', 'font-weight')).toBe('700'); expect(await css(page, '#nxn-home', 'background-color', '::after')).toBe('rgb(195, 98, 56)');
    expect(await ratio(page, await css(page, '#nxn-rooms', 'color'), WHITE)).toBeGreaterThan(4.5); expect(await css(page, '#nxn-rooms', 'font-size')).toBe('12px'); await ctx.close();
  });
  test('dark screens get the dark bar; light screens the white one', async ({ browser }) => {
    const { ctx, page } = await phone(browser);
    for (const pane of ['stuck', 'lockdown']) { await page.evaluate(`go('${pane}')`); expect(await css(page, '#nxNav', 'background-color'), pane).toBe('rgb(13, 13, 15)'); }
    await page.evaluate("go('rooms')"); expect(await css(page, '#nxNav', 'background-color')).toBe(WHITE); await ctx.close();
  });
  test('it steps aside while the keyboard is up and comes back; the conversation composer sits above it', async ({ browser }) => {
    const { ctx, page } = await phone(browser);
    await page.evaluate("document.getElementById('pane-home').classList.add('kb')"); await expect(page.locator('#nxNav')).toBeHidden(); await page.evaluate("document.getElementById('pane-home').classList.remove('kb')"); await expect(page.locator('#nxNav')).toBeVisible();
    await page.fill('#composerInput', 'Call the dentist about Thursday'); await page.press('#composerInput', 'Enter'); await expect(page.locator('.app')).toHaveClass(/\btalking\b/); await page.waitForTimeout(500);
    const nav = await box(page, '#nxNav'), bar = await box(page, '#composerPill'); expect(bar.y + bar.height).toBeLessThanOrEqual(nav.y + 1); await ctx.close();
  });
  test('everything stays reachable mid-conversation: every tab, and the Porch tab starts fresh', async ({ browser }) => {
    const { ctx, page } = await phone(browser); await page.fill('#composerInput', 'Call the dentist about Thursday'); await page.press('#composerInput', 'Enter'); await page.waitForTimeout(600);
    for (const [, id, pane] of TABS.slice(1)) { await page.locator('#nxn-' + id).click(); await expect(page.locator('#pane-' + pane)).toHaveClass(/\bactive\b/); }
    await page.locator('#nxn-home').click(); await expect(page.locator('.app')).not.toHaveClass(/\btalking\b/); await expect(page.locator('#greetingText .pb-hello')).toBeVisible(); await ctx.close();
  });
  test("Human support stays reachable from I'm Stuck", async ({ browser }) => {
    const { ctx, page } = await phone(browser); await page.locator('#nxn-stuck').click(); await page.locator('.doors-talk').click(); await expect(page.locator('#pane-humans')).toHaveClass(/\bactive\b/); await expect(page.locator('#nxn-stuck')).toHaveAttribute('aria-current', 'page'); await ctx.close();
  });
  test('the bar never covers the Porch on a small phone (320x568): the cards and composer clear it', async ({ browser }) => {
    const { ctx, page } = await phone(browser, 320, 568);
    const nav = await box(page, '#nxNav'); const last = await page.locator('.pq-chip').last().boundingBox(); expect(last!.y + last!.height).toBeLessThanOrEqual(nav.y + 1);
    expect(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1")).toBe(true); await ctx.close();
  });
});

test.describe('desktop keeps its sidebar', () => {
  test('no five-tab bar; the sidebar and its labels exactly as before, on the Porch too', async ({ browser }) => {
    const { ctx, page } = await phone(browser, 1280, 800);
    await expect(page.locator('#nxNav')).toBeHidden(); await expect(page.locator('#tabbar')).toBeVisible(); await expect(page.locator('#tabbar .tab:visible .tab-lb')).toHaveText(['Home', 'Day', 'Rooms', 'Human support', "I'm stuck"]);
    expect((await box(page, '#pane-home')).x).toBeGreaterThanOrEqual(239);
    for (const [id, pane] of [['nav-calendar', 'calendar'], ['nav-rooms', 'rooms'], ['nav-humans', 'humans'], ['nav-stuck', 'stuck']] as const) { await page.locator(`#${id}`).click(); await expect(page.locator(`#pane-${pane}`)).toHaveClass(/\bactive\b/); }
    await page.locator('#nav-home').click(); await expect(page.locator('#pane-home')).toHaveClass(/\bactive\b/); await ctx.close();
  });
});
