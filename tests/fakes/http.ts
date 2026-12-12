// Fake Vercel-style request/response objects for calling the real handlers directly.
export function mkReq(method: string, o: { headers?: Record<string, string>; query?: Record<string, string>; body?: any } = {}): any {
  return { method, headers: Object.fromEntries(Object.entries(o.headers || {}).map(([k, v]) => [k.toLowerCase(), v])), query: o.query || {}, body: o.body };
}
export function mkRes() {
  const r: any = { statusCode: 200, headers: {} as Record<string, string>, body: undefined as any, ended: false };
  r.setHeader = (k: string, v: string) => { r.headers[k.toLowerCase()] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: any) => { r.body = b; r.ended = true; return r; };
  r.send = (b: any) => { r.body = b; r.ended = true; return r; };
  r.end = () => { r.ended = true; return r; };
  return r;
}
// Everything logged while a test runs, so a test can prove a secret never reached the logs.
export function captureLogs() {
  const lines: string[] = []; const o = { log: console.log, error: console.error, warn: console.warn };
  for (const k of ['log', 'error', 'warn'] as const) (console as any)[k] = (...a: any[]) => { lines.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); };
  return { lines, restore() { console.log = o.log; console.error = o.error; console.warn = o.warn; } };
}
