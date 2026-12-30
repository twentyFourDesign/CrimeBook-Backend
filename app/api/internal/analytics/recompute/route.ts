import { NextRequest } from "next/server";
import { runAnalyticsComputation } from "@/src/lib/analytics/compute";
import { safeCompare } from "@/src/lib/auth/hash";
import { fail, ok } from "@/src/lib/http/response";

/**
 * Recomputes hotspots and patterns.
 *  - GET: called by Vercel Cron (see vercel.json) with `Authorization: Bearer $CRON_SECRET`.
 *  - POST: manual trigger with header `x-internal-secret: $INTERNAL_ANALYTICS_SECRET`.
 */
async function run() {
  try {
    const result = await runAnalyticsComputation();
    return ok("Analytics recomputed", result);
  } catch (e) {
    console.error("[internal/analytics/recompute]", e);
    return fail("Recompute failed", 500);
  }
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("Analytics cron not configured", 503);

  const header = request.headers.get("authorization") ?? "";
  if (!safeCompare(header, `Bearer ${secret}`)) return fail("Unauthorized", 401);

  return run();
}

export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_ANALYTICS_SECRET;
  if (!secret) return fail("Analytics recompute not configured", 503);

  const header = request.headers.get("x-internal-secret") ?? "";
  if (!safeCompare(header, secret)) return fail("Unauthorized", 401);

  return run();
}
