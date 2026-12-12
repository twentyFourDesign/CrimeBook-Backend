import { NextRequest } from "next/server";
import { SosStatus } from "@prisma/client";
import { z } from "zod";
import { audit } from "@/src/lib/audit/log";
import { requireUser } from "@/src/lib/auth/guard";
import { verifyPassword } from "@/src/lib/auth/hash";
import { fail, ok } from "@/src/lib/http/response";
import { notifyPoliceOfSos } from "@/src/lib/notifications/push";
import { prisma } from "@/src/lib/prisma";

/**
 * Two ways to end an SOS:
 *  - { status }            when the user has no PINs configured
 *  - { pin, intent }       when PINs are configured (required then)
 *
 * If the duress PIN is entered, the response looks exactly like a normal
 * cancellation, but the alert stays ACTIVE, is flagged as duress, and police
 * are alerted again.
 */
const statusSchema = z.object({
  status: z.enum(["CANCELLED", "RESPONDED"]),
});

const pinSchema = z.object({
  pin: z.string().regex(/^\d{4,6}$/),
  intent: z.enum(["cancel", "safe"]),
});

const MAX_FAILED_PIN_ATTEMPTS = 5;

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  const { id } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }

  const sos = await prisma.sosAlert.findFirst({
    where: { id, userId: user.id },
    select: { id: true, status: true, isDuressActive: true, latitude: true, longitude: true },
  });

  if (!sos) {
    return fail("SOS not found", 404);
  }

  // A duress-flagged alert already looks closed to the user; answer the same way.
  if (sos.isDuressActive) {
    return ok("SOS updated", {
      sosId: sos.id,
      status: SosStatus.CANCELLED,
      resolvedAt: new Date().toISOString(),
      isDuress: false,
    });
  }

  if (sos.status !== SosStatus.ACTIVE) {
    return fail("SOS is no longer active", 400);
  }

  const pinSetting = await prisma.sosPinSetting.findUnique({ where: { userId: user.id } });

  let next: SosStatus;

  const pinParsed = pinSchema.safeParse(json);
  if (pinParsed.success) {
    if (!pinSetting) {
      return fail("No SOS PINs are set up", 400);
    }
    if (pinSetting.failedAttempts >= MAX_FAILED_PIN_ATTEMPTS) {
      return fail("Too many incorrect PIN attempts. The SOS stays active.", 429);
    }

    const { pin, intent } = pinParsed.data;
    const [isCancelPin, isDuressPin] = await Promise.all([
      verifyPassword(pin, pinSetting.cancelPinHash),
      verifyPassword(pin, pinSetting.duressPinHash),
    ]);

    if (isDuressPin) {
      const now = new Date();
      await prisma.sosAlert.update({
        where: { id: sos.id },
        data: { isDuressActive: true, duressActivatedAt: now, isSilent: true },
      });
      await prisma.sosPinSetting.update({
        where: { userId: user.id },
        data: { failedAttempts: 0 },
      });
      await audit({ request, userId: user.id, action: "SOS_DURESS", tableName: "sos_alerts", recordId: sos.id });
      await notifyPoliceOfSos({ id: sos.id, latitude: sos.latitude, longitude: sos.longitude, isDuress: true });

      // Indistinguishable from a real cancellation.
      return ok("SOS updated", {
        sosId: sos.id,
        status: intent === "safe" ? SosStatus.RESPONDED : SosStatus.CANCELLED,
        resolvedAt: now.toISOString(),
        isDuress: false,
      });
    }

    if (!isCancelPin) {
      await prisma.sosPinSetting.update({
        where: { userId: user.id },
        data: { failedAttempts: { increment: 1 } },
      });
      return fail("Incorrect PIN", 400);
    }

    await prisma.sosPinSetting.update({ where: { userId: user.id }, data: { failedAttempts: 0 } });
    next = intent === "safe" ? SosStatus.RESPONDED : SosStatus.CANCELLED;
  } else {
    const statusParsed = statusSchema.safeParse(json);
    if (!statusParsed.success) {
      return fail("Invalid body", 400, statusParsed.error.flatten());
    }
    if (pinSetting) {
      return fail("Enter your PIN to end this SOS", 400);
    }
    next = statusParsed.data.status === "CANCELLED" ? SosStatus.CANCELLED : SosStatus.RESPONDED;
  }

  const updated = await prisma.sosAlert.update({
    where: { id },
    data: {
      status: next,
      resolvedAt: new Date(),
      resolvedById: next === SosStatus.RESPONDED ? user.id : null,
    },
  });

  await audit({
    request,
    userId: user.id,
    action: next === SosStatus.CANCELLED ? "SOS_CANCELLED" : "SOS_MARKED_SAFE",
    tableName: "sos_alerts",
    recordId: id,
  });

  return ok("SOS updated", {
    sosId: updated.id,
    status: updated.status,
    resolvedAt: updated.resolvedAt?.toISOString() ?? null,
    isDuress: false,
  });
}
