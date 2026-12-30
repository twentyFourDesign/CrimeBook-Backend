import { NextRequest } from "next/server";
import { PilotCheckOutcome, PilotCheckStep } from "@prisma/client";
import { z } from "zod";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { requireResearchAdmin } from "@/src/lib/research/admin";
import { todayInLagos } from "@/src/lib/research/pilot";

const bodySchema = z.strictObject({
  step: z.enum(PilotCheckStep),
  outcome: z.enum(PilotCheckOutcome),
  archiveKey: z.string().min(1).nullable().default(null),
});

/**
 * Saves one verification step and works out the report's status. A failed
 * check means not verified; the partner's confirmation means verified. No
 * media match is not a failure: events the media missed are the point.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireResearchAdmin(request);
  if (response) return response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail("Not found", 404);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Validation failed", 400);
  const { step, outcome, archiveKey } = parsed.data;

  if (archiveKey && step !== "MEDIA_MATCH") return fail("Only a media match names an archive record", 400);
  if (archiveKey && !(await prisma.archiveIncident.findUnique({ where: { key: archiveKey }, select: { id: true } }))) {
    return fail("No archive record has that key", 400);
  }
  if (!(await prisma.pilotReport.findUnique({ where: { id }, select: { id: true } }))) return fail("Not found", 404);

  const checkedOn = todayInLagos();
  const status = await prisma.$transaction(async (tx) => {
    await tx.pilotCheck.upsert({
      where: { reportId_step: { reportId: id, step } },
      create: { reportId: id, step, outcome, archiveKey, checkedOn },
      update: { outcome, archiveKey, checkedOn },
    });
    const checks = await tx.pilotCheck.findMany({ where: { reportId: id } });
    const failed = checks.some((c) => c.step !== "MEDIA_MATCH" && c.outcome === "FAIL");
    const confirmed = checks.some((c) => c.step === "PARTNER_CONFIRMATION" && c.outcome === "PASS");
    const next = failed ? "NOT_VERIFIED" : confirmed ? "VERIFIED" : "RECEIVED";
    await tx.pilotReport.update({ where: { id }, data: { status: next } });
    return next;
  });
  return ok("Saved", { status });
}
