import { createHash, createHmac, randomBytes } from "crypto";
import { env } from "@/src/lib/config/env";
import { prisma } from "@/src/lib/prisma";
import { isRateLimited } from "@/src/lib/auth/rate-limit";

/** About 5.5 km. The app snaps to the same grid before sending. */
export const PILOT_CELL_DEGREES = 0.05;

/** Centre of the grid cell that contains the point. */
export function toCell(lat: number, lng: number) {
  const centre = (v: number) =>
    Number((Math.floor(v / PILOT_CELL_DEGREES + 1e-9) * PILOT_CELL_DEGREES + PILOT_CELL_DEGREES / 2).toFixed(3));
  return { cellLatitude: centre(lat), cellLongitude: centre(lng) };
}

/** Today's date in Nigeria (UTC+1 all year), as midnight UTC for a DATE column. */
export function todayInLagos() {
  return new Date(`${new Date(Date.now() + 3_600_000).toISOString().slice(0, 10)}T00:00:00Z`);
}

const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

/** Shown to the reporter once. Only its hash is stored. */
export function newReceipt() {
  let code = "";
  while (code.length < 16) {
    for (const b of randomBytes(24)) {
      if (b < 240 && code.length < 16) code += ALPHABET[b % 30];
    }
  }
  return code.replace(/(.{4})(?=.)/g, "$1-");
}

export function hashReceipt(receipt: string) {
  return createHash("sha256").update(receipt.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
}

/**
 * Rate limit without keeping the caller's IP: the key is a keyed hash that
 * changes daily, and expired pilot counters are deleted on every call.
 */
export async function pilotRateLimited(action: string, ip: string, max: number) {
  const day = new Date().toISOString().slice(0, 10);
  const tag = createHmac("sha256", env.JWT_ACCESS_SECRET).update(`pilot|${day}|${ip}`).digest("hex").slice(0, 32);
  await prisma.rateLimitBucket.deleteMany({
    where: { key: { startsWith: "pilot:" }, resetAt: { lt: new Date() } },
  });
  return isRateLimited(`pilot:${action}:${tag}`, max, 60 * 60 * 1000);
}
