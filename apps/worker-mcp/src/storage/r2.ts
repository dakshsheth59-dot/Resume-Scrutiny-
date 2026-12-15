import {
  MAX_RESUME_BYTES,
  ResumeMimeTypeSchema,
} from "@resume-scrutiny/shared-schemas";
import { sha256Hex } from "../lib/crypto.js";
import { assertUserScopedKey, assessmentPrefix } from "./keys.js";

const ALLOWED_MIME = new Set(ResumeMimeTypeSchema.options);

export interface StoredResumeObject {
  r2_key: string;
  sha256: string;
  byte_size: number;
  mime_type: string;
  filename: string;
}

export function validateResumeUpload(input: {
  mime_type: string;
  byte_size: number;
  filename: string;
}): void {
  if (!ALLOWED_MIME.has(input.mime_type as (typeof ResumeMimeTypeSchema.options)[number])) {
    throw new Error(
      `Unsupported MIME type: ${input.mime_type}. Allowed: PDF or DOCX.`,
    );
  }
  if (input.byte_size <= 0 || input.byte_size > MAX_RESUME_BYTES) {
    throw new Error(
      `File size ${input.byte_size} exceeds max ${MAX_RESUME_BYTES} bytes (10 MB).`,
    );
  }
  if (!input.filename || input.filename.length > 255) {
    throw new Error("Invalid filename");
  }
}

export async function putUserObject(
  bucket: R2Bucket,
  userId: string,
  key: string,
  body: ArrayBuffer | Uint8Array | string,
  httpMetadata?: R2HTTPMetadata,
): Promise<{ etag: string | undefined }> {
  assertUserScopedKey(userId, key);
  const result = await bucket.put(key, body, { httpMetadata });
  return { etag: result?.etag };
}

export async function getUserObject(
  bucket: R2Bucket,
  userId: string,
  key: string,
): Promise<R2ObjectBody | null> {
  assertUserScopedKey(userId, key);
  return bucket.get(key);
}

export async function deleteAssessmentObjects(
  bucket: R2Bucket,
  userId: string,
  assessmentId: string,
): Promise<number> {
  const prefix = assessmentPrefix(userId, assessmentId);
  assertUserScopedKey(userId, prefix + "/");
  let deleted = 0;
  let cursor: string | undefined;
  do {
    const listed = await bucket.list({ prefix, cursor, limit: 1000 });
    const keys = listed.objects.map((o) => o.key);
    if (keys.length > 0) {
      await bucket.delete(keys);
      deleted += keys.length;
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
  return deleted;
}

export async function hashAndStoreResume(input: {
  bucket: R2Bucket;
  userId: string;
  key: string;
  filename: string;
  mime_type: string;
  bytes: Uint8Array;
}): Promise<StoredResumeObject> {
  validateResumeUpload({
    mime_type: input.mime_type,
    byte_size: input.bytes.byteLength,
    filename: input.filename,
  });
  const sha256 = await sha256Hex(input.bytes);
  await putUserObject(input.bucket, input.userId, input.key, input.bytes, {
    contentType: input.mime_type,
    contentDisposition: `attachment; filename="${input.filename.replace(/"/g, "")}"`,
  });
  return {
    r2_key: input.key,
    sha256,
    byte_size: input.bytes.byteLength,
    mime_type: input.mime_type,
    filename: input.filename,
  };
}
