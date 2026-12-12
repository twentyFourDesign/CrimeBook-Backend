import { NextRequest } from "next/server";
import { CrimeCategory, MediaType, ReportStatus, ReportVisibility } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { approximate, NO_LOCATION_PRECISION } from "@/src/lib/geo/privacy";
import { isOwnMediaUrl } from "@/src/lib/storage/crime-media";
import { fail, ok } from "@/src/lib/http/response";
import { awardPoints } from "@/src/lib/gamification/award";
import { prisma } from "@/src/lib/prisma";

const slugToCategory: Record<string, CrimeCategory> = {
  theft: CrimeCategory.ROBBERY,
  assault: CrimeCategory.ASSAULT,
  vehicle: CrimeCategory.TRAFFIC_CRIME,
  arson: CrimeCategory.OTHER,
  vandalism: CrimeCategory.VANDALISM,
  disturbance: CrimeCategory.SUSPICIOUS_ACTIVITY,
};

const reportMediaItemSchema = z.object({
  fileUrl: z.string().url().refine(isOwnMediaUrl, "Upload files via /api/media/upload"),
  fileName: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(200),
  fileSizeBytes: z.number().int().min(0).max(50_000_000),
  mediaType: z.nativeEnum(MediaType),
});

const bodySchema = z.object({
  crimeSlug: z.enum(["theft", "assault", "vehicle", "arson", "vandalism", "disturbance"]),
  description: z.string().min(1).max(20000),
  title: z.string().max(500).optional(),
  locationText: z.string().max(2000).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  incidentTime: z.coerce.date(),
  isHappeningNow: z.boolean().optional(),
  isAnonymous: z.boolean().optional(),
  /** Populated after uploading files to Supabase `crime-media` via POST /api/media/upload */
  media: z.array(reportMediaItemSchema).max(12).optional(),
  authenticityAnalysis: z.any().optional(),
});

/** Default map pin (Lagos) if client sends no coords — location still stored as text. */
const DEFAULT_LAT = 6.5244;
const DEFAULT_LNG = 3.3792;

export async function POST(request: NextRequest) {
  // requireUser also rejects suspended and deactivated accounts.
  const { error: authError, user: authUser } = await requireUser(request);
  if (authError || !authUser) {
    return fail(authError ?? "Unauthorized", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { id: true, trustScore: true, role: true },
  });
  if (!user) {
    return fail("User not found", 404);
  }

  const privacy = await prisma.privacySettings.findUnique({
    where: { userId: user.id },
  });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return fail("Validation failed", 400, parsed.error.flatten());
  }

  const data = parsed.data;
  const crimeCategory = slugToCategory[data.crimeSlug];
  if (!crimeCategory) {
    return fail("Invalid crime type", 400);
  }

  const hasCoords = data.latitude != null && data.longitude != null;
  let lat = hasCoords ? (data.latitude as number) : DEFAULT_LAT;
  let lng = hasCoords ? (data.longitude as number) : DEFAULT_LNG;

  const isAnonymous = data.isAnonymous ?? privacy?.defaultAnonymousReporting ?? false;

  const reporterId = isAnonymous ? null : user.id;
  const visibility = isAnonymous ? ReportVisibility.ANONYMOUS : ReportVisibility.IDENTIFIED;

  // "none": no coordinates were sent. The placeholder pin is kept off maps and analytics.
  let locationPrecision: "exact" | "approximate" | typeof NO_LOCATION_PRECISION = hasCoords
    ? "exact"
    : NO_LOCATION_PRECISION;
  if (hasCoords && privacy?.locationPrecision === "approximate") {
    // Honour the reporter's privacy setting: store only a ~110 m position.
    ({ latitude: lat, longitude: lng } = approximate(lat, lng));
    locationPrecision = "approximate";
  }

  let credibilityScore = 50;
  if (data.media?.length) credibilityScore += 20;
  if (user.role === "VERIFIED_COMMUNITY_MEMBER" || user.role === "POLICE_OFFICER" || user.role === "POLICE_COMMAND") {
    credibilityScore += 15;
  }
  if (!data.title || !data.locationText || data.description.length < 20) {
    credibilityScore -= 20;
  }

  // Check for other reports nearby in the last 24h
  const nearbyReports = !hasCoords ? 0 : await prisma.incidentReport.count({
    where: {
      locationPrecision: { not: NO_LOCATION_PRECISION },
      latitude: { gte: lat - 0.01, lte: lat + 0.01 },
      longitude: { gte: lng - 0.01, lte: lng + 0.01 },
      incidentTime: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    }
  });
  if (nearbyReports > 0) {
    credibilityScore += 20;
  }

  const report = await prisma.$transaction(async (tx) => {
    const created = await tx.incidentReport.create({
      data: {
        ...(reporterId ? { reporter: { connect: { id: reporterId } } } : {}),
        crimeCategory,
        title: data.title ?? null,
        description: data.description,
        status: ReportStatus.SUBMITTED,
        visibility,
        isAnonymous,
        latitude: lat,
        longitude: lng,
        locationAddress: data.locationText ?? null,
        locationLabel: data.locationText ?? null,
        locationPrecision,
        incidentTime: data.incidentTime,
        isHappeningNow: data.isHappeningNow ?? false,
        reporterTrustScore: isAnonymous ? null : user.trustScore,
        credibilityScore,
        authenticityAnalysis: data.authenticityAnalysis ?? null,
      },
    });

    if (data.media?.length) {
      await tx.reportMedia.createMany({
        data: data.media.map((m) => ({
          reportId: created.id,
          mediaType: m.mediaType,
          fileUrl: m.fileUrl,
          fileName: m.fileName,
          fileSizeBytes: m.fileSizeBytes,
          mimeType: m.mimeType,
        })),
      });
    }

    return created;
  });

  let newBadge: object | null | undefined = null;

  // Anonymous reports earn no points or badges. A reward row written at the same
  // moment as an anonymous report would let anyone with database access link the
  // report back to the reporter.
  if (!isAnonymous) {
    const { awardBadgeIfEligible } = await import("@/src/lib/gamification/badges");
    const badgeRes = await awardBadgeIfEligible(user.id, "SUBMITTED_1_REPORT");
    if (badgeRes.awarded && "badge" in badgeRes) {
      newBadge = badgeRes.badge;
    }

    const priorCount = await prisma.incidentReport.count({
      where: { reporterId: user.id, deletedAt: null, id: { not: report.id } },
    });
    if (priorCount === 0) {
      await awardPoints({
        userId: user.id,
        points: 10,
        reason: "First incident report",
        referenceId: `first_report:${user.id}`,
      });
    }
  }

  const y = new Date().getFullYear();
  const short = report.id.replace(/-/g, "").slice(0, 6).toUpperCase();
  const displayCaseId = `CB-${y}-${short}`;

  return ok("Report submitted", {
    report: {
      id: report.id,
      displayCaseId,
      status: report.status,
    },
    newBadge,
  });
}
