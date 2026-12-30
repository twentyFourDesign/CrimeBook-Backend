/**
 * Loads Nigerian events from the UCDP Georeferenced Event Dataset (CC BY 4.0)
 * into reference_events, for comparison with the archive.
 *
 * Download the CSV from https://ucdp.uu.se/downloads/ and unzip it, then:
 *   npx tsx scripts/import-ucdp.ts GEDEvent_v26_1.csv 26.1            # count only
 *   npx tsx scripts/import-ucdp.ts GEDEvent_v26_1.csv 26.1 --apply    # write
 */
import "dotenv/config";
import { readFileSync } from "fs";
import { parseCsv } from "../src/lib/research/csv";

const REQUIRED = [
  "id", "country", "date_start", "date_end", "date_prec", "where_prec", "where_coordinates",
  "adm_1", "adm_2", "latitude", "longitude", "side_a", "side_b", "low", "best", "high",
];

async function main() {
  const [file, version] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!file || !version) throw new Error("Usage: import-ucdp.ts <csv> <version> [--apply]");

  const [header, ...lines] = parseCsv(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`Columns missing from the file: ${missing.join(", ")}`);
  const col = (row: string[], name: string) => row[header.indexOf(name)]?.trim() || null;
  const num = (row: string[], name: string) => {
    const v = col(row, name);
    if (v === null) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`Event ${col(row, "id")}: ${name} is not a number`);
    return n;
  };
  const date = (row: string[], name: string) => {
    const d = new Date(`${(col(row, name) ?? "").slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) throw new Error(`Event ${col(row, "id")}: bad ${name}`);
    return d;
  };

  const data = lines
    .filter((r) => col(r, "country") === "Nigeria")
    .map((r) => ({
      dataset: "UCDP_GED",
      datasetVersion: version,
      datasetEventId: col(r, "id")!,
      licence: "CC BY 4.0",
      startDate: date(r, "date_start"),
      endDate: date(r, "date_end"),
      datePrecision: num(r, "date_prec"),
      state: col(r, "adm_1")?.replace(/ state$/i, "") ?? null,
      lga: col(r, "adm_2"),
      place: col(r, "where_coordinates"),
      latitude: num(r, "latitude"),
      longitude: num(r, "longitude"),
      wherePrecision: num(r, "where_prec"),
      sideA: col(r, "side_a"),
      sideB: col(r, "side_b"),
      deathsLow: num(r, "low"),
      deathsBest: num(r, "best"),
      deathsHigh: num(r, "high"),
    }));
  console.log(`${data.length} Nigerian events found.`);
  if (!process.argv.includes("--apply")) return console.log("Count only. Add --apply to write.");

  const { prisma } = await import("../src/lib/prisma");
  let n = 0;
  for (let i = 0; i < data.length; i += 1000) {
    n += (await prisma.referenceEvent.createMany({ data: data.slice(i, i + 1000), skipDuplicates: true })).count;
  }
  console.log(`Wrote ${n} new events.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
