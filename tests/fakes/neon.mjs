// An in-memory stand-in for @neondatabase/serverless: just the statements the handlers use. State lives on globalThis.__fakeDb so tests can inspect it.
const db = (globalThis.__fakeDb ||= { codes: new Map(), states: new Map(), fail: false, queries: 0 });
const norm = s => s.replace(/\s+/g, ' ').trim().toLowerCase();
export function neon() {
  return async function sql(strings, ...v) {
    if (db.fail) throw new Error('fake database is down');
    db.queries++;
    const t = norm(strings.reduce((a, s, i) => a + (i ? '$' + i : '') + s, ''));
    if (t.startsWith('create table')) return [];
    let m;
    if ((m = /^select state_key from nenemi_codes where code_hash = \$1$/.exec(t))) { const r = db.codes.get(v[0]); return r ? [{ state_key: r }] : []; }
    if (/^insert into nenemi_codes \(code_hash, state_key\) values \(\$1, \$2\) on conflict \(code_hash\) do nothing returning state_key$/.test(t)) { if (db.codes.has(v[0])) return []; db.codes.set(v[0], v[1]); return [{ state_key: v[1] }]; }
    if (/^select 1 as x from nenemi_state where device_id = \$1$/.test(t)) return db.states.has(v[0]) ? [{ x: 1 }] : [];
    if (/^delete from nenemi_state where device_id = \$1$/.test(t)) { db.states.delete(v[0]); return []; }
    if (/^delete from nenemi_codes where state_key = \$1$/.test(t)) { for (const [h, k] of db.codes) if (k === v[0]) db.codes.delete(h); return []; }
    if (/^select data, updated_at from nenemi_state where device_id = \$1$/.test(t)) { const r = db.states.get(v[0]); return r ? [{ data: r.data, updated_at: r.updated_at }] : []; }
    if (/^select data from nenemi_state where device_id = \$1$/.test(t)) { const r = db.states.get(v[0]); return r ? [{ data: r.data }] : []; }
    if (/^insert into nenemi_state \(device_id, data, updated_at\) values \(\$1, \$2::jsonb, now\(\)\) on conflict \(device_id\) do update set data = excluded.data, updated_at = now\(\)$/.test(t)) { db.states.set(v[0], { data: JSON.parse(v[1]), updated_at: new Date().toISOString() }); return []; }
    throw new Error('fake neon: unhandled statement: ' + t.slice(0, 120));
  };
}
