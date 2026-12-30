import { NextRequest } from "next/server";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { canSeeExactLocation, publicLocation } from "@/src/lib/geo/privacy";

export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  const reports = await prisma.incidentReport.findMany({
    where: {
      deletedAt: null,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      crimeCategory: true,
      title: true,
      status: true,
      description: true,
      createdAt: true,
      locationAddress: true,
      locationLabel: true,
      latitude: true,
      longitude: true,
      communityConfirmCount: true,
      isPoliceVerified: true,
      credibilityScore: true,
      reporterId: true,
    },
  });

  return ok("Feed reports", {
    reports: reports.map(({ reporterId, ...r }) => ({
      ...r,
      // Other people's reports get blurred coordinates (and no address for sensitive crimes).
      ...(canSeeExactLocation(user.role) || reporterId === user.id ? {} : publicLocation(r)),
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

