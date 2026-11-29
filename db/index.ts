import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDb() {
  if (!env.DB) {
    throw new Error(
      "Legacy Cloudflare D1 binding `DB` is unavailable. The active Next.js application uses Supabase."
    );
  }

  return drizzle(env.DB, { schema });
}
