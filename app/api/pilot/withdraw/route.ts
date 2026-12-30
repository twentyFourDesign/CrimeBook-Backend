import { NextRequest } from "next/server";
import { z } from "zod";
import { clientIp } from "@/src/lib/auth/rate-limit";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { hashReceipt, pilotRateLimited } from "@/src/lib/research/pilot";

const bodySchema = z.strictObject({ receipt: z.string().min(16).max(40) });

/** Deletes a pilot report. The receipt code is the only proof needed. */
export async function POST(request: NextRequest) {
  if (await pilotRateLimited("withdraw", clientIp(request.headers), 20)) {
    return fail("Too many attempts. Try again later.", 429);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Enter the full code", 400);

  const { count } = await prisma.pilotReport.deleteMany({
    where: { receiptHash: hashReceipt(parsed.data.receipt) },
  });
  if (count === 0) return fail("No report matches that code", 404);
  return ok("Report deleted");
}
