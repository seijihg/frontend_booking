import { requireSession } from "@/server/auth/session";
import { ApiError, notFound } from "@/server/http/errors";
import { handle, json } from "@/server/http/respond";
import {
  deleteAvatar,
  getAvatar,
  putAvatar,
} from "@/server/services/avatars";
import { canAccessUser, getUserDto } from "@/server/services/users";
import { MAX_AVATAR_BYTES, validateAvatarFile } from "@/server/users/avatar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function resolveTarget(ctx: Ctx) {
  const session = await requireSession();
  const { id: rawId } = await ctx.params;
  if (!/^\d+$/.test(rawId)) throw notFound();
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || !(await canAccessUser(session, id))) {
    throw notFound();
  }
  return { session, id };
}

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await resolveTarget(ctx);
  const avatar = await getAvatar(id);
  if (!avatar) throw notFound();

  const etag = `"${Date.parse(avatar.updatedAt)}"`;
  const cacheControl = "private, max-age=31536000, immutable";
  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": cacheControl },
    });
  }
  return new Response(new Uint8Array(avatar.data) as BodyInit, {
    headers: {
      "Content-Type": avatar.contentType,
      "Content-Length": String(avatar.data.byteLength),
      "Cache-Control": cacheControl,
      ETag: etag,
    },
  });
});

export const PUT = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await resolveTarget(ctx);
  // Cheap early reject; the validator's size check stays authoritative.
  const declaredLength = Number(req.headers.get("content-length"));
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_AVATAR_BYTES + 16_384
  ) {
    throw new ApiError(400, { avatar: ["File too large. Max size is 1 MB."] });
  }
  const form = await req.formData().catch(() => null);
  if (!form) {
    throw new ApiError(400, { avatar: ["Expected multipart form data."] });
  }
  const { contentType, data } = await validateAvatarFile(form.get("avatar"));
  await putAvatar(id, contentType, data);
  const user = await getUserDto(id);
  if (!user) throw notFound();
  return json(user);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await resolveTarget(ctx);
  await deleteAvatar(id);
  const user = await getUserDto(id);
  if (!user) throw notFound();
  return json(user);
});
