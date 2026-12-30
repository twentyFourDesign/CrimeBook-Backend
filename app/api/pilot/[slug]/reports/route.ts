import { NextRequest } from "next/server";
import { ArchiveEventType, ArchiveTargetType, PilotReporterRole } from "@prisma/client";
import { z } from "zod";
import { clientIp } from "@/src/lib/auth/rate-limit";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";
import { hashReceipt, newReceipt, pilotRateLimited, toCell, todayInLagos } from "@/src/lib/research/pilot";

/** strictObject: a client that sends a name, phone, text or device field is refused. */
const bodySchema = z.strictObject({
  consent: z.literal(true),
  consentVersion: z.string().min(1),
  eventDate: z.iso.date(),
  eventType: z.enum(ArchiveEventType),
  targetType: z.enum(ArchiveTargetType),
  reporterRole: z.enum(PilotReporterRole),
  lga: z.string().min(1).max(100),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

/**
 * Anonymous pilot report. Takes no access token, stores no user, IP or exact
 * position, and does not log the request body.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (await pilotRateLimited("report", clientIp(request.headers), 10)) {
    return fail("Too many reports. Try again later.", 429);
  }

  const pilot = await prisma.researchPilot.findUnique({ where: { slug } });
  if (!pilot || !pilot.isOpen) return fail("This pilot is not open", 404);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Validation failed", 400, z.flattenError(parsed.error));
  const d = parsed.data;

  if (d.consentVersion !== pilot.consentVersion) {
    return fail("The consent text has changed. Please read it again.", 409);
  }
  if (!pilot.lgas.includes(d.lga)) return fail("That area is not part of the pilot", 400);
  const receivedOn = todayInLagos();
  const eventDate = new Date(d.eventDate);
  if (eventDate > receivedOn) return fail("The date is in the future", 400);

  if ((d.latitude === undefined) !== (d.longitude === undefined)) {
    return fail("Give both coordinates or neither", 400);
  }
  let cell: ReturnType<typeof toCell> | null = null;
  if (d.latitude !== undefined && d.longitude !== undefined) {
    if (
      d.latitude < pilot.south || d.latitude > pilot.north ||
      d.longitude < pilot.west || d.longitude > pilot.east
    ) {
      return fail("That location is outside the pilot area", 400);
    }
    cell = toCell(d.latitude, d.longitude);
  }

  const receipt = newReceipt();
  await prisma.pilotReport.create({
    data: {
      pilotId: pilot.id,
      receiptHash: hashReceipt(receipt),
      consentVersion: pilot.consentVersion,
      receivedOn,
      eventDate,
      eventType: d.eventType,
      targetType: d.targetType,
      reporterRole: d.reporterRole,
      lga: d.lga,
      ...cell,
    },
    select: { id: true },
  });
  return ok("Report received", { receipt }, 201);
}
