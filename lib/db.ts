import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "@/db/schema";

export type Db = DrizzleD1Database<typeof schema>;

/**
 * The D1 binding is only reachable through the Cloudflare request context, so
 * this must be called inside a request — never at module scope.
 */
export async function getDb(): Promise<Db> {
  const { env } = await getCloudflareContext({ async: true });
  return drizzle(env.DB, { schema });
}
