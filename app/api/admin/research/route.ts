import { NextRequest } from "next/server";
import { ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { requireResearchAdmin } from "@/src/lib/research/admin";

/** Archive coverage, records waiting for review, and pilot reports. */
export async function GET(request: NextRequest) {
  const { response } = await requireResearchAdmin(request);
  if (response) return response;

  const [coverage, reference, unreviewed, review, pilots, reports] = await Promise.all([
    prisma.$queryRaw<{ state: string; year: number; count: number }[]>`
      SELECT state, extract(year FROM start_date)::int AS year, count(*)::int AS count
      FROM archive_incidents WHERE review_status <> 'REJECTED'
      GROUP BY 1, 2 ORDER BY 1, 2`,
    prisma.$queryRaw<{ dataset: string; version: string; count: number }[]>`
      SELECT dataset, dataset_version AS version, count(*)::int AS count
      FROM reference_events GROUP BY 1, 2 ORDER BY 1, 2`,
    prisma.archiveIncident.count({ where: { reviewStatus: "UNREVIEWED" } }),
    prisma.archiveIncident.findMany({
      where: { reviewStatus: "UNREVIEWED" },
      orderBy: { startDate: "asc" },
      take: 25,
      include: { sources: { select: { url: true, publisher: true } } },
    }),
    prisma.researchPilot.findMany({
      select: { slug: true, name: true, state: true, isOpen: true, _count: { select: { reports: true } } },
    }),
    prisma.pilotReport.findMany({
      orderBy: [{ receivedOn: "desc" }, { id: "asc" }],
      take: 100,
      select: {
        id: true, receivedOn: true, eventDate: true, eventType: true, targetType: true,
        reporterRole: true, lga: true, cellLatitude: true, cellLongitude: true, status: true,
        checks: { select: { step: true, outcome: true, archiveKey: true } },
      },
    }),
  ]);
  return ok("Research data", { coverage, reference, unreviewed, review, pilots, reports });
}
