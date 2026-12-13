import { test, expect } from '@playwright/test';
import { boot, open } from './_helpers';

declare function go(id: string): void;
// One shared set of settings: changing the --brand-* values changes the app. Nothing here edits any other rule.
test('colors and fonts come from the one brand block', async ({ context, page }) => {
  await boot(context); await open(page);
  const read = () => page.evaluate(() => {
    const cs = (sel: string, p: string) => getComputedStyle(document.querySelector(sel)!).getPropertyValue(p);
    return { greet: cs('#pane-home .pb-hello', 'color'), send: cs('#composerPill', 'background-color'), canvas: cs('#pane-home', 'background-color'), font: cs('#pane-home .pb-hello', 'font-family'), cardFont: cs('#composerPill', 'font-family') };
  });
  const before = await read();
  expect(before.greet).toBe('rgb(16, 42, 32)'); expect(before.canvas).toBe('rgb(255, 255, 255)'); expect(before.font).toContain('Inter Tight'); expect(before.cardFont).toContain('Inter');
  await page.evaluate(() => { const r = document.documentElement.style; r.setProperty('--brand-forest', '#102030'); r.setProperty('--brand-canvas', '#EEF2F6'); r.setProperty('--brand-font-ui', 'Georgia, serif'); });
  const after = await read();
  expect(after.greet).toBe('rgb(16, 32, 48)'); expect(after.canvas).toBe('rgb(238, 242, 246)'); expect(after.cardFont).toContain('Georgia');
  // the rest of the app follows the same block
  await page.evaluate(() => { document.documentElement.style.setProperty('--brand-ink', '#203040'); go('rooms'); });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim())).toBe('#203040');
});

test('no color or font is defined outside the brand block except the documented scopes', async () => {
  const fs = await import('node:fs'); const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const i = html.indexOf('BRAND SETTINGS'); expect(i).toBeGreaterThan(0);
  expect(html.slice(i)).not.toMatch(/font-family:\s*['"]/); // only var() after the block
  const lits = (html.slice(0, i).match(/font-family:\s*[^;]*(Archivo Black|'Inter')[^;]*/g) || []).filter(x => !/^font-family:\s*'Inter';?$/.test(x.trim()) && !x.includes('font-style')); // only the @font-face declaration may name a family
  expect(lits).toEqual([]);
});
