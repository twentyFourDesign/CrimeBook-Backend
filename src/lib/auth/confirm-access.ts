import { UserRole, VerificationStatus } from "@prisma/client";
import { requireRole } from "@/src/lib/auth/guard";
import { prisma } from "@/src/lib/prisma";

/** Whether someone may confirm or dispute other people's reports, and if not, how far their ID check has got. */
export type ConfirmAccess = "allowed" | "not_verified" | "in_review" | "rejected";

export const CONFIRM_DENIED_MESSAGE: Record<Exclude<ConfirmAccess, "allowed">, string> = {
  not_verified: "Only verified citizens can confirm or dispute reports. Verify your ID from your profile.",
  in_review: "We are still checking your ID. You can confirm or dispute reports once it is approved.",
  rejected: "Your ID was not approved, so you can't confirm or dispute reports yet. Send it again from your profile.",
};

/** The role is the source of truth: an admin approving the ID is what grants it. */
export async function getConfirmAccess(user: { id: string; role: UserRole }): Promise<ConfirmAccess> {
  if (requireRole(user, [UserRole.VERIFIED_COMMUNITY_MEMBER])) return "allowed";

  const check = await prisma.communityVerification.findUnique({
    where: { userId: user.id },
    select: { verificationStatus: true },
  });
  if (check?.verificationStatus === VerificationStatus.PENDING) return "in_review";
  if (check?.verificationStatus === VerificationStatus.REJECTED) return "rejected";
  return "not_verified";
}
