import { prisma } from "@/src/lib/prisma";

/**
 * Fixed-window rate limiter backed by Postgres (`rate_limit_buckets`), so the
 * count is shared across all serverless instances. In-memory counters do not
 * work on Vercel because every instance keeps its own map.
 *
 * Returns true when the caller has gone over `max` hits in the current window.
 * If the database call fails, the request is allowed (fail open) and logged.
 */
export async function isRateLimited(key: string, max: number, windowMs: number) {
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO rate_limit_buckets (key, count, reset_at)
      VALUES (${key}, 1, now() + (${windowMs}::int * interval '1 millisecond'))
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limit_buckets.reset_at < now() THEN 1 ELSE rate_limit_buckets.count + 1 END,
        reset_at = CASE WHEN rate_limit_buckets.reset_at < now()
          THEN now() + (${windowMs}::int * interval '1 millisecond')
          ELSE rate_limit_buckets.reset_at END
      RETURNING count
    `;
    return (rows[0]?.count ?? 0) > max;
  } catch (e) {
    console.error("[rate-limit] check failed", e);
    return false;
  }
}

/** Client IP as set by Vercel's edge (first entry of x-forwarded-for). */
export function clientIp(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
