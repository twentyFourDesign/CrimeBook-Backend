import { NextRequest } from "next/server";
import { audit } from "@/src/lib/audit/log";
import { fail } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { requireResearchAdmin } from "@/src/lib/research/admin";
import { csvCell } from "@/src/lib/research/csv";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * CSV downloads for analysis: ?set=pilot or ?set=archive. The pilot file has
 * no ids or receipt hashes; rows are numbered afresh in each export.
 */
export async function GET(request: NextRequest) {
  const { response, user } = await requireResearchAdmin(request);
  if (response) return response;
  const set = request.nextUrl.searchParams.get("set");

  let rows: (string | number | null)[][];
  if (set === "pilot") {
    const reports = await prisma.pilotReport.findMany({
      orderBy: [{ eventDate: "asc" }, { id: "asc" }],
      include: { checks: true, pilot: { select: { slug: true } } },
    });
    rows = [
      ["row", "pilot", "event_date", "received_on", "event_type", "target_type", "reporter_role", "lga",
        "cell_latitude", "cell_longitude", "status", "completeness", "duplicate", "partner_confirmation",
        "media_match", "archive_key"],
      ...reports.map((r, i) => {
        const check = (s: string) => r.checks.find((c) => c.step === s);
        return [i + 1, r.pilot.slug, iso(r.eventDate), iso(r.receivedOn), r.eventType, r.targetType,
          r.reporterRole, r.lga, r.cellLatitude, r.cellLongitude, r.status,
          check("COMPLETENESS")?.outcome ?? null, check("DUPLICATE")?.outcome ?? null,
          check("PARTNER_CONFIRMATION")?.outcome ?? null, check("MEDIA_MATCH")?.outcome ?? null,
          check("MEDIA_MATCH")?.archiveKey ?? null];
      }),
    ];
  } else if (set === "archive") {
    const incidents = await prisma.archiveIncident.findMany({
      where: { reviewStatus: { not: "REJECTED" } },
      orderBy: [{ startDate: "asc" }, { key: "asc" }],
      include: { sources: true, batch: true },
    });
    rows = [
      ["key", "start_date", "end_date", "date_precision", "date_inferred", "state", "lga", "place", "latitude",
        "longitude", "location_precision", "event_type", "target_type", "perpetrator", "attribution_basis",
        "deaths_min", "deaths_max", "injured_min", "injured_max", "abducted_min", "abducted_max", "summary",
        "note", "review_status", "batch", "compiled_on", "source_urls"],
      ...incidents.map((r) => [r.key, iso(r.startDate), iso(r.endDate), r.datePrecision, String(r.dateInferred),
        r.state, r.lga, r.place, r.latitude, r.longitude, r.locationPrecision, r.eventType, r.targetType,
        r.perpetrator, r.attributionBasis, r.deathsMin, r.deathsMax, r.injuredMin, r.injuredMax, r.abductedMin,
        r.abductedMax, r.summary, r.note, r.reviewStatus, r.batch.key, iso(r.batch.compiledOn),
        r.sources.map((s) => s.url).join(" ")]),
    ];
  } else {
    return fail("Choose set=pilot or set=archive", 400);
  }

  await audit({ request, userId: user.id, action: "RESEARCH_EXPORT", newValues: { set, rows: rows.length - 1 } });
  return new Response(rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="crimebook-${set}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
