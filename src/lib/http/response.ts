import { NextResponse } from "next/server";
import { signStoredMediaUrls } from "@/src/lib/storage/crime-media";

/**
 * Success response. Any media-bucket URL inside `data` is swapped for a fresh
 * short-lived signed URL, so stored files are never exposed by a permanent link.
 */
export async function ok<T>(message: string, data?: T, status = 200) {
  let payload = data;
  try {
    payload = data === undefined ? data : await signStoredMediaUrls(data);
  } catch (e) {
    console.error("[response] media URL signing failed", e);
    return fail("Could not prepare media links", 500);
  }
  return NextResponse.json(
    {
      success: true,
      message,
      data: payload,
    },
    { status }
  );
}

export function fail(message: string, status = 400, errors?: unknown) {
  return NextResponse.json(
    {
      success: false,
      message,
      errors,
    },
    { status }
  );
}
