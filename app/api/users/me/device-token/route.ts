import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

const postSchema = z.object({
  token: z.string().min(10).max(300),
  platform: z.enum(["ios", "android", "web"]),
});

const deleteSchema = z.object({
  token: z.string().min(10).max(300),
});

/** Register (or move to this user) an Expo push token for the signed-in device. */
export async function POST(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid body", 400, parsed.error.flatten());

  const { token, platform } = parsed.data;

  // A device that signs in as another user takes its token with it.
  await prisma.deviceToken.upsert({
    where: { token },
    create: { token, platform, userId: user.id, isActive: true },
    update: { platform, userId: user.id, isActive: true },
  });

  return ok("Device registered", { registered: true });
}

/** Stop pushes to this device (e.g. on sign-out). */
export async function DELETE(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid body", 400, parsed.error.flatten());

  const result = await prisma.deviceToken.updateMany({
    where: { token: parsed.data.token, userId: user.id },
    data: { isActive: false },
  });

  return ok("Device deactivated", { deactivated: result.count > 0 });
}
