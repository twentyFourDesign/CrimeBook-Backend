/**
 * One-off migration: moves files uploaded before the privacy fix to the new
 * path scheme and strips photo metadata.
 *
 * Old paths look like `reports/<userId>/<uuid>-<original name>`: the user id
 * links anonymous reports to their reporter, and the file name may contain
 * personal details. New paths are `<folder>/<YYYY-MM>/<uuid>.<ext>`.
 *
 * For every database column that stores a media URL, each old file is
 * downloaded, re-encoded without EXIF (JPEG/PNG/WebP), uploaded to a new path,
 * and the row is pointed at it. Old files are deleted only with --delete-old,
 * after every row has been updated.
 *
 *   npx tsx scripts/migrate-media-paths.ts              # dry run: counts only
 *   npx tsx scripts/migrate-media-paths.ts --apply      # copy files, update rows
 *   npx tsx scripts/migrate-media-paths.ts --apply --delete-old
 *
 * Safe to re-run: rows already on the new scheme are skipped.
 * Take a database backup first (Supabase: Database > Backups).
 */
import "dotenv/config";
import { randomUUID } from "crypto";
import { env } from "../src/lib/config/env";
import { prisma } from "../src/lib/prisma";
import {
  extensionFor,
  getSupabaseAdmin,
  storagePathFromUrl,
  stripImageMetadata,
} from "../src/lib/storage/crime-media";

const APPLY = process.argv.includes("--apply");
const DELETE_OLD = process.argv.includes("--delete-old");

const NEW_PATH = /^[a-z-]+\/\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]+$/;

type Column = {
  label: string;
  rows: () => Promise<{ id: string; url: string | null; createdAt: Date }[]>;
  update: (id: string, url: string) => Promise<unknown>;
};

