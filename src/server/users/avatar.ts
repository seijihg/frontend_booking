import "server-only";

import { ApiError } from "@/server/http/errors";

export const MAX_AVATAR_BYTES = 1_048_576;
export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0): boolean =>
  bytes.length >= offset + sig.length &&
  sig.every((b, i) => bytes[offset + i] === b);

const ascii = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0));

/** Detects the image type from magic bytes; null when unrecognised. */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (
    startsWith(bytes, ascii("GIF87a")) ||
    startsWith(bytes, ascii("GIF89a"))
  ) {
    return "image/gif";
  }
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) {
    return "image/webp";
  }
  return null;
}

const fail = (message: string) => new ApiError(400, { avatar: [message] });

export async function validateAvatarFile(
  file: unknown
): Promise<{ contentType: string; data: Buffer }> {
  if (!(file instanceof File)) throw fail("No file was submitted.");
  if (file.size === 0) throw fail("The submitted file is empty.");
  if (file.size > MAX_AVATAR_BYTES) throw fail("File too large. Max size is 1 MB.");

  const declared = file.type.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(declared)) {
    throw fail("Unsupported image format. Use JPEG, PNG, WebP or GIF.");
  }

  const data = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffImageType(data);
  if (!sniffed || sniffed !== declared) throw fail("The file is not a valid image.");
  return { contentType: sniffed, data };
}
