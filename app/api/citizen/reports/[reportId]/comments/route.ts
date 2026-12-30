import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { isRateLimited } from "@/src/lib/auth/rate-limit";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

const postSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(1000),
});

type RouteContext = { params: Promise<{ reportId: string }> };

type CommentRow = {
  id: string;
  content: string;
  createdAt: Date;
  user: { id: string; name: string; avatarUrl: string | null };
};

function toItem(c: CommentRow) {
  return {
    id: c.id,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    user: {
      id: c.user.id,
      // First name only, like confirmations: comments are visible to every member.
      name: c.user.name.split(/\s+/)[0] || "Member",
      avatarUrl: c.user.avatarUrl,
    },
  };
}

const userSelect = { select: { id: true, name: true, avatarUrl: true } } as const;

export async function GET(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const { reportId } = await context.params;
  const { searchParams } = new URL(request.url);
  const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit")) || 100));

  const report = await prisma.incidentReport.findFirst({
    where: { id: reportId, deletedAt: null },
    select: { id: true },
  });
  if (!report) return fail("Report not found", 404);

  const rows = await prisma.reportComment.findMany({
    where: { reportId, deletedAt: null },
    orderBy: { createdAt: "asc" },
    take: limit,
    include: { user: userSelect },
  });

  return ok("Comments", { items: rows.map(toItem) });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  if (await isRateLimited(`comment:${user.id}`, 20, 10 * 60 * 1000)) {
    return fail("You are commenting too fast. Try again shortly.", 429);
  }

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid comment", 400, parsed.error.flatten());
  }

  const { reportId } = await context.params;
  const report = await prisma.incidentReport.findFirst({
    where: { id: reportId, deletedAt: null },
    select: { id: true },
  });
  if (!report) return fail("Report not found", 404);

  const comment = await prisma.reportComment.create({
    data: { reportId, userId: user.id, content: parsed.data.content },
    include: { user: userSelect },
  });

  return ok("Comment posted", { comment: toItem(comment) }, 201);
}
