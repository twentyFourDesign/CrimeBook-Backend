import { NextRequest } from "next/server";
import { VoteType } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

const postSchema = z.object({
  /** null removes the user's vote */
  voteType: z.nativeEnum(VoteType).nullable(),
});

type RouteContext = { params: Promise<{ reportId: string }> };

async function voteSummary(reportId: string, userId: string) {
  const [grouped, mine] = await Promise.all([
    prisma.reportVote.groupBy({
      by: ["voteType"],
      where: { reportId },
      _count: { _all: true },
    }),
    prisma.reportVote.findUnique({
      where: { reportId_userId: { reportId, userId } },
      select: { voteType: true },
    }),
  ]);
  const counts = { UPVOTE: 0, DOWNVOTE: 0 };
  for (const g of grouped) counts[g.voteType] = g._count._all;
  return { counts, myVote: mine?.voteType ?? null };
}

async function reportExists(reportId: string) {
  const report = await prisma.incidentReport.findFirst({
    where: { id: reportId, deletedAt: null },
    select: { id: true },
  });
  return Boolean(report);
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const { reportId } = await context.params;
  if (!(await reportExists(reportId))) return fail("Report not found", 404);

  return ok("Votes", await voteSummary(reportId, user.id));
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid body", 400, parsed.error.flatten());

  const { reportId } = await context.params;
  if (!(await reportExists(reportId))) return fail("Report not found", 404);

  const { voteType } = parsed.data;
  if (voteType === null) {
    await prisma.reportVote.deleteMany({ where: { reportId, userId: user.id } });
  } else {
    await prisma.reportVote.upsert({
      where: { reportId_userId: { reportId, userId: user.id } },
      create: { reportId, userId: user.id, voteType },
      update: { voteType },
    });
  }

  return ok("Vote saved", await voteSummary(reportId, user.id));
}
