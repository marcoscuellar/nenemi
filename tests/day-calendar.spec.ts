import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, ORIGIN } from './_helpers';

// Dec 2026: My day is a real calendar. The Porch dump goes through the planner, My day always draws the hours,
// and a block and its room's step are one thing: check one, the other follows.
declare const rooms: any[], events: any;
declare function dkey(d: Date): string; declare const today: Date;
declare function newLoop(t: string): any; declare function save(): void;
declare function go(id: string): void; declare function renderCal(): void; declare function openRoom(id: string): void;

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const NOW = '2026-06-10T10:00:00';

async function serve(context: BrowserContext, { route = null as null | ((b: any) => any), plan = null as null | ((b: any) => any), seen = [] as string[] } = {}) {
  await context.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.fulfill({ status: 200, contentType: 'text/plain', body: '' });
    if (u.pathname === '/api/config') return r.fulfill({ json: { billing: false, smartRouting: !!route, authEnabled: false, price: { monthly: 10.99, annual: 59.99 } } });
    if (u.pathname === '/api/route' && route) { const b = JSON.parse(r.request().postData() || '{}'); seen.push('route'); return r.fulfill({ json: route(b) }); }
    if (u.pathname === '/api/plan' && plan) { const b = JSON.parse(r.request().postData() || '{}'); seen.push('plan'); return r.fulfill({ json: plan(b) }); }
    if (u.pathname.startsWith('/api/')) return r.fulfill({ status: 503, json: {} });
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] ?? 'application/octet-stream' });
  });
  await context.addInitScript(`try { localStorage.setItem('nenemi.onboarded', '1'); localStorage.setItem('nenemi.seen', '1'); } catch (e) {}`);
}
async function start(browser: any, opts: any = {}, size = { width: 390, height: 844 }, at = NOW) {
  const ctx = await browser.newContext({ viewport: size, hasTouch: size.width < 700 });
  const page = await ctx.newPage(); const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load|net::ERR|503/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: new Date(at) });
  await serve(ctx, opts);
  await page.goto(ORIGIN + '/'); await page.locator('#nxSplash').waitFor({ state: 'detached', timeout: 8000 }); await page.waitForTimeout(400);
  return { ctx, page, errors };
}
const todayEvents = (page: Page) => page.evaluate(() => (events[dkey(today)] || []).map((e: any) => ({ name: e.name, start: e.start, end: e.end, anytime: !!e.anytime, room: e.room || null, taskId: e.taskId || null, done: !!e.done })));
const withRoom = (page: Page) => page.evaluate(() => {
  rooms.push({ id: 'rT', name: 'Taxes', one_liner: 'The return', brief: '', loops: [newLoop('Find the form'), newLoop('Email Dana')], log: [], files: [], link: null, lastVisited: Date.now() });
  save(); (window as any).renderCal(); (window as any).renderRoomList();
});

test('an empty day still draws the hours', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  await expect(page.locator('#nxTimelineCard')).toBeVisible();
  expect(await page.locator('#nxTimeline .tl-hour').count()).toBeGreaterThanOrEqual(16);
  await expect(page.locator('#nxTimeline .tl-empty')).toContainText('Open hours');
  await expect(page.locator('#nxTimeline .tl-now')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]); await ctx.close();
});

