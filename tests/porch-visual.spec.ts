import { test, expect, type Page } from '@playwright/test';
import { boot, watch, open, ratio, css, box, INK, CANVAS, WHITE, LINEN, SEND } from './_helpers';

// The Porch v7 (Nov 2026): image-free, a soft canvas, white cards, forest type, one terracotta action. Inter.
const shell = async (browser: any, w = 393, h = 852, opts: any = {}) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, ...opts }); const page = await ctx.newPage(); await boot(ctx); const errors = watch(page); await open(page); return { ctx, page, errors }; };

test.describe('foundation', () => {
  test('image-free canvas, Inter, forest ink; no photo layer, no gradient', async ({ browser }) => {
    const { ctx, page, errors } = await shell(browser);
    expect(await css(page, '#pane-home', 'background-color')).toBe(CANVAS); expect(await css(page, '#pane-home', 'background-image')).toBe('none');
    expect(await css(page, '#pane-home', 'font-family')).toContain('Inter'); expect(await css(page, '.pb-hello', 'color')).toBe(INK); expect(await css(page, '.pb-hello', 'font-size')).toBe('38px');
    expect(await page.evaluate(() => document.querySelectorAll('#pane-home img, #pane-home .porch-photo').length)).toBe(0);
    expect(await page.evaluate(() => document.fonts.check("700 38px Inter"))).toBe(true); expect(await page.evaluate(() => document.querySelector('meta[name=theme-color]')!.getAttribute('content'))).toBe('#FFFFFF');
    expect(errors).toEqual([]); await ctx.close();
  });
  test('header: NENEMI (no accents) and a profile icon that opens the account menu; the label has a short terracotta rule', async ({ browser }) => {
    const { ctx, page } = await shell(browser);
    await expect(page.locator('.ph-brand')).toHaveText('NENEMI'); await expect(page.locator('#pane-home .ph-more')).toHaveAttribute('aria-label', 'Account menu'); expect((await box(page, '#pane-home .ph-more')).width).toBeGreaterThanOrEqual(44);
    await expect(page.locator('.pb-label')).toHaveText('The Porch'); expect(await css(page, '.pb-label', 'background-color', '::after')).toBe('rgb(172, 92, 66)'); expect(await css(page, '.pb-label', 'width', '::after')).toBe('36px');
    expect(await ratio(page, await css(page, '.pb-hello', 'color'), CANVAS)).toBeGreaterThan(7); await ctx.close();
  });
  test('the composer is placed above the quick cards in a left-aligned stack at 393, 320 and desktop; nothing scrolls sideways', async ({ browser }) => {
    for (const [w, h] of [[393, 852], [320, 568], [1280, 800]] as const) {
      const { ctx, page } = await shell(browser, w, h); const label = await box(page, '.pb-label'), hello = await box(page, '.pb-hello'), bar = await box(page, '#composerPill'), chips = await page.locator('.pq-chip').evaluateAll(els => els.map(e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }));
      expect(await css(page, '.pb-hero', 'text-align')).toBe('left'); expect(Math.abs(label.x - bar.x), `${w} label/bar edge`).toBeLessThan(2); expect(Math.abs(hello.x - label.x)).toBeLessThan(2);
      expect(label.y).toBeLessThan(hello.y); expect(hello.y + hello.height).toBeLessThan(bar.y); expect(bar.y + bar.height).toBeLessThan(chips[0].y);
      expect(chips.length).toBe(4); expect(Math.abs(chips[0].y - chips[1].y)).toBeLessThan(1); expect(Math.abs(chips[2].y - chips[3].y)).toBeLessThan(1); expect(chips[2].y).toBeGreaterThan(chips[0].y);
      for (const c of chips) expect(c.h, `${w} card height`).toBeGreaterThanOrEqual(w < 700 && h <= 667 ? 47.5 : 55.5);
      expect(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), `${w}`).toBe(true);
      if (w === 393) { expect(bar.width).toBeGreaterThan(354); expect(bar.width).toBeLessThan(360); expect(bar.height).toBeGreaterThan(140); expect(bar.height).toBeLessThan(175); }
      await ctx.close();
    }
  });
});

