import { NextRequest } from "next/server";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const setting = await prisma.sosPinSetting.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  return ok("SOS PIN status", { pinsConfigured: Boolean(setting) });
}
