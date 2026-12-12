import { NextRequest } from "next/server";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

type RouteContext = { params: Promise<{ contactId: string }> };

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const { contactId } = await context.params;
  const result = await prisma.sosTrustedContact.deleteMany({
    where: { id: contactId, userId: user.id },
  });

  if (result.count === 0) return fail("Contact not found", 404);
  return ok("Trusted contact removed", { removed: true });
}
