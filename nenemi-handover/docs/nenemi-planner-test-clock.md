# Planner cues test fails late in the evening (investigation)

Status: investigated Nov 2026; **no fix applied**. The test is clock-dependent. The product behaviour it trips over is intentional.

## Symptom
`tests/ai-qa-sweep.spec.ts` > "Planner cues: walk-in, intention, pace" (line ~523) fails on both Playwright projects when the machine clock is between 23:00 and 23:59, for example 23:13 UTC. Failing line (~572, after a reload):
`expect(await page.evaluate('[profile.pace, dayPace(today)]')).toEqual(['easy', 'deep'])` receives `['easy', 'easy']`. It passes at other hours, and passes at 23:13 UTC when run with `TZ=America/Los_Angeles` (local time 16:13).

## Cause
`planDay()` in `index.html` (~line 6093) deliberately builds tomorrow instead of cramming today late at night:
`if (dkey(selectedDay) === dkey(today) && new Date().getHours() >= DAY_END - 1) { selectedDay = tomorrow; builtTomorrow = true; }` with `DAY_END = 24`, so from 23:00 local the plan, and any pace said out loud ("deep work day"), is stored under tomorrow's `dayMeta`. After the reload the test asks for `dayPace(today)`, which has no pace for today and falls back to the everyday pace (`easy`). The same shift also moves the day's items to tomorrow. This is documented product behaviour ("late at night, build tomorrow"), not a bug, and it was not changed by the redesign (confirmed: the test fails identically on the commit before the last Porch changes).

## Proposed fix (test only; needs Marcos's go-ahead, no product change)
Freeze the browser's date for this test with Playwright's clock API, before navigation:
`await page.clock.setFixedTime(new Date('2026-06-10T10:00:00'))` (supported by the pinned 1.56.1 and 1.63; it fixes `Date` without faking timers). The assertions about walk-ins, intention and pace then no longer depend on when the suite runs.

Optional follow-up, after review: add one deliberate test that runs the same flow at 23:30 and asserts the plan and pace land on tomorrow, so the late-night rule is covered on purpose instead of by accident. Other tests that read the current hour (the "My day (NOW + done)" view adds a block at `new Date().getHours()`) passed at 23:13 and need no change, but would be safer with the same fixed time.

## Until then
Run the suite before 23:00 local, or with `TZ=America/Los_Angeles` (or any zone where it is earlier), as was done for the Porch regressions.
