import { NextRequest } from "next/server";
import { SosStatus } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { isOwnMediaUrl, storagePathFromUrl } from "@/src/lib/storage/crime-media";

const schema = z.object({
  chunkUrl: z.string().url().refine(isOwnMediaUrl, "Upload audio via /api/media/upload"),
});

type RouteContext = { params: Promise<{ id: string }> };

/** Attach a recorded audio chunk (already uploaded to folder "sos-audio") to the user's SOS. */
export async function POST(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid body", 400, parsed.error.flatten());

  const path = storagePathFromUrl(parsed.data.chunkUrl);
  if (!path?.startsWith("sos-audio/")) {
    return fail("Audio must be uploaded to the sos-audio folder", 400);
  }

  const { id: sosId } = await context.params;
  const sos = await prisma.sosAlert.findFirst({
    where: { id: sosId, userId: user.id },
    select: { id: true, status: true, isDuressActive: true },
  });
  if (!sos) return fail("SOS not found", 404);

  // Keep accepting audio while a duress alert is live, even though the user's app shows it ended.
  if (sos.status !== SosStatus.ACTIVE && !sos.isDuressActive) {
    return fail("SOS is not active", 400);
  }

  await prisma.sosAudioChunk.create({ data: { sosId, fileUrl: parsed.data.chunkUrl } });
  const totalChunks = await prisma.sosAudioChunk.count({ where: { sosId } });

  return ok("Audio chunk saved", { totalChunks });
}
