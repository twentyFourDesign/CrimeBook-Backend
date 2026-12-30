import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MediaType } from "@prisma/client";
import { env } from "@/src/lib/config/env";

/**
 * Media storage for CrimeBook.
 *
 * The bucket is meant to be PRIVATE. Files are never served by a permanent public
 * URL: every URL that leaves the API is a short-lived signed URL (see
 * `signStoredMediaUrls`, applied to every `ok()` response).
 *
 * Object paths never contain the uploader's user id or original file name, so a
 * media URL on an anonymous report cannot be traced back to the reporter.
 */

let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!client) {
    client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return client;
}

const ALLOWED_PREFIXES = ["image/", "video/", "audio/", "application/pdf"];

export function isAllowedUploadMime(mime: string): boolean {
  const m = mime.toLowerCase();
  return ALLOWED_PREFIXES.some((p) => (p.endsWith("/") ? m.startsWith(p) : m === p));
}

export function guessMediaType(mime: string): MediaType {
  const m = mime.toLowerCase();
  if (m.startsWith("image/")) return MediaType.PHOTO;
  if (m.startsWith("video/")) return MediaType.VIDEO;
  if (m.startsWith("audio/")) return MediaType.AUDIO;
  return MediaType.DOCUMENT;
}

const MAX_BYTES = 25 * 1024 * 1024;

export const UPLOAD_FOLDERS = [
  "reports",
  "verification",
  "avatars",
  "community",
  "sos-audio",
  "evidence",
  "appeals",
] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

/** Folders holding sensitive material get short-lived links; profile/community images longer ones. */
const SHORT_TTL_SECONDS = 60 * 60; // 1 hour
const LONG_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const LONG_TTL_FOLDERS = new Set(["avatars", "community", "appeals"]);

function ttlForPath(path: string) {
  const folder = path.split("/")[0];
  return LONG_TTL_FOLDERS.has(folder) ? LONG_TTL_SECONDS : SHORT_TTL_SECONDS;
}

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/aac": "aac",
  "application/pdf": "pdf",
};

export function extensionFor(mime: string, fileName: string) {
  const known = EXT_BY_MIME[mime.toLowerCase()];
  if (known) return known;
  const fromName = fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  return fromName && fromName.length <= 5 ? fromName : "bin";
}

/** Re-encode still images so EXIF (GPS position, device, capture time) is dropped. */
const STRIPPABLE_IMAGES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

export async function stripImageMetadata(mime: string, body: Buffer): Promise<Buffer> {
  if (!STRIPPABLE_IMAGES.has(mime.toLowerCase())) return body;
  const sharp = (await import("sharp")).default;
  // rotate() bakes the EXIF orientation into the pixels; sharp drops all metadata by default.
  return sharp(body).rotate().toBuffer();
}

export async function uploadToCrimeMediaBucket(params: {
  folder: UploadFolder;
  fileName: string;
  contentType: string;
  body: Buffer;
}): Promise<{ path: string; signedUrl: string; fileSizeBytes: number; mediaType: MediaType }> {
  if (params.body.length > MAX_BYTES) {
    throw new Error("File too large (max 25MB)");
  }
  if (!isAllowedUploadMime(params.contentType)) {
    throw new Error("Unsupported file type");
  }

  let body: Buffer;
  try {
    body = await stripImageMetadata(params.contentType, params.body);
  } catch {
    throw new Error("Could not process image");
  }

  const month = new Date().toISOString().slice(0, 7);
  const path = `${params.folder}/${month}/${randomUUID()}.${extensionFor(params.contentType, params.fileName)}`;

  const supabase = getSupabaseAdmin();
  const bucket = env.SUPABASE_STORAGE_BUCKET;

  const { error } = await supabase.storage.from(bucket).upload(path, body, {
    contentType: params.contentType,
    upsert: false,
  });
  if (error) {
    throw new Error(error.message);
  }

  const { data: signed, error: signError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, ttlForPath(path));
  if (signError || !signed) {
    throw new Error(signError?.message ?? "Could not sign upload URL");
  }

  return {
    path,
    signedUrl: signed.signedUrl,
    fileSizeBytes: body.length,
    mediaType: guessMediaType(params.contentType),
  };
}

