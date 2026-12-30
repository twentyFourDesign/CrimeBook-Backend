import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { audit } from "@/src/lib/audit/log";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

/** Past and current SOS alerts that have audio recordings, for review by police. */
export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  if (user.role !== UserRole.POLICE_OFFICER && user.role !== UserRole.POLICE_COMMAND) {
    return fail("Forbidden", 403);
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 50));

  const alerts = await prisma.sosAlert.findMany({
    where: {
      OR: [{ audioChunks: { some: {} } }, { audioClipUrl: { not: null } }],
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      user: { select: { id: true, name: true, phone: true, email: true } },
      liveLocationLogs: { orderBy: { loggedAt: "desc" }, take: 1 },
      audioChunks: { orderBy: { createdAt: "asc" }, select: { fileUrl: true } },
    },
  });

  await audit({
    request,
    userId: user.id,
    action: "POLICE_VIEWED_SOS_RECORDINGS",
    tableName: "sos_alerts",
    newValues: { sosIds: alerts.map((a) => a.id) },
  });

  return ok("SOS recordings", {
    alerts: alerts.map((a) => ({
      id: a.id,
      status: a.status,
      isDuressActive: a.isDuressActive,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      resolvedAt: a.resolvedAt?.toISOString() ?? null,
      latitude: a.latitude,
      longitude: a.longitude,
      audioClipUrl: a.audioClipUrl,
      liveMediaLinks: a.audioChunks.map((c) => c.fileUrl),
      user: a.user,
      latestLocation: a.liveLocationLogs[0]
        ? {
            latitude: a.liveLocationLogs[0].latitude,
            longitude: a.liveLocationLogs[0].longitude,
            loggedAt: a.liveLocationLogs[0].loggedAt.toISOString(),
          }
        : null,
    })),
  });
}
