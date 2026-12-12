// An in-memory stand-in for @vercel/blob (list, del, put) on globalThis.__fakeBlobs.
const blobs = (globalThis.__fakeBlobs ||= []);
export async function list({ prefix }) { return { blobs: blobs.filter(b => b.pathname.startsWith(prefix)), hasMore: false }; }
export async function del(urls) { for (const u of [].concat(urls)) { const i = blobs.findIndex(b => b.url === u); if (i >= 0) blobs.splice(i, 1); } }
export async function put(pathname) { const b = { pathname, url: 'https://blob.example/' + pathname }; blobs.push(b); return b; }