test('the Porch dump goes through the planner: real times, nothing left as anytime', async ({ browser }) => {
  const seen: string[] = [];
  const route = () => ({ kind: 'day', go_to: null, go_room_id: null, new_room: null, intention: null, reply: '', items: [
    { text: 'Dentist', dest: 'today', start: '14:00', end: '15:00', room_id: null, walk_in: null },
    { text: 'Write the report', dest: 'today', start: null, end: null, room_id: null, walk_in: null },
    { text: 'Email the landlord', dest: 'today', start: null, end: null, room_id: null, walk_in: null },
    { text: 'Pay the electric bill', dest: 'today', start: null, end: null, room_id: null, walk_in: null }] });
  const { ctx, page, errors } = await start(browser, { route, seen });
  await page.fill('#composerInput', 'dentist at two, write the report, email the landlord, pay the electric bill'); await page.press('#composerInput', 'Enter');
  await page.waitForTimeout(1200);
  const ev = await todayEvents(page);
  expect(ev.length).toBe(4);
  expect(ev.every((e: any) => !e.anytime && e.end > e.start), 'every block has a time').toBe(true);
  expect(ev.find((e: any) => e.name === 'Dentist')!.start).toBe(14);
  const s = [...ev].sort((a: any, b: any) => a.start - b.start); // no two blocks overlap
  for (let i = 1; i < s.length; i++) expect(s[i].start).toBeGreaterThanOrEqual(s[i - 1].end);
  await expect(page.locator('#chatLog')).toContainText('Today');
  await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  expect(await page.locator('#nxTimeline .tl-block').count()).toBe(4);
  expect(errors).toEqual([]); await ctx.close();
});

test('with the planner key the Porch asks /api/plan, and its times, pace and intention land on the day', async ({ browser }) => {
  const seen: string[] = [];
  const route = () => ({ kind: 'day', go_to: null, go_room_id: null, new_room: null, intention: null, reply: '', items: [
    { text: 'Write the report', dest: 'today', start: null, end: null, room_id: null, walk_in: null },
    { text: 'Email the landlord', dest: 'today', start: null, end: null, room_id: null, walk_in: null }] });
  const plan = () => ({ reply: '', intention: 'The report gets the morning.', pace: 'deep', day_start: '09:00', items: [
    { name: 'Write the report', kind: 'block', start: null, minutes: 90, avoiding: false, priority: true, due: null, energy: 'high', room_id: null, walk_in: null },
    { name: 'Email the landlord', kind: 'block', start: null, minutes: 20, avoiding: false, priority: false, due: null, energy: 'low', room_id: null, walk_in: null }] });
  const { ctx, page, errors } = await start(browser, { route, plan, seen });
  await page.fill('#composerInput', 'write the report and email the landlord'); await page.press('#composerInput', 'Enter');
  await page.waitForTimeout(1200);
  expect(seen).toContain('plan');
  const ev = await todayEvents(page);
  const rep = ev.find((e: any) => e.name === 'Write the report');
  expect(rep.end - rep.start).toBeCloseTo(1.5, 2);
  expect(await page.evaluate('dayMeta[dkey(today)].intention')).toBe('The report gets the morning.');
  expect(errors).toEqual([]); await ctx.close();
});

test('adding without a time finds one; a room means a step on both sides', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await withRoom(page); await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  await page.fill('#nxDayInput', 'Call the accountant'); await page.selectOption('#nxDayRoom', 'rT'); await page.click('#nxDayAdd button[type=submit]');
  await page.waitForTimeout(300);
  const ev = (await todayEvents(page)).find((e: any) => e.name === 'Call the accountant');
  expect(ev.anytime).toBe(false); expect(ev.start).toBeGreaterThanOrEqual(10);
  const room = await page.evaluate((id: string) => { const r = rooms.find(x => x.id === 'rT'); const l = r.loops.find((x: any) => x.text === 'Call the accountant'); return { hasStep: !!l, id: l && l.id, log: r.log.map((x: any) => x.text) }; }, 'rT');
  expect(room.hasStep).toBe(true); expect(ev.taskId).toBe(room.id);
  expect(room.log.join(' ')).toContain('On the day: Call the accountant');
  await expect(page.locator('#nxTimeline .tl-block', { hasText: 'Call the accountant' })).toBeVisible();
  expect(errors).toEqual([]); await ctx.close();
});

test('Build my day: the whole day in one box lands on the calendar with times', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  await page.fill('#calDump', 'dentist at 3, write the proposal, call mom');
  await page.click('.sc-build'); await page.waitForTimeout(500);
  const ev = await todayEvents(page);
  expect(ev.length).toBe(3); expect(ev.every((e: any) => !e.anytime)).toBe(true);
  expect(ev.find((e: any) => /dentist/i.test(e.name)).start).toBe(15);
  expect(await page.locator('#nxTimeline .tl-block').count()).toBe(3);
  await expect(page.locator('#calNote')).not.toBeEmpty();
  expect(errors).toEqual([]); await ctx.close();
});