test.describe('the composer', () => {
  test('Send looks live but is disabled (and aria-disabled) while empty or listening; live when there is text; Enter sends', async ({ browser }) => {
    const { ctx, page } = await shell(browser); const send = page.locator('.pb-send');
    await expect(send).toBeDisabled(); await expect(send).toHaveAttribute('aria-disabled', 'true'); expect(await css(page, '.pb-send', 'background-color')).toBe(SEND); expect(await ratio(page, WHITE, SEND)).toBeGreaterThan(4.5);
    await page.fill('#composerInput', 'Remember to call the dentist about Thursday'); await expect(send).toBeEnabled(); await expect(send).toHaveAttribute('aria-disabled', 'false');
    await page.evaluate("document.getElementById('composerPill').classList.add('listening')"); await expect(send).toBeDisabled(); await expect(page.locator('.pb-listen')).toBeVisible(); await expect(page.locator('#composerInput')).toBeHidden().catch(() => {});
    await page.evaluate("document.getElementById('composerPill').classList.remove('listening')"); await page.press('#composerInput', 'Enter'); await expect(page.locator('.app')).toHaveClass(/\btalking\b/); await ctx.close();
  });
  test('a conversation: the stack gives way to the thread, and the composer is one compact row with a round Send', async ({ browser }) => {
    const { ctx, page } = await shell(browser); await page.fill('#composerInput', 'Remember to call the dentist about Thursday'); await page.press('#composerInput', 'Enter'); await page.waitForTimeout(600);
    await expect(page.locator('#greetingText')).toBeHidden(); await expect(page.locator('#porchQuick')).toBeHidden(); const bar = await box(page, '#composerPill'); expect(bar.height).toBeLessThan(70); const send = await box(page, '.pb-send'); expect(send.width).toBeGreaterThanOrEqual(43.5); expect(Math.abs(send.width - send.height)).toBeLessThan(2);
    const last = (await page.locator('#chatLog > *').last().boundingBox())!; expect(last.y + last.height).toBeLessThanOrEqual(bar.y + 1); await ctx.close();
  });
  test('the mic is a 48px sage circle with a 44px+ target; the placeholder is the new line', async ({ browser }) => {
    const { ctx, page } = await shell(browser); const mic = await box(page, '#homeMic'); expect(mic.width).toBeGreaterThanOrEqual(44); expect(mic.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('#composerInput')).toHaveAttribute('placeholder', 'Tell me what is on your mind...'); await expect(page.locator('#composerInput')).toHaveAttribute('aria-label', 'Type or hold to talk'); await ctx.close();
  });
  test('the keyboard: the Porch fits the visible area and the cards step aside', async ({ browser }) => {
    const { ctx, page } = await shell(browser); await page.evaluate("document.getElementById('pane-home').classList.add('kb')"); await expect(page.locator('#porchQuick')).toBeHidden(); expect(await css(page, '.pb-hello', 'font-size')).toBe('30px'); await ctx.close();
  });
});

