import { NextRequest } from "next/server";
import { SosStatus, UserRole } from "@prisma/client";
import { audit } from "@/src/lib/audit/log";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  if (user.role !== UserRole.POLICE_OFFICER && user.role !== UserRole.POLICE_COMMAND) {
    return fail("Forbidden", 403);
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit")) || 50));

  const alerts = await prisma.sosAlert.findMany({
    where: { status: SosStatus.ACTIVE },
    // Duress alerts first, newest first within each group.
    orderBy: [{ isDuressActive: "desc" }, { createdAt: "desc" }],
    take: limit,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          citizenProfile: {
            select: { homeAddress: true, homeLatitude: true, homeLongitude: true, occupation: true },
          },
        },
      },
      liveLocationLogs: {
        orderBy: { loggedAt: "desc" },
        take: 1,
      },
      audioChunks: {
        orderBy: { createdAt: "asc" },
        select: { fileUrl: true },
      },
    },
  });

  if (alerts.length) {
    // Personal details of people in an emergency are disclosed to officers: record who saw them.
    await audit({
      request,
      userId: user.id,
      action: "POLICE_VIEWED_ACTIVE_SOS",
      tableName: "sos_alerts",
      newValues: { sosIds: alerts.map((a) => a.id) },
    });
  }

  return ok("Active SOS", {
    alerts: alerts.map((a) => ({
      id: a.id,
      status: a.status,
      latitude: a.latitude,
      longitude: a.longitude,
      isSilent: a.isSilent,
      audioClipUrl: a.audioClipUrl,
      notifiedCount: a.notifiedCount,
      createdAt: a.createdAt.toISOString(),
      isDuressActive: a.isDuressActive,
      duressActivatedAt: a.duressActivatedAt?.toISOString() ?? null,
      liveMediaLinks: a.audioChunks.map((c) => c.fileUrl),
      user: {
        id: a.user.id,
        name: a.user.name,
        phone: a.user.phone,
        email: a.user.email,
        homeAddress: a.user.citizenProfile?.homeAddress ?? null,
        homeLatitude: a.user.citizenProfile?.homeLatitude ?? null,
        homeLongitude: a.user.citizenProfile?.homeLongitude ?? null,
        occupation: a.user.citizenProfile?.occupation ?? null,
      },
      latestLocation: a.liveLocationLogs[0]
        ? {
            latitude: a.liveLocationLogs[0].latitude,
            longitude: a.liveLocationLogs[0].longitude,
            accuracy: a.liveLocationLogs[0].accuracy,
            loggedAt: a.liveLocationLogs[0].loggedAt.toISOString(),
          }
        : null,
    })),
  });
}
