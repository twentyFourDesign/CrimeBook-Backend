import {
  ArchiveAttributionBasis,
  ArchiveDatePrecision,
  ArchiveEventType,
  ArchivePerpetrator,
  ArchiveSourceType,
  ArchiveTargetType,
} from "@prisma/client";
import { z } from "zod";
import { NIGERIAN_STATES } from "./states";

/**
 * Records must come from original reports. The PhD compares the archive with
 * these datasets, so copying from them would make that comparison circular.
 * Wikipedia is refused because it is not an original report.
 */
const REFUSED_HOSTS = [
  "acleddata.com",
  "ucdp.uu.se",
  "pcr.uu.se",
  "nigeriawatch.org",
  "cfr.org",
  "wikipedia.org",
  "wikipedia.com",
  "wikiwand.com",
];

export function isRefusedSource(url: string) {
  const host = new URL(url).hostname.toLowerCase();
  return REFUSED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

const day = z.iso.date();
const count = z.number().int().min(0).nullable();

const sourceSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).refine((u) => !isRefusedSource(u), "Not an original report"),
  publisher: z.string().min(1),
  title: z.string().min(1).nullable(),
  publishedOn: day.nullable(),
  sourceType: z.enum(ArchiveSourceType),
});

const recordSchema = z
  .object({
    key: z.string().regex(/^[a-z0-9-]+$/),
    startDate: day,
    endDate: day,
    datePrecision: z.enum(ArchiveDatePrecision),
    dateInferred: z.boolean(),
    state: z.enum(NIGERIAN_STATES),
    lga: z.string().min(1).nullable(),
    place: z.string().min(1).nullable(),
    latitude: z.number().min(4).max(14).nullable().default(null),
    longitude: z.number().min(2.5).max(15).nullable().default(null),
    eventType: z.enum(ArchiveEventType),
    targetType: z.enum(ArchiveTargetType),
    perpetrator: z.enum(ArchivePerpetrator),
    attributionBasis: z.enum(ArchiveAttributionBasis),
    deathsMin: count,
    deathsMax: count,
    injuredMin: count,
    injuredMax: count,
    abductedMin: count,
    abductedMax: count,
    summary: z.string().min(1),
    note: z.string().min(1).nullable(),
    sources: z.array(sourceSchema).min(1, "Every record needs a source"),
  })
  .superRefine((r, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (r.endDate < r.startDate) issue("endDate is before startDate");
    if (r.startDate < "2009-01-01") issue("startDate is before 2009");
    if (r.datePrecision === "DAY" && r.startDate !== r.endDate) issue("DAY precision needs equal dates");
    if ((r.latitude === null) !== (r.longitude === null)) issue("Give both coordinates or neither");
    for (const f of ["deaths", "injured", "abducted"] as const) {
      const min = r[`${f}Min`];
      const max = r[`${f}Max`];
      if ((min === null) !== (max === null)) issue(`Give both ${f} figures or neither`);
      if (min !== null && max !== null && max < min) issue(`${f}Max is below ${f}Min`);
    }
    if (["JAS", "ISWAP"].includes(r.perpetrator) && r.startDate < "2016-01-01") {
      issue("JAS and ISWAP are separate only from 2016");
    }
    if (new Set(r.sources.map((s) => s.url)).size !== r.sources.length) issue("Same source listed twice");
  });

export const archiveFileSchema = z
  .object({
    batch: z.object({
      key: z.string().min(1),
      compiledOn: day,
      compiledBy: z.string().min(1),
      method: z.string().min(1),
      excludes: z.string().nullable().default(null),
    }),
    records: z.array(recordSchema).min(1),
  })
  .superRefine((f, ctx) => {
    const seen = new Set<string>();
    f.records.forEach((r, i) => {
      if (seen.has(r.key)) ctx.addIssue({ code: "custom", message: `Duplicate key ${r.key}`, path: ["records", i] });
      seen.add(r.key);
      if (r.endDate > f.batch.compiledOn) {
        ctx.addIssue({ code: "custom", message: "Event is after the compile date", path: ["records", i] });
      }
    });
  });

export type ArchiveFile = z.infer<typeof archiveFileSchema>;
export type ArchiveRecord = ArchiveFile["records"][number];

export function locationPrecision(r: Pick<ArchiveRecord, "place" | "lga">) {
  return r.place ? ("PLACE" as const) : r.lga ? ("LGA" as const) : ("STATE" as const);
}

/** Records that may describe the same event: same state, dates within a day, shared place or LGA. */
export function possibleDuplicates(records: ArchiveRecord[]) {
  const pairs: [string, string][] = [];
  const DAY = 86_400_000;
  for (let i = 0; i < records.length; i++) {
    for (let j = i + 1; j < records.length; j++) {
      const a = records[i];
      const b = records[j];
      if (a.state !== b.state) continue;
      if (Math.abs(Date.parse(a.startDate) - Date.parse(b.startDate)) > DAY) continue;
      const samePlace = a.place && b.place && a.place.toLowerCase() === b.place.toLowerCase();
      const sameLga = a.lga && b.lga && a.lga.toLowerCase() === b.lga.toLowerCase();
      if (samePlace || sameLga) pairs.push([a.key, b.key]);
    }
  }
  return pairs;
}
