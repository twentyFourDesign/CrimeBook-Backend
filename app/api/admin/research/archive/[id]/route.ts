import { NextRequest } from "next/server";
import { z } from "zod";
import { audit } from "@/src/lib/audit/log";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { requireResearchAdmin } from "@/src/lib/research/admin";

const bodySchema = z.strictObject({ reviewStatus: z.enum(["CONFIRMED", "REJECTED", "UNREVIEWED"]) });

/** Records that a person has compared an archive record with its sources. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response, user } = await requireResearchAdmin(request);
  if (response) return response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail("Not found", 404);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Validation failed", 400);

  const { reviewStatus } = parsed.data;
  const { count } = await prisma.archiveIncident.updateMany({
    where: { id },
    data: { reviewStatus, reviewedAt: reviewStatus === "UNREVIEWED" ? null : new Date() },
  });
  if (count === 0) return fail("Not found", 404);
  await audit({ request, userId: user.id, action: "ARCHIVE_REVIEW", tableName: "archive_incidents", recordId: id, newValues: { reviewStatus } });
  return ok("Saved");
}
