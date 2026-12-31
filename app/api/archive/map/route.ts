import { NextRequest } from "next/server";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { mapArea } from "@/src/lib/research/places";

/**
 * Archive incidents counted per area, for the archive layer of the crime map.
 * One marker per local government area where the source names it, otherwise per
 * state. Kept out of /api/citizen/heatmap and hotspots, which are live reports only.
 */
export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const rows = await prisma.archiveIncident.groupBy({
    by: ["state", "lga"],
    where: { reviewStatus: { not: "REJECTED" } },
    _count: true,
  });

  const areas = new Map<string, NonNullable<ReturnType<typeof mapArea>> & { state: string; count: number }>();
  for (const r of rows) {
    const area = mapArea(r.state, r.lga);
    if (!area) continue;
    const key = `${r.state}/${area.level}/${area.name}`;
    const seen = areas.get(key);
    if (seen) seen.count += r._count;
    else areas.set(key, { ...area, state: r.state, count: r._count });
  }
  const list = [...areas].map(([key, a]) => ({ key, ...a }));
  return ok("Archive map", { total: list.reduce((n, a) => n + a.count, 0), areas: list });
}