test('checking a block done checks the room step, and the room does the same back', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await withRoom(page); await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  await page.fill('#nxDayInput', 'Find the form'); await page.selectOption('#nxDayRoom', 'rT'); await page.fill('#nxDayStart', '11:00'); await page.click('#nxDayAdd button[type=submit]');
  await page.waitForTimeout(300);
  // the block took the room's existing step with those words, not a copy
  expect(await page.evaluate(() => rooms.find(x => x.id === 'rT').loops.filter((l: any) => l.text === 'Find the form').length)).toBe(1);
  await page.locator('#nxTimeline .tl-block', { hasText: 'Find the form' }).locator('.tl-check').dispatchEvent('click'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => rooms.find(x => x.id === 'rT').loops.find((l: any) => l.text === 'Find the form').resolved)).toBe(true);
  expect(await page.evaluate(() => rooms.find(x => x.id === 'rT').log[0].text)).toContain('Finished');
  await expect(page.locator('#nxTimeline .tl-block.is-done', { hasText: 'Find the form' })).toHaveCount(1);
  // and back: finishing the next step in the room checks its block
  await page.evaluate(() => { const r = rooms.find(x => x.id === 'rT'); const l = r.loops.find((x: any) => x.text === 'Email Dana'); l.id = l.id || 'x'; events[dkey(today)].push({ name: 'Email Dana', start: 13, end: 13.5, room: 'rT', taskId: l.id, kind: 'block' }); save(); openRoom('rT'); });
  await page.waitForTimeout(300);
  await page.locator('.re-done').first().click(); await page.waitForTimeout(300);
  expect((await todayEvents(page)).find((e: any) => e.name === 'Email Dana').done).toBe(true);
  expect(errors).toEqual([]); await ctx.close();
});

test('a step given a time in its room shows on My day and in the room', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await withRoom(page); await page.evaluate("openRoom('rT')"); await page.waitForTimeout(300);
  await page.fill('#rvDayTime', '16:00'); await page.click('.nx-onday-form button'); await page.waitForTimeout(300);
  await expect(page.locator('.nx-onday')).toContainText('4:00 PM');
  const ev = (await todayEvents(page)).find((e: any) => e.name === 'Find the form');
  expect(ev.start).toBe(16); expect(ev.taskId).toBeTruthy();
  expect(await page.evaluate(() => rooms.find(x => x.id === 'rT').log[0].text)).toContain('On the day: Find the form');
  await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  await expect(page.locator('#nxTimeline .tl-block', { hasText: 'Find the form' })).toBeVisible();
  expect(errors).toEqual([]); await ctx.close();
});

test('+30m moves a block that slipped, writes it to the room, and nothing is red', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await withRoom(page);
  await page.evaluate(() => { const l = rooms.find(x => x.id === 'rT').loops[0]; events[dkey(today)] = [{ name: 'Find the form', start: 9, end: 9.5, room: 'rT', taskId: l.id, kind: 'block' }]; save(); go('calendar'); renderCal(); });
  await page.waitForTimeout(300);
  await page.locator('#nxTimeline .tl-bump').dispatchEvent('click'); await page.waitForTimeout(200);
  expect((await todayEvents(page))[0].start).toBe(9.5);
  expect(await page.evaluate(() => rooms.find(x => x.id === 'rT').log[0].text)).toContain('Moved "Find the form"');
  const reds = await page.evaluate(() => [...document.querySelectorAll('#nxTimelineCard *')].filter(el => { const c = getComputedStyle(el).color.match(/\d+/g)!.map(Number); const b = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!.map(Number); return (c[0] > 150 && c[1] < 90 && c[2] < 90 && c[0] - c[1] > 90) || (b[3] !== 0 && b[0] > 150 && b[1] < 90 && b[2] < 90); }).length);
  expect(reds).toBe(0);
  expect(await page.locator('#nxTimelineCard').innerText()).not.toMatch(/overdue|late|missed|streak/i);
  expect(errors).toEqual([]); await ctx.close();
});

