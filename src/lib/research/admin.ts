import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { requireRole, requireUser } from "@/src/lib/auth/guard";
import { fail } from "@/src/lib/http/response";

/** Research data is for system admins only. Police roles are refused. */
export async function requireResearchAdmin(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return { response: fail(error ?? "Unauthorized", 401), user: null };
  if (!requireRole(user, [UserRole.SYSTEM_ADMIN])) return { response: fail("Forbidden", 403), user: null };
  return { response: null, user };
}