// ---------------------------------------------------------------------------
// Signing stored URLs on the way out
// ---------------------------------------------------------------------------

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

let storageUrlPattern: RegExp | null = null;

/** Matches public and signed object URLs of our bucket; group 1 is the object path. */
function getStorageUrlPattern() {
  if (!storageUrlPattern) {
    const base = env.SUPABASE_URL.replace(/\/+$/, "");
    const bucket = env.SUPABASE_STORAGE_BUCKET;
    storageUrlPattern = new RegExp(
      `^${escapeRegExp(base)}/storage/v1/object/(?:public|sign)/${escapeRegExp(bucket)}/([^?#]+)`
    );
  }
  return storageUrlPattern;
}

/** Returns the bucket object path if `value` is a URL pointing into our media bucket. */
export function storagePathFromUrl(value: string): string | null {
  const match = getStorageUrlPattern().exec(value);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function collectStoragePaths(value: unknown, out: Set<string>, depth = 0) {
  if (depth > 20 || value == null) return;
  if (typeof value === "string") {
    const path = storagePathFromUrl(value);
    if (path) out.add(path);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStoragePaths(item, out, depth + 1);
    return;
  }
  if (isPlainObject(value)) {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectStoragePaths(item, out, depth + 1);
    }
  }
}

function replaceStorageUrls(value: unknown, signed: Map<string, string>, depth = 0): unknown {
  if (depth > 20 || value == null) return value;
  if (typeof value === "string") {
    const path = storagePathFromUrl(value);
    if (!path) return value;
    // If signing failed, do not leak a permanent link.
    return signed.get(path) ?? null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceStorageUrls(item, signed, depth + 1));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = replaceStorageUrls(item, signed, depth + 1);
    }
    return out;
  }
  return value;
}

/**
 * Replaces every URL that points into the media bucket (public form, or an old
 * signed link stored in the database) with a fresh short-lived signed URL.
 */
export async function signStoredMediaUrls<T>(data: T): Promise<T> {
  const paths = new Set<string>();
  collectStoragePaths(data, paths);
  if (paths.size === 0) return data;

  const byTtl = new Map<number, string[]>();
  for (const path of paths) {
    const ttl = ttlForPath(path);
    byTtl.set(ttl, [...(byTtl.get(ttl) ?? []), path]);
  }

  const signed = new Map<string, string>();
  const bucket = getSupabaseAdmin().storage.from(env.SUPABASE_STORAGE_BUCKET);
  for (const [ttl, list] of byTtl) {
    const { data: results, error } = await bucket.createSignedUrls(list, ttl);
    if (error || !results) {
      console.error("[storage] createSignedUrls failed", error?.message);
      continue;
    }
    for (const r of results) {
      if (r.path && r.signedUrl && !r.error) signed.set(r.path, r.signedUrl);
    }
  }

  return replaceStorageUrls(data, signed) as T;
}

/**
 * For URLs a client submits (report media, ID documents, evidence, SOS audio):
 * only accept links into our own bucket, so stored data never points at
 * arbitrary third-party hosts.
 */
export function isOwnMediaUrl(value: string) {
  return storagePathFromUrl(value) !== null;
}

/**
 * SHA-256 of a stored file's bytes, for evidence chain of custody. Returns the
 * hash and real size, or null if the file cannot be read.
 */
export async function sha256OfStoredFile(path: string): Promise<{ sha256: string; size: number } | null> {
  const { createHash } = await import("crypto");
  const { data, error } = await getSupabaseAdmin().storage.from(env.SUPABASE_STORAGE_BUCKET).download(path);
  if (error || !data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  return { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length };
}
