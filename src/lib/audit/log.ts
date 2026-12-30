import type { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { clientIp } from "@/src/lib/auth/rate-limit";
import { prisma } from "@/src/lib/prisma";

/**
 * Writes an audit_logs row for a sensitive action (admin decisions, role
 * changes, police access to reports, SOS handling). Never throws: an audit
 * failure is logged but does not block the action.
 */
export async function audit(params: {
  request?: NextRequest;
  userId: string | null;
  action: string;
  tableName?: string;
  recordId?: string;
  oldValues?: Prisma.InputJsonValue;
  newValues?: Prisma.InputJsonValue;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: params.action,
        tableName: params.tableName,
        recordId: params.recordId,
        oldValues: params.oldValues,
        newValues: params.newValues,
        ipAddress: params.request ? clientIp(params.request.headers) : null,
        userAgent: params.request?.headers.get("user-agent")?.slice(0, 500) ?? null,
      },
    });
  } catch (e) {
    console.error("[audit] write failed", params.action, e);
  }
}
