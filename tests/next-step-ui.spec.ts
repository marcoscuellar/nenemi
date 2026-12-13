import { test, expect } from '@playwright/test';
import { boot, open, watch } from './_helpers';

declare const rooms: any[]; declare function newLoop(t: string): any; declare function openRoom(id: string): void; declare function completeLoop(r: any, l: any): void;

let calls: any[] = [];
test.beforeEach(async ({ context, page }) => {
  calls = []; await boot(context);
  await context.route('**/api/config', r => r.fulfill({ json: { smartRouting: true, billing: false, authEnabled: false, price: { monthly: 10.99, annual: 59.99 }, resourceLimit: 8, draftLimit: 1 } }));
  await context.route('**/api/route', async r => {
    const b = r.request().postDataJSON(); calls.push(b);
    if (b.mode === 'next_step') return r.fulfill({ json: { kind: 'new', existing_step: null, step: 'Email the receipt', suggestion: 'The receipt could come next.' } });
    if (b.mode === 'email_draft') return r.fulfill({ json: { draft: { subject: 'The receipt', body: 'Hi,\nHere it is.' } } });
    return r.fulfill({ status: 503, json: {} });
  });
  await open(page);
  await page.evaluate(() => { rooms.push({ id: 'rr', name: 'Taxes', one_liner: '', brief: '', loops: [newLoop('Find the form'), newLoop('Email Dana the form')], log: [], files: [] }); });
});

test('finishing a step offers one possible next step; Add as a step adds it, nothing before the tap', async ({ page }) => {
  const e = watch(page);
  await page.evaluate(() => { openRoom('rr'); completeLoop(rooms[rooms.length - 1], rooms[rooms.length - 1].loops[0]); });
  await expect(page.locator('#rvSuggest .sg-step')).toHaveText('Email the receipt');
  expect(await page.evaluate(() => rooms[rooms.length - 1].loops.map((l: any) => l.text))).toEqual(['Find the form', 'Email Dana the form']);
  await expect(page.locator('.nx-toast')).toContainText('A possible next step is waiting in Taxes');
  await page.click('#rvSuggest >> text=Add as a step');
  expect(await page.evaluate(() => rooms[rooms.length - 1].loops.map((l: any) => l.text))).toEqual(['Find the form', 'Email Dana the form', 'Email the receipt']);
  await expect(page.locator('#rvSuggest')).toHaveCount(0);
  expect(e).toEqual([]);
});

test('Not now closes it without changing the room', async ({ page }) => {
  await page.evaluate(() => { openRoom('rr'); completeLoop(rooms[rooms.length - 1], rooms[rooms.length - 1].loops[0]); });
  await page.click('#rvSuggest >> text=Not now');
  await expect(page.locator('#rvSuggest')).toHaveCount(0);
  expect(await page.evaluate(() => rooms[rooms.length - 1].loops.length)).toBe(2);
});

test('an email step can start a draft: copy and mail links, one draft hits the limit', async ({ page }) => {
  await page.evaluate(() => { rooms[rooms.length - 1].loops[0].resolved = true; openRoom('rr'); });
  await page.click('#draftBtn');
  await expect(page.locator('#rvDraft .dr-subj')).toHaveText('The receipt');
  expect(calls.find(c => c.mode === 'email_draft').text).toBe('Email Dana the form');
  await expect(page.locator('#rvDraft a')).toHaveAttribute('href', /^mailto:\?subject=The%20receipt&body=Hi%2C/);
  await expect(page.locator('#draftBtn')).toHaveCount(0);
});
