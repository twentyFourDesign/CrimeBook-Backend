import { NextRequest } from "next/server";
import { getConfirmAccess } from "@/src/lib/auth/confirm-access";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { canSeeExactLocation, publicLocation } from "@/src/lib/geo/privacy";

/** Authenticated read of a report for community feed / confirmations (not limited to reporter). */
type RouteContext = { params: Promise<{ reportId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  const { reportId } = await context.params;

  const report = await prisma.incidentReport.findFirst({
    where: { id: reportId, deletedAt: null },
    select: {
      id: true,
      reporterId: true,
      crimeCategory: true,
      otherCrimeType: true,
      title: true,
      description: true,
      status: true,
      visibility: true,
      isAnonymous: true,
      latitude: true,
      longitude: true,
      locationAddress: true,
      locationLabel: true,
      locationPrecision: true,
      incidentTime: true,
      isHappeningNow: true,
      communityConfirmCount: true,
      isPoliceVerified: true,
      createdAt: true,
    },
  });

  if (!report) {
    return fail("Report not found", 404);
  }

  const myConfirmation = await prisma.reportConfirmation.findUnique({
    where: {
      reportId_userId: {
        reportId,
        userId: user.id,
      },
    },
    select: {
      isConfirmed: true,
      comment: true,
      createdAt: true,
    },
  });

  const confirmAccess = await getConfirmAccess(user);

  const isOwnReport = report.reporterId === user.id;
  const location =
    isOwnReport || canSeeExactLocation(user.role)
      ? {
          latitude: report.latitude,
          longitude: report.longitude,
          locationAddress: report.locationAddress,
          locationLabel: report.locationLabel,
        }
      : publicLocation(report);

  return ok("Report", {
    report: {
      id: report.id,
      isOwnReport,
      crimeCategory: report.crimeCategory,
      otherCrimeType: report.otherCrimeType,
      title: report.title,
      description: report.description,
      status: report.status,
      visibility: report.visibility,
      isAnonymous: report.isAnonymous,
      latitude: location.latitude,
      longitude: location.longitude,
      locationAddress: location.locationAddress,
      locationLabel: location.locationLabel,
      locationPrecision: report.locationPrecision,
      incidentTime: report.incidentTime.toISOString(),
      isHappeningNow: report.isHappeningNow,
      communityConfirmCount: report.communityConfirmCount,
      isPoliceVerified: report.isPoliceVerified,
      createdAt: report.createdAt.toISOString(),
      confirmAccess,
      myConfirmation: myConfirmation
        ? {
            isConfirmed: myConfirmation.isConfirmed,
            comment: myConfirmation.comment,
            createdAt: myConfirmation.createdAt.toISOString(),
          }
        : null,
    },
  });
}
