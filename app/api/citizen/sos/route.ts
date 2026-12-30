import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { dispatchSosAlerts } from "@/src/lib/sos/alert";
import { isOwnMediaUrl } from "@/src/lib/storage/crime-media";

const postSchema = z.object({
  latitude: z.number().gte(-90).lte(90),
  longitude: z.number().gte(-180).lte(180),
  isSilent: z.boolean().optional(),
  audioClipUrl: z.string().url().refine(isOwnMediaUrl, "Upload audio via /api/media/upload").optional().nullable(),
});

export async function POST(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }

  const parsed = postSchema.safeParse(json);
  if (!parsed.success) {
    return fail("Invalid body", 400, parsed.error.flatten());
  }

  const { latitude, longitude, isSilent, audioClipUrl } = parsed.data;

  try {
    const alert = await prisma.sosAlert.create({
      data: {
        userId: user.id,
        latitude,
        longitude,
        isSilent: isSilent ?? false,
        audioClipUrl: audioClipUrl ?? undefined,
      },
    });

    // Alert police and trusted contacts before answering, so the alert is not
    // lost if the serverless function is frozen after the response.
    const notified = await dispatchSosAlerts({
      id: alert.id,
      userId: user.id,
      latitude,
      longitude,
    });

    return ok("SOS started", {
      sosId: alert.id,
      notifiedCount: notified,
      status: alert.status,
      createdAt: alert.createdAt.toISOString(),
    });
  } catch (e) {
    console.error("[citizen/sos POST]", e);
    return fail("Could not start SOS", 500);
  }
}
