import { describe, expect, it } from "vitest";

import {
  MAX_AVATAR_BYTES,
  sniffImageType,
  validateAvatarFile,
} from "./avatar";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const GIF = Array.from(Buffer.from("GIF89a"));
const WEBP = [...Array.from(Buffer.from("RIFF")), 0, 0, 0, 0, ...Array.from(Buffer.from("WEBP"))];

function bytesOf(head: number[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  out.set(head.slice(0, size));
  return out;
}

function fileOf(bytes: Uint8Array, type: string): File {
  return new File([bytes as BlobPart], "a", { type });
}

async function failure(input: unknown) {
  try {
    await validateAvatarFile(input);
  } catch (err) {
    return err as { status: number; body: { avatar: string[] } };
  }
  throw new Error("expected validateAvatarFile to throw");
}

describe("sniffImageType", () => {
  it("recognises the four formats", () => {
    expect(sniffImageType(Uint8Array.from(JPEG))).toBe("image/jpeg");
    expect(sniffImageType(Uint8Array.from(PNG))).toBe("image/png");
    expect(sniffImageType(Uint8Array.from(GIF))).toBe("image/gif");
    expect(sniffImageType(Uint8Array.from(WEBP))).toBe("image/webp");
    expect(sniffImageType(Uint8Array.from(Buffer.from("GIF87a")))).toBe(
      "image/gif"
    );
  });

  it("returns null for unknown bytes", () => {
    expect(sniffImageType(Uint8Array.from([1, 2, 3, 4]))).toBeNull();
    expect(sniffImageType(new Uint8Array(0))).toBeNull();
  });
});

describe("validateAvatarFile", () => {
  it("accepts a file of exactly the max size", async () => {
    const res = await validateAvatarFile(
      fileOf(bytesOf(PNG, MAX_AVATAR_BYTES), "image/png")
    );
    expect(res.contentType).toBe("image/png");
    expect(res.data.byteLength).toBe(MAX_AVATAR_BYTES);
  });

  it("rejects an oversized file", async () => {
    const err = await failure(
      fileOf(bytesOf(PNG, MAX_AVATAR_BYTES + 1), "image/png")
    );
    expect(err.status).toBe(400);
    expect(err.body.avatar[0]).toBe("File too large. Max size is 1 MB.");
  });

  it("rejects an empty file", async () => {
    const err = await failure(fileOf(new Uint8Array(0), "image/png"));
    expect(err.status).toBe(400);
    expect(err.body.avatar[0]).toBe("The submitted file is empty.");
  });

  it("rejects an unsupported declared type", async () => {
    const err = await failure(fileOf(bytesOf(PNG, 20), "image/bmp"));
    expect(err.status).toBe(400);
    expect(err.body.avatar[0]).toBe(
      "Unsupported image format. Use JPEG, PNG, WebP or GIF."
    );
  });

  it("rejects bytes that do not match the declared type", async () => {
    const err = await failure(fileOf(bytesOf(JPEG, 20), "image/png"));
    expect(err.status).toBe(400);
    expect(err.body.avatar[0]).toBe("The file is not a valid image.");
  });

  it("rejects a non-File input", async () => {
    const err = await failure("nope");
    expect(err.status).toBe(400);
    expect(err.body.avatar[0]).toBe("No file was submitted.");
  });
});
