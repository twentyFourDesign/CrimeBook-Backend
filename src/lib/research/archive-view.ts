import type { Prisma } from "@prisma/client";
import { mapArea } from "./places";

export const ARCHIVE_INCLUDE = {
  sources: true,
  batch: { select: { compiledOn: true } },
} satisfies Prisma.ArchiveIncidentInclude;

type Row = Prisma.ArchiveIncidentGetPayload<{ include: typeof ARCHIVE_INCLUDE }>;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

/** An archive incident as a read-only report, credited to the archive and never to a person. */
export function archiveReport(r: Row) {
  const area = mapArea(r.state, r.lga);
  return {
    id: r.id,
    reference: r.key,
    title: `${sentence(r.eventType)}: ${r.place ?? r.lga ?? r.state}`,
    reportedBy: "CrimeBook Archive",
    startDate: iso(r.startDate),
    endDate: iso(r.endDate),
    datePrecision: r.datePrecision,
    state: r.state,
    lga: r.lga,
    place: r.place,
    mapLevel: area?.level ?? null,
    eventType: r.eventType,
    targetType: r.targetType,
    perpetrator: r.perpetrator,
    attributionBasis: r.attributionBasis,
    deathsMin: r.deathsMin,
    deathsMax: r.deathsMax,
    injuredMin: r.injuredMin,
    injuredMax: r.injuredMax,
    abductedMin: r.abductedMin,
    abductedMax: r.abductedMax,
    summary: r.summary,
    note: r.note,
    reviewStatus: r.reviewStatus,
    compiledOn: iso(r.batch.compiledOn),
    sources: r.sources.map((s) => ({
      url: s.url,
      publisher: s.publisher,
      title: s.title,
      publishedOn: s.publishedOn ? iso(s.publishedOn) : null,
    })),
  };
}
