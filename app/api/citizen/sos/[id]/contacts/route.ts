import { NextRequest } from "next/server";
import { SosStatus } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { sendSosContactEmail } from "@/src/lib/email/resend";

const postSchema = z.object({
  contacts: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        phone: z.string().min(5).max(40),
        email: z.string().email().optional().nullable(),
      })
    )
    .min(1)
    .max(20),
});

type RouteContext = { params: Promise<{ id: string }> };

/** Attach emergency contacts to an active SOS. Contacts with an email are emailed now; phone-only contacts are stored (no SMS provider yet). */
export async function POST(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  const { id: sosId } = await context.params;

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

  const sos = await prisma.sosAlert.findFirst({
    where: { id: sosId, userId: user.id },
    select: {
      id: true,
      status: true,
      notifiedCount: true,
      latitude: true,
      longitude: true,
      user: { select: { name: true } },
    },
  });

  if (!sos) {
    return fail("SOS not found", 404);
  }

  if (sos.status !== SosStatus.ACTIVE) {
    return fail("SOS is not active", 400);
  }

  const rows = await Promise.all(
    parsed.data.contacts.map(async (c) => {
      const email = c.email?.trim() || undefined;
      let notifiedAt: Date | undefined;
      if (email) {
        try {
          await sendSosContactEmail({
            to: email,
            contactName: c.name.trim(),
            userName: sos.user.name,
            latitude: sos.latitude,
            longitude: sos.longitude,
          });
          notifiedAt = new Date();
        } catch (e) {
          console.error("[sos contacts] email failed", e);
        }
      }
      return prisma.sosEmergencyContact.create({
        data: {
          userId: user.id,
          sosId,
          name: c.name.trim(),
          phone: c.phone.trim(),
          email,
          notifiedAt,
        },
      });
    })
  );

  const newlyNotified = rows.filter((r) => r.notifiedAt).length;
  if (newlyNotified) {
    await prisma.sosAlert.update({
      where: { id: sosId },
      data: { notifiedCount: { increment: newlyNotified } },
    });
  }

  return ok("Contacts attached", {
    contactIds: rows.map((r) => r.id),
    notifiedCount: sos.notifiedCount + newlyNotified,
  });
}