test('on desktop the calendar sits in the same column and the page does not overflow', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, {}, { width: 1280, height: 800 });
  await page.evaluate("go('calendar')"); await page.waitForTimeout(300);
  await expect(page.locator('#nxTimelineCard')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]); await ctx.close();
});

test('a new step in a room asks once whether it belongs on today: yes puts it on the calendar, not now leaves it', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser);
  await withRoom(page); await page.evaluate("openRoom('rT')"); await page.waitForTimeout(300);
  await page.fill('#nxLoopInput', 'Book the accountant'); await page.press('#nxLoopInput', 'Enter'); await page.waitForTimeout(500);
  await expect(page.locator('.nx-toast')).toContainText('Want this on your day?');
  await expect(page.locator('.nx-toast-btn', { hasText: 'Put it on today' })).toBeVisible();
  await page.locator('.nx-toast-btn', { hasText: 'Put it on today' }).click(); await page.waitForTimeout(400);
  const ev = (await todayEvents(page)).find((e: any) => e.name === 'Book the accountant');
  expect(ev && !ev.anytime && ev.taskId).toBeTruthy();
  expect(await page.evaluate(() => rooms.find(x => x.id === 'rT').loops.find((l: any) => l.text === 'Book the accountant').id)).toBe(ev.taskId);
  // not now: the step stays in the room, and it is never asked about again
  await page.fill('#nxLoopInput', 'Call the bank'); await page.press('#nxLoopInput', 'Enter'); await page.waitForTimeout(500);
  await page.locator('.nx-toast-btn', { hasText: 'Not now' }).click(); await page.waitForTimeout(500);
  expect((await todayEvents(page)).some((e: any) => e.name === 'Call the bank')).toBe(false);
  await page.evaluate("openRoom('rT')"); await page.evaluate(() => { const r = rooms.find(x => x.id === 'rT'); (window as any).askOnDay([[r, r.loops.find((l: any) => l.text === 'Call the bank')]]); }); await page.waitForTimeout(500);
  await expect(page.locator('.nx-toast')).toHaveCount(0);
  expect(errors).toEqual([]); await ctx.close();
});

test('a dump the Porch routes into a room asks once for all of its steps', async ({ browser }) => {
  const route = () => ({ kind: 'project', go_to: null, go_room_id: null, new_room: null, intention: null, reply: '', items: [
    { text: 'Gather the receipts', dest: 'room', start: null, end: null, room_id: 'rT', walk_in: null },
    { text: 'Print the return', dest: 'room', start: null, end: null, room_id: 'rT', walk_in: null }] });
  const { ctx, page, errors } = await start(browser, { route });
  await withRoom(page);
  await page.fill('#composerInput', 'gather the receipts and print the return for taxes'); await page.press('#composerInput', 'Enter'); await page.waitForTimeout(1200);
  await expect(page.locator('.nx-toast')).toHaveCount(1);
  await expect(page.locator('.nx-toast')).toContainText('Want these on your day?');
  await page.locator('.nx-toast-btn', { hasText: 'Put them on today' }).click(); await page.waitForTimeout(400);
  const ev = await todayEvents(page);
  expect(ev.filter((e: any) => /receipts|Print the return/.test(e.name) && !e.anytime && e.taskId).length).toBe(2);
  expect(errors).toEqual([]); await ctx.close();
});

// Pick it up later: a step goes to another day (Monday from a Friday) with a note, and the person can steer it in their own words
const FRI = '2026-06-12T17:00:00', WED = NOW;
const laterRows = (page: Page, id: string) => page.evaluate((id) => { const out: any[] = []; Object.keys(events).forEach(k => (events[k] || []).forEach((e: any) => { if (e.taskId === id) out.push({ day: k, start: e.start, anytime: !!e.anytime, walkIn: e.walkIn || null }); })); return out; }, id);

