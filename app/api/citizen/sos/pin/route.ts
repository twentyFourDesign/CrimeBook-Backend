import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { hashPassword } from "@/src/lib/auth/hash";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

const pin = z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits");

const schema = z
  .object({ cancellationPin: pin, duressPin: pin })
  .refine((v) => v.cancellationPin !== v.duressPin, {
    message: "Cancellation and duress PINs must be different",
    path: ["duressPin"],
  });

/** Set or replace the user's SOS cancellation PIN and duress PIN (stored as bcrypt hashes). */
export async function POST(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid PINs", 400, parsed.error.flatten());
  }

  const [cancelPinHash, duressPinHash] = await Promise.all([
    hashPassword(parsed.data.cancellationPin),
    hashPassword(parsed.data.duressPin),
  ]);

  await prisma.sosPinSetting.upsert({
    where: { userId: user.id },
    create: { userId: user.id, cancelPinHash, duressPinHash },
    update: { cancelPinHash, duressPinHash, failedAttempts: 0 },
  });

  return ok("SOS PINs saved", { updated: true });
}
