import { NextRequest } from "next/server";
import { ReportStatus, type Prisma } from "@prisma/client";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { canSeeExactLocation, publicLocation } from "@/src/lib/geo/privacy";

/** Archive entries that an earlier import stored among live reports. New ones live in archive_incidents. */
const LEGACY_ARCHIVE: Prisma.IncidentReportWhereInput = {
  OR: [
    { status: ReportStatus.ARCHIVED },
    { description: { contains: "Nigeria Crime Archive 2010" } },
  ],
};

const CLOSED = [ReportStatus.RESOLVED, ReportStatus.POLICE_RESOLVED, ReportStatus.REJECTED];

function segmentFilter(segment: string | null): Prisma.IncidentReportWhereInput {
  if (segment === "archive") return LEGACY_ARCHIVE;
  if (segment === "live") return { NOT: LEGACY_ARCHIVE, status: { notIn: CLOSED } };
  if (segment === "verified") return { NOT: LEGACY_ARCHIVE, status: { notIn: CLOSED }, isPoliceVerified: true };
  return {};
}

export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  const reports = await prisma.incidentReport.findMany({
    where: {
      deletedAt: null,
      ...segmentFilter(request.nextUrl.searchParams.get("segment")),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      crimeCategory: true,
      otherCrimeType: true,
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