test('Friday: "Pick it up later" offers Monday, takes a note, and the step stays out of today', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, {}, undefined, FRI);
  await withRoom(page);
  await page.evaluate("openRoom('rT')"); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Pick it up later' }).first().click();
  await expect(page.locator('#laterWhen')).toHaveText('Monday, 9am.');
  await page.fill('#laterNote', 'Halfway through the second page');
  await page.locator('#laterGo').click();
  await expect(page.locator('#laterSheet')).toHaveCount(0);
  const id = await page.evaluate(() => rooms.find(r => r.id === 'rT').loops[0].id);
  const rows = await laterRows(page, id);
  expect(rows).toEqual([{ day: '2026-06-15', start: 9, anytime: false, walkIn: 'Halfway through the second page' }]);
  expect(await todayEvents(page)).toEqual([]);
  const log = await page.evaluate(() => rooms.find(r => r.id === 'rT').log.map((l: any) => l.text).join(' | '));
  expect(log).toContain('Picking up "Find the form" Monday, 9am.'); expect(log).toContain('Halfway through the second page');
  await expect(page.locator('.nx-onday')).toContainText('Monday, 9am');
  expect(errors).toEqual([]); await ctx.close();
});

test('another day: tomorrow is the offer, and "Thursday afternoon" steers it; "Never mind" changes nothing', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, {}, undefined, WED);
  await withRoom(page);
  await page.evaluate("openRoom('rT')"); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Pick it up later' }).first().click();
  await expect(page.locator('#laterWhen')).toHaveText('Tomorrow, 9am.');
  await page.fill('#laterSay', 'Thursday afternoon'); // June 10 is a Wednesday, so Thursday is tomorrow
  await expect(page.locator('#laterWhen')).toHaveText('Tomorrow, 1pm.');
  await page.fill('#laterSay', 'next monday at 3pm');
  await expect(page.locator('#laterWhen')).toHaveText('Monday, 3pm.');
  const before = await page.evaluate(() => JSON.stringify(events));
  await page.getByRole('button', { name: 'Never mind' }).click();
  await expect(page.locator('#laterSheet')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(events))).toBe(before);
  expect(errors).toEqual([]); await ctx.close();
});

test('the "Want this on your day?" ask has Pick it up later, and a later step is never asked again', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, {}, undefined, FRI);
  await withRoom(page);
  await page.evaluate(() => { const r = rooms.find(x => x.id === 'rT'); const l = newLoop('Call the bank'); r.loops.push(l); save(); (window as any).askOnDay([[r, l]]); });
  await expect(page.locator('.nx-toast')).toContainText('Want this on your day?');
  await page.locator('.nx-toast-btn', { hasText: 'Pick it up later' }).click();
  await expect(page.locator('#laterWhen')).toHaveText('Monday, 9am.');
  await page.locator('#laterGo').click();
  const rows = await laterRows(page, await page.evaluate(() => rooms.find(r => r.id === 'rT').loops.find((l: any) => l.text === 'Call the bank').id));
  expect(rows.length).toBe(1); expect(rows[0].day).toBe('2026-06-15');
  expect(await page.evaluate(() => rooms.find(r => r.id === 'rT').loops.find((l: any) => l.text === 'Call the bank').dayAsk)).toBe(1);
  expect(errors).toEqual([]); await ctx.close();
});

test('Close the day: a leftover block moves to Monday, not copied, with its note', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, {}, undefined, FRI);
  await page.evaluate(() => { events[dkey(today)] = [{ name: 'Send the invoice', kind: 'block', start: 15, end: 15.5, createdAt: 1 }]; save(); });
  await page.evaluate("go('notes')"); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Pick it up later' }).click();
  await expect(page.locator('#laterWhen')).toHaveText('Monday, 9am.');
  await page.fill('#laterNote', 'Amount is in the email');
  await page.locator('#laterGo').click();
  expect(await page.evaluate(() => (events[dkey(today)] || []).length)).toBe(0);
  const mon = await page.evaluate(() => (events['2026-06-15'] || []).map((e: any) => ({ name: e.name, start: e.start, walkIn: e.walkIn })));
  expect(mon).toEqual([{ name: 'Send the invoice', start: 9, walkIn: 'Amount is in the email' }]);
  expect(errors).toEqual([]); await ctx.close();
});
