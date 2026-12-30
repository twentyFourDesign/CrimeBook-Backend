import { NextRequest } from "next/server";
import { requireUser } from "@/src/lib/auth/guard";
import { isRateLimited } from "@/src/lib/auth/rate-limit";
import { fail, ok } from "@/src/lib/http/response";
import {
  UPLOAD_FOLDERS,
  uploadToCrimeMediaBucket,
  type UploadFolder,
} from "@/src/lib/storage/crime-media";

const FOLDERS = new Set<string>(UPLOAD_FOLDERS);

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) {
    return fail(error ?? "Unauthorized", 401);
  }

  if (await isRateLimited(`upload:${user.id}`, 60, 10 * 60 * 1000)) {
    return fail("Too many uploads. Try again shortly.", 429);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Invalid form data", 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return fail("Missing file field", 400);
  }

  const folderRaw = String(form.get("folder") ?? "reports");
  if (!FOLDERS.has(folderRaw)) {
    return fail(`Invalid folder (use ${UPLOAD_FOLDERS.join(", ")})`, 400);
  }
  const folder = folderRaw as UploadFolder;

  const name = file.name || "upload.bin";
  const mime = file.type || "application/octet-stream";
  const buf = Buffer.from(await file.arrayBuffer());

  try {
    const uploaded = await uploadToCrimeMediaBucket({
      folder,
      fileName: name,
      contentType: mime,
      body: buf,
    });

    // `url` is a short-lived signed link. Send it back unchanged when attaching the
    // file to a report or profile; the API re-signs it whenever it is read.
    return ok("Uploaded", {
      url: uploaded.signedUrl,
      path: uploaded.path,
      fileName: name,
      mimeType: mime,
      fileSizeBytes: uploaded.fileSizeBytes,
      mediaType: uploaded.mediaType,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Upload failed";
    return fail(msg, 400);
  }
}