const columns: Column[] = [
  {
    label: "report_media.file_url",
    rows: async () =>
      (await prisma.reportMedia.findMany({ select: { id: true, fileUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.fileUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.reportMedia.update({ where: { id }, data: { fileUrl: url } }),
  },
  {
    label: "report_media.thumbnail_url",
    rows: async () =>
      (await prisma.reportMedia.findMany({ select: { id: true, thumbnailUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.thumbnailUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.reportMedia.update({ where: { id }, data: { thumbnailUrl: url } }),
  },
  {
    label: "community_verifications.id_document_url",
    rows: async () =>
      (
        await prisma.communityVerification.findMany({ select: { id: true, idDocumentUrl: true, submittedAt: true } })
      ).map((r) => ({ id: r.id, url: r.idDocumentUrl, createdAt: r.submittedAt })),
    update: (id, url) => prisma.communityVerification.update({ where: { id }, data: { idDocumentUrl: url } }),
  },
  {
    label: "police_officer_applications.id_document_url",
    rows: async () =>
      (
        await prisma.policeOfficerApplication.findMany({ select: { id: true, idDocumentUrl: true, submittedAt: true } })
      ).map((r) => ({ id: r.id, url: r.idDocumentUrl, createdAt: r.submittedAt })),
    update: (id, url) => prisma.policeOfficerApplication.update({ where: { id }, data: { idDocumentUrl: url } }),
  },
  {
    label: "users.avatar_url",
    rows: async () =>
      (await prisma.user.findMany({ select: { id: true, avatarUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.avatarUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.user.update({ where: { id }, data: { avatarUrl: url } }),
  },
  {
    label: "evidence.file_url",
    rows: async () =>
      (await prisma.evidence.findMany({ select: { id: true, fileUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.fileUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.evidence.update({ where: { id }, data: { fileUrl: url } }),
  },
  {
    label: "suspects.photo_url",
    rows: async () =>
      (await prisma.suspect.findMany({ select: { id: true, photoUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.photoUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.suspect.update({ where: { id }, data: { photoUrl: url } }),
  },
  {
    label: "public_appeals.image_url",
    rows: async () =>
      (await prisma.publicAppeal.findMany({ select: { id: true, imageUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.imageUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.publicAppeal.update({ where: { id }, data: { imageUrl: url } }),
  },
  {
    label: "sos_alerts.audio_clip_url",
    rows: async () =>
      (await prisma.sosAlert.findMany({ select: { id: true, audioClipUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.audioClipUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.sosAlert.update({ where: { id }, data: { audioClipUrl: url } }),
  },
  {
    label: "community_groups.avatar_url",
    rows: async () =>
      (await prisma.communityGroup.findMany({ select: { id: true, avatarUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.avatarUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.communityGroup.update({ where: { id }, data: { avatarUrl: url } }),
  },
  {
    label: "community_posts.image_url",
    rows: async () =>
      (await prisma.communityPost.findMany({ select: { id: true, imageUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.imageUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.communityPost.update({ where: { id }, data: { imageUrl: url } }),
  },
  {
    label: "community_post_media.file_url",
    rows: async () =>
      (await prisma.communityPostMedia.findMany({ select: { id: true, fileUrl: true, createdAt: true } })).map((r) => ({
        id: r.id,
        url: r.fileUrl,
        createdAt: r.createdAt,
      })),
    update: (id, url) => prisma.communityPostMedia.update({ where: { id }, data: { fileUrl: url } }),
  },
  {
    label: "missing_person_reports.photo_url",
    rows: async () =>
      (await prisma.missingPersonReport.findMany({ select: { id: true, photoUrl: true, createdAt: true } })).map(
        (r) => ({ id: r.id, url: r.photoUrl, createdAt: r.createdAt })
      ),
    update: (id, url) => prisma.missingPersonReport.update({ where: { id }, data: { photoUrl: url } }),
  },
];

function publicFormUrl(path: string) {
  const base = env.SUPABASE_URL.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${env.SUPABASE_STORAGE_BUCKET}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

async function main() {
  const bucket = getSupabaseAdmin().storage.from(env.SUPABASE_STORAGE_BUCKET);

  // old path -> new path, so a file referenced by several rows is copied once
  const moved = new Map<string, string>();
  const failed = new Set<string>();
  let rowsToUpdate = 0;
  let rowsUpdated = 0;

  console.log(APPLY ? "APPLY mode: files will be copied and rows updated." : "DRY RUN: nothing will change.");

  for (const column of columns) {
    let pending = 0;
    let done = 0;
    for (const row of await column.rows()) {
      if (!row.url) continue;
      const oldPath = storagePathFromUrl(row.url);
      if (!oldPath || NEW_PATH.test(oldPath)) continue;
      pending += 1;
      rowsToUpdate += 1;
      if (!APPLY || failed.has(oldPath)) continue;

      let newPath = moved.get(oldPath);
      if (!newPath) {
        const { data: blob, error } = await bucket.download(oldPath);
        if (error || !blob) {
          console.error(`  ! could not download a file for ${column.label} row ${row.id}: ${error?.message}`);
          failed.add(oldPath);
          continue;
        }
        const mime = blob.type || "application/octet-stream";
        let body: Buffer = Buffer.from(await blob.arrayBuffer());
        try {
          body = await stripImageMetadata(mime, body);
        } catch {
          console.error(`  ! could not strip metadata for ${column.label} row ${row.id}; skipped`);
          failed.add(oldPath);
          continue;
        }
        const folder = oldPath.split("/")[0] || "misc";
        const month = row.createdAt.toISOString().slice(0, 7);
        newPath = `${folder}/${month}/${randomUUID()}.${extensionFor(mime, oldPath)}`;
        const { error: upErr } = await bucket.upload(newPath, body, { contentType: mime, upsert: false });
        if (upErr) {
          console.error(`  ! upload failed for ${column.label} row ${row.id}: ${upErr.message}`);
          failed.add(oldPath);
          continue;
        }
        moved.set(oldPath, newPath);
      }

      await column.update(row.id, publicFormUrl(newPath));
      done += 1;
      rowsUpdated += 1;
    }
    if (pending) console.log(`${column.label}: ${pending} row(s) on old paths${APPLY ? `, ${done} updated` : ""}`);
  }

  console.log(
    `\nRows on old paths: ${rowsToUpdate}. ${APPLY ? `Updated: ${rowsUpdated}. Files copied: ${moved.size}. Failed files: ${failed.size}.` : "Run with --apply to migrate."}`
  );

  if (APPLY && DELETE_OLD) {
    if (failed.size) {
      console.log("Not deleting old files because some files failed. Fix those and re-run.");
    } else if (moved.size) {
      const oldPaths = [...moved.keys()];
      for (let i = 0; i < oldPaths.length; i += 100) {
        const { error } = await bucket.remove(oldPaths.slice(i, i + 100));
        if (error) console.error(`  ! delete failed: ${error.message}`);
      }
      console.log(`Deleted ${oldPaths.length} old file(s).`);
    }
  } else if (APPLY && moved.size) {
    console.log("Old files kept. Check the app, then re-run with --apply --delete-old to remove them.");
  }

  console.log(
    "\nNote: files that no database row points to are not touched. List the bucket in Supabase to find them."
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
