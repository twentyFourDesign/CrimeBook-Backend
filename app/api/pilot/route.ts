import { ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

export const dynamic = "force-dynamic";

/** Open community reporting pilots. Public: taking part needs no account. */
export async function GET() {
  const pilots = await prisma.researchPilot.findMany({
    where: { isOpen: true },
    orderBy: { name: "asc" },
    select: { slug: true, name: true, state: true, lgas: true, consentVersion: true, consentText: true },
  });
  return ok("Open pilots", { pilots });
}
