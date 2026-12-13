import { test, expect } from '@playwright/test';
import { boot, open, watch } from './_helpers';

// Phase 1: one task, one way to finish it. Steps (loops) own an id; My day blocks point at it with taskId.
declare const rooms: any[], events: any;
declare function newLoop(t: string): any; declare function linkTask(e: any, l: any): any;
declare function completeLoop(r: any, l: any, o?: any): boolean; declare function completeEvent(e: any): boolean;
declare function reopenEvent(e: any): boolean;
declare function save(): void;

test.beforeEach(async ({ context, page }) => { await boot(context); await open(page); });

const setup = (page: any) => page.evaluate(() => {
  const room: any = { id: 'r1', name: 'Taxes', loops: [newLoop('Email Dana'), newLoop('Email Dana'), newLoop('Find the form')], log: [], files: [] };
  rooms.push(room);
  const day = new Date().toISOString().slice(0, 10);
  const a: any = { name: 'Email Dana', time: '', anytime: true, room: 'r1' }, b: any = { name: 'Email Dana', time: '', anytime: true, room: 'r1' };
  linkTask(a, room.loops[0]); linkTask(b, room.loops[1]);
  (events[day] = events[day] || []).push(a, b);
  save();
  return day;
});

test('same titles stay separate tasks', async ({ page }) => {
  const e = watch(page); const day = await setup(page);
  const r = await page.evaluate((d) => { const l = rooms.find(x => x.id === 'r1').loops; return { ids: l.map((x: any) => x.id), t: events[d].map((x: any) => x.taskId) }; }, day);
  expect(new Set(r.ids).size).toBe(3);
  expect(r.t[0]).toBe(r.ids[0]); expect(r.t[1]).toBe(r.ids[1]); expect(r.t[0]).not.toBe(r.t[1]);
  expect(e).toEqual([]);
});

test('finishing the block finishes only its step, once; reopening reverses it', async ({ page }) => {
  const day = await setup(page);
  const r = await page.evaluate((d) => {
    const room = rooms.find(x => x.id === 'r1'); const ev = events[d];
    completeEvent(ev[0]); const again = completeEvent(ev[0]);
    const logs = room.log.length;
    const s1 = { l: room.loops.map((x: any) => x.resolved), e: ev.map((x: any) => !!x.done) };
    reopenEvent(ev[0]);
    const s2 = { l: room.loops.map((x: any) => x.resolved), e: ev.map((x: any) => !!x.done), log: room.log.length };
    return { again, logs, s1, s2 };
  }, day);
  expect(r.again).toBe(false); expect(r.logs).toBe(1);
  expect(r.s1.l).toEqual([true, false, false]); expect(r.s1.e).toEqual([true, false]);
  expect(r.s2.l).toEqual([false, false, false]); expect(r.s2.e).toEqual([false, false]); expect(r.s2.log).toBe(2);
});

test('finishing the step checks off its block, and survives reload', async ({ page }) => {
  const day = await setup(page);
  await page.evaluate(() => { const room = rooms.find(x => x.id === 'r1'); completeLoop(room, room.loops[1]); });
  await page.reload(); await page.locator('#nxSplash').waitFor({ state: 'detached', timeout: 8000 });
  const r = await page.evaluate((d) => ({ l: rooms.find(x => x.id === 'r1').loops.map((x: any) => x.resolved), e: events[d].map((x: any) => !!x.done) }), day);
  expect(r.l).toEqual([false, true, false]); expect(r.e).toEqual([false, true]);
});

test('old steps and blocks without ids keep working', async ({ page }) => {
  const r = await page.evaluate(() => {
    const room: any = { id: 'r2', name: 'Old', loops: [{ text: 'x', resolved: false }], log: [], files: [] }; rooms.push(room);
    const ev: any = { name: 'x', anytime: true }; const a = completeEvent(ev);
    const b = completeLoop(room, room.loops[0]);
    return { a, b, done: ev.done, res: room.loops[0].resolved };
  });
  expect(r).toEqual({ a: true, b: true, done: true, res: true });
});