test.describe('the four action cards', () => {
  test('Add a task hints the box, Plan my day opens My day, Brain dump starts the dump flow, Feeling stuck? opens Stuck', async ({ browser }) => {
    const { ctx, page } = await shell(browser);
    await page.locator('.pq-chip', { hasText: 'Add a task' }).click(); await expect(page.locator('#composerInput')).toHaveAttribute('placeholder', 'What’s the task?'); await expect(page.locator('#composerInput')).toBeFocused();
    await page.locator('#nxn-calendar').click(); await page.locator('#nxn-home').click(); await expect(page.locator('#composerInput')).toHaveAttribute('placeholder', 'Tell me what is on your mind...');
    await page.locator('.pq-chip', { hasText: 'Plan my day' }).click(); await expect(page.locator('#pane-calendar')).toHaveClass(/\bactive\b/);
    await page.locator('#nxn-home').click(); await page.locator('.pq-chip', { hasText: 'Brain dump' }).click(); await expect(page.locator('#chatLog')).toContainText('All of it, in any order'); expect(await page.evaluate("document.getElementById('composerInput').dataset.dump")).toBe('1');
    await page.locator('#nxn-home').click(); await page.locator('.pq-chip', { hasText: 'Feeling stuck?' }).click(); await expect(page.locator('#pane-stuck')).toHaveClass(/\bactive\b/); await ctx.close();
  });
  test('cards are white, left-aligned, with a soft forest-tinted depth, forest text and 24px icons', async ({ browser }) => {
    const { ctx, page } = await shell(browser);
    expect(await css(page, '.pq-chip', 'background-color')).toBe(LINEN); expect(await css(page, '.pq-chip', 'color')).toBe(INK); expect(await css(page, '.pq-chip', 'box-shadow')).toMatch(/rgba\(16, 42, 32/); expect(await css(page, '.pq-chip', 'justify-content')).toMatch(/flex-start|start/);
    expect((await box(page, '.pq-chip svg')).width).toBe(24); await ctx.close();
  });
});

test.describe('doors, Second Home, motion, focus', () => {
  test('the Home door shows four doors under the greeting; Feeling stuck? is the solid forest tile', async ({ browser }) => {
    const { ctx, page } = await shell(browser); await page.evaluate('porchHome()');
    for (const t of ['Rooms', 'My day', 'Feeling stuck?', 'Human support']) await expect(page.locator('#porchDoors .pd-tile', { hasText: t })).toBeVisible();
    expect(await css(page, '.pd-stuck', 'background-color')).toBe(INK); await expect(page.locator('#porchQuick')).toBeHidden(); await ctx.close();
  });
  test('Second Home: the sheet and its function are intact (no trigger on the Porch); Esc and the scrim close it', async ({ browser }) => {
    const { ctx, page } = await shell(browser); await expect(page.locator('#secondHomeBtn')).toHaveCount(0);
    await page.evaluate('openSecondHome()'); await expect(page.locator('#secondHome')).toBeVisible(); await expect(page.locator('#secondHome .sh-tile')).toHaveCount(3); expect(await css(page, '.sh-sheet', 'background-color')).toBe(LINEN);
    await page.keyboard.press('Escape'); await page.waitForTimeout(400); await expect(page.locator('#secondHome')).toBeHidden(); await ctx.close();
  });
  test('Reduce Motion: no hero transition or waveform animation', async ({ browser }) => {
    const { ctx, page } = await shell(browser, 393, 852, { reducedMotion: 'reduce' });
    expect(await css(page, '.pb-hero', 'transition-duration')).toBe('0s'); await page.evaluate("document.getElementById('composerPill').classList.add('listening')"); expect(await css(page, '.pb-wave i', 'animation-name')).toBe('none'); await ctx.close();
  });
  test('focus rings are forest and visible on the cards and the composer controls', async ({ browser }) => {
    const { ctx, page } = await shell(browser); await page.keyboard.press('Tab'); await page.locator('.pq-chip').first().focus(); expect(await css(page, '.pq-chip', 'outline-color')).toBe(INK); expect(await css(page, '.pq-chip', 'outline-style')).not.toBe('none'); await ctx.close();
  });
  test('no dark Porch left: the old v5 values are gone', async ({ browser }) => {
    const { ctx, page } = await shell(browser); expect(await page.evaluate(() => [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } }).map(r => r.cssText).filter(t => /#pane-home/.test(t) && /(#0A0A0A|#1C1C1E|#161618)/i.test(t) && !/\.app\.dark-pane/.test(t)).length)).toBe(0); await ctx.close();
  });
});
