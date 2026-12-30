import { prisma } from "@/src/lib/prisma";
import { sendSosContactEmail } from "@/src/lib/email/resend";
import { notifyPoliceOfSos, pushToUsers } from "@/src/lib/notifications/push";

/**
 * Fan-out when an SOS starts: push to nearby police, push to trusted contacts
 * who use CrimeBook, and email the rest. Returns how many people/devices were
 * reached, which is stored as `notifiedCount`. Never throws.
 */
export async function dispatchSosAlerts(sos: {
  id: string;
  userId: string;
  latitude: number;
  longitude: number;
}) {
  let reached = 0;

  try {
    reached += await notifyPoliceOfSos(sos);
  } catch (e) {
    console.error("[sos] police notification failed", e);
  }

  try {
    const [owner, contacts] = await Promise.all([
      prisma.user.findUnique({ where: { id: sos.userId }, select: { name: true } }),
      prisma.sosTrustedContact.findMany({ where: { userId: sos.userId } }),
    ]);
    const userName = owner?.name ?? "A CrimeBook user";

    const onApp = contacts.filter((c) => c.contactUserId).map((c) => c.contactUserId as string);
    if (onApp.length) {
      reached += await pushToUsers(onApp, {
        title: `SOS: ${userName} needs help`,
        body: "Open CrimeBook to see their location. If they are in danger, call 112.",
        data: { type: "sos_contact", sosId: sos.id },
        priority: "high",
      });
    }

    const emailOnly = contacts.filter((c) => !c.contactUserId);
    const results = await Promise.allSettled(
      emailOnly.map((c) =>
        sendSosContactEmail({
          to: c.email,
          contactName: c.name,
          userName,
          latitude: sos.latitude,
          longitude: sos.longitude,
        })
      )
    );
    reached += results.filter((r) => r.status === "fulfilled").length;
  } catch (e) {
    console.error("[sos] trusted contact notification failed", e);
  }

  try {
    await prisma.sosAlert.update({
      where: { id: sos.id },
      data: { notifiedCount: { increment: reached } },
    });
  } catch (e) {
    console.error("[sos] notifiedCount update failed", e);
  }

  return reached;
}
