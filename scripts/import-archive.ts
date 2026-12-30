/**
 * Loads a sourced incident file into the research archive.
 *
 *   npx tsx scripts/import-archive.ts data/archive/<file>.json            # check only, no database
 *   npx tsx scripts/import-archive.ts data/archive/<file>.json --apply    # write
 *
 * Safe to re-run: records are matched by key. A record a person has already
 * confirmed or rejected is left alone.
 */
import "dotenv/config";
import { readFileSync } from "fs";
import {
  archiveFileSchema,
  locationPrecision,
  possibleDuplicates,
} from "../src/lib/research/archive-file";
import { mapArea } from "../src/lib/research/places";

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Give the path of an archive file");

  const parsed = archiveFileSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    for (const i of parsed.error.issues) console.error(`${i.path.join(".")}: ${i.message}`);
    throw new Error(`${parsed.error.issues.length} problem(s); nothing was written`);
  }
  const { batch, records } = parsed.data;

  for (const [a, b] of possibleDuplicates(records)) console.warn(`Possible duplicate: ${a} / ${b}`);
  for (const r of records) {
    if (r.lga && mapArea(r.state, r.lga)?.level !== "LGA")
      console.warn(`${r.key}: no map position for ${r.lga}, so the map will show it under ${r.state}`);
  }
  console.log(`${records.length} records are valid.`);
  if (!process.argv.includes("--apply")) {
    console.log("Check only. Add --apply to write.");
    return;
  }

  const { prisma } = await import("../src/lib/prisma");
  const compiledOn = new Date(batch.compiledOn);
  let written = 0;
  let kept = 0;
  await prisma.$transaction(
    async (tx) => {
      const fields = { compiledOn, compiledBy: batch.compiledBy, method: batch.method, excludes: batch.excludes };
      const b = await tx.archiveBatch.upsert({
        where: { key: batch.key },
        create: { key: batch.key, ...fields },
        update: fields,
      });
      for (const r of records) {
        const { sources, key, startDate, endDate, ...rest } = r;
        const existing = await tx.archiveIncident.findUnique({ where: { key }, select: { reviewStatus: true } });
        if (existing && existing.reviewStatus !== "UNREVIEWED") {
          kept++;
          continue;
        }
        const data = {
          ...rest,
          batchId: b.id,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          locationPrecision: locationPrecision(r),
        };
        const row = await tx.archiveIncident.upsert({ where: { key }, create: { key, ...data }, update: data });
        await tx.archiveSource.deleteMany({ where: { incidentId: row.id } });
        await tx.archiveSource.createMany({
          data: sources.map((s) => ({
            ...s,
            incidentId: row.id,
            publishedOn: s.publishedOn ? new Date(s.publishedOn) : null,
            accessedOn: compiledOn,
          })),
        });
        written++;
      }
    },
    { timeout: 120_000 }
  );
  console.log(`Wrote ${written} records. Left ${kept} reviewed records unchanged.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
