/**
 * The Cloudflare Workers types make `Response.json()` return `unknown` rather
 * than `any`, so every call site has to say what it expects. This keeps that
 * declaration in one place instead of scattering casts through the components.
 */
export async function readJson<T>(
  res: Response,
): Promise<T & { ok: boolean; error?: string }> {
  return (await res.json()) as T & { ok: boolean; error?: string };
}
