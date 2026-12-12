// A Node module hook for the server tests: the real handlers run against an in-memory Neon and Blob.
export async function resolve(specifier, context, next) {
  if (specifier === '@neondatabase/serverless') return { url: new URL('./neon.mjs', import.meta.url).href, shortCircuit: true };
  if (specifier === '@vercel/blob') return { url: new URL('./blob.mjs', import.meta.url).href, shortCircuit: true };
  return next(specifier, context);
}
