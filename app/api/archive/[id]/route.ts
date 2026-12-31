import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { ARCHIVE_INCLUDE, archiveReport } from "@/src/lib/research/archive-view";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const { id } = await params;
  const row = z.uuid().safeParse(id).success
    ? await prisma.archiveIncident.findFirst({
        where: { id, reviewStatus: { not: "REJECTED" } },
        include: ARCHIVE_INCLUDE,
      })
    : null;
  if (!row) return fail("Archive report not found", 404);
  return ok("Archive report", { report: archiveReport(row) });
}
