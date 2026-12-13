import { test, expect } from '@playwright/test';
import { boot, open, watch } from './_helpers';

declare const rooms: any[], events: any, auth: any, currentRoom: any;
declare function newLoop(t: string): any; declare function addResource(l: any, u: string, label?: string): string;
declare function openRoom(id: string): void; declare function save(): void; declare function linkTask(e: any, l: any): any;

test.beforeEach(async ({ context, page }) => { await boot(context); await open(page); });

test('addResource: http(s) only, no duplicates, capped', async ({ page }) => {
  const r = await page.evaluate(() => {
    const l = newLoop('x'); auth.resourceLimit = 2;
    return [addResource(l, 'javascript:alert(1)'), addResource(l, 'not a link'), addResource(l, 'figma.com/file/abc', 'Design'), addResource(l, 'https://figma.com/file/abc'), addResource(l, 'https://a.example.com'), addResource(l, 'https://b.example.com'), l.resources.length, l.resources[0].url];
  });
  expect(r).toEqual(['bad', 'bad', 'ok', 'dup', 'ok', 'full', 2, 'https://figma.com/file/abc']);
});

test('Room, My day and Focus show the step\'s links; adding from the Room works', async ({ page }) => {
  const e = watch(page);
  await page.evaluate(() => {
    const room: any = { id: 'rr', name: 'Taxes', loops: [newLoop('Find the form')], log: [], files: [] };
    rooms.push(room); addResource(room.loops[0], 'https://irs.gov/forms', 'IRS form');
    const day = dkey(today);
    (events[day] = events[day] || []).push(linkTask({ name: 'Find the form', anytime: true, room: 'rr' }, room.loops[0]));
    save(); openRoom('rr');
  });
  await expect(page.locator('#rvRes a')).toHaveText('↗ IRS form');
  await page.fill('#resUrl', 'https://example.com/second'); await page.click('.res-add button');
  await expect(page.locator('#rvRes a')).toHaveCount(2);
  const href = await page.locator('#rvRes a').first().getAttribute('href'); expect(href).toBe('https://irs.gov/forms');
  await page.fill('#resUrl', 'nope'); await page.click('.res-add button');
  await expect(page.locator('#resUrl')).toHaveAttribute('placeholder', 'That needs to be a web link');
  await page.evaluate(() => { (window as any).go('day'); (window as any).renderCal(); });
  await expect(page.locator('.nx-task-row .nx-row-link').first()).toContainText('IRS form');
  await page.evaluate(() => { const ev = events[dkey(today)][0]; (window as any).focusOnLoop(ev.name, undefined, ev); });
  await expect(page.locator('#lockdownRes a')).toHaveCount(2);
  expect(e).toEqual([]);
});
