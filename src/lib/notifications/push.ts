import { UserRole } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import { distanceKm } from "@/src/lib/geo/distance";

/**
 * Push delivery through the Expo Push API. The mobile app registers Expo push
 * tokens (POST /api/users/me/device-token), so no Firebase Admin key is needed
 * on the server. Set EXPO_ACCESS_TOKEN if "enhanced push security" is enabled
 * for the Expo project.
 */

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100;

export type PushMessage = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** Android channel registered by the app */
  channelId?: string;
  priority?: "default" | "high";
};

function isExpoToken(token: string) {
  return /^Expo(nent)?PushToken\[.+\]$/.test(token);
}

/** Sends one message to many tokens. Returns how many tokens Expo accepted. */
export async function sendPush(tokens: string[], message: PushMessage): Promise<number> {
  const valid = [...new Set(tokens.filter(isExpoToken))];
  if (valid.length === 0) return 0;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (process.env.EXPO_ACCESS_TOKEN) {
    headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  }

  let accepted = 0;
  const invalidTokens: string[] = [];

  for (let i = 0; i < valid.length; i += CHUNK) {
    const batch = valid.slice(i, i + CHUNK);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(
          batch.map((to) => ({
            to,
            title: message.title,
            body: message.body,
            data: message.data ?? {},
            sound: "default",
            priority: message.priority ?? "high",
            channelId: message.channelId ?? "crimebook_alerts",
          }))
        ),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: { status: string; details?: { error?: string } }[];
      } | null;
      json?.data?.forEach((ticket, idx) => {
        if (ticket.status === "ok") accepted += 1;
        else if (ticket.details?.error === "DeviceNotRegistered") invalidTokens.push(batch[idx]);
      });
    } catch (e) {
      console.error("[push] Expo send failed", e);
    }
  }

  if (invalidTokens.length) {
    await prisma.deviceToken
      .updateMany({ where: { token: { in: invalidTokens } }, data: { isActive: false } })
      .catch(() => undefined);
  }

  return accepted;
}

export async function pushToUsers(userIds: string[], message: PushMessage) {
  if (userIds.length === 0) return 0;
  const tokens = await prisma.deviceToken.findMany({
    where: { userId: { in: userIds }, isActive: true },
    select: { token: true },
  });
  return sendPush(
    tokens.map((t) => t.token),
    message
  );
}

/** Officers within this distance of an SOS are alerted; officers with no known location are always included. */
const SOS_OFFICER_RADIUS_KM = Number(process.env.SOS_OFFICER_RADIUS_KM ?? 25);

/**
 * Alerts police about an SOS. Returns the number of devices reached.
 * Officers without a recent location are included so an SOS is never dropped
 * just because no officer has shared a position.
 */
export async function notifyPoliceOfSos(sos: {
  id: string;
  latitude: number;
  longitude: number;
  isDuress?: boolean;
}) {
  const officers = await prisma.user.findMany({
    where: {
      role: { in: [UserRole.POLICE_OFFICER, UserRole.POLICE_COMMAND] },
      status: "ACTIVE",
      deletedAt: null,
    },
    select: {
      id: true,
      officerProfile: { select: { currentLatitude: true, currentLongitude: true } },
    },
  });

  const targets = officers
    .filter((o) => {
      const lat = o.officerProfile?.currentLatitude;
      const lng = o.officerProfile?.currentLongitude;
      if (lat == null || lng == null) return true;
      return distanceKm(sos.latitude, sos.longitude, lat, lng) <= SOS_OFFICER_RADIUS_KM;
    })
    .map((o) => o.id);

  return pushToUsers(targets, {
    title: sos.isDuress ? "DURESS SOS: person may be under threat" : "SOS alert nearby",
    body: sos.isDuress
      ? "A citizen entered their duress PIN. Treat as active and respond discreetly."
      : "A citizen has triggered an SOS. Open CrimeBook for their live location.",
    data: { type: sos.isDuress ? "sos_duress" : "sos", sosId: sos.id },
    priority: "high",
  });
}
