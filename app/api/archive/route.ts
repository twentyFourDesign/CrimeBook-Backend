import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { ARCHIVE_INCLUDE, archiveReport } from "@/src/lib/research/archive-view";
import { NIGERIAN_STATES } from "@/src/lib/research/states";

const querySchema = z.object({
  state: z.enum(NIGERIAN_STATES).optional(),
  lga: z.string().max(60).optional(), // "none" = records whose source names no LGA
  year: z.coerce.number().int().min(2009).max(2100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

/** Sourced historical incidents, newest first, each with its links. */
export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return fail("Invalid query", 400, z.flattenError(parsed.error));
  const { state, lga, year, page, pageSize } = parsed.data;

  const where = {
    reviewStatus: { not: "REJECTED" as const },
    ...(state ? { state } : {}),
    ...(lga ? { lga: lga === "none" ? null : lga } : {}),
    ...(year ? { startDate: { gte: new Date(`${year}-01-01`), lt: new Date(`${year + 1}-01-01`) } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.archiveIncident.findMany({
      where,
      orderBy: [{ startDate: "desc" }, { key: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: ARCHIVE_INCLUDE,
    }),
    prisma.archiveIncident.count({ where }),
  ]);

  return ok("Archive", {
    total,
    page,
    totalPages: Math.ceil(total / pageSize) || 1,
    incidents: rows.map(archiveReport),
  });
}
