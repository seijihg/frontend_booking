import "server-only";
import { eq } from "drizzle-orm";

import { getDb } from "@/server/db/client";
import { userAvatar } from "@/server/db/schema";

const toIso = (value: string): string => new Date(value).toISOString();

/**
 * True when Postgres reports `undefined_table` (42P01): the deploy reached the
 * app before migration 0003 reached the database. Reads then behave as "no
 * avatar" instead of failing every session lookup; writes still surface it.
 */
function isMissingTable(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    ((err as { code?: unknown }).code === "42P01" ||
      (err as { cause?: { code?: unknown } }).cause?.code === "42P01")
  );
}

export async function getAvatar(
  userId: number
): Promise<{ contentType: string; data: Buffer; updatedAt: string } | null> {
  let row;
  try {
    [row] = await getDb()
      .select()
      .from(userAvatar)
      .where(eq(userAvatar.userId, userId))
      .limit(1);
  } catch (err) {
    if (isMissingTable(err)) return null;
    throw err;
  }
  if (!row) return null;
  return {
    contentType: row.contentType,
    data: row.data,
    updatedAt: toIso(row.updatedAt),
  };
}

export async function getAvatarUpdatedAt(
  userId: number
): Promise<string | null> {
  try {
    const [row] = await getDb()
      .select({ updatedAt: userAvatar.updatedAt })
      .from(userAvatar)
      .where(eq(userAvatar.userId, userId))
      .limit(1);
    return row ? toIso(row.updatedAt) : null;
  } catch (err) {
    if (isMissingTable(err)) {
      console.warn("[avatars] user_avatar table missing; run yarn db:migrate");
      return null;
    }
    throw err;
  }
}

export async function putAvatar(
  userId: number,
  contentType: string,
  data: Buffer
): Promise<string> {
  const [row] = await getDb()
    .insert(userAvatar)
    .values({ userId, contentType, data })
    .onConflictDoUpdate({
      target: userAvatar.userId,
      set: { contentType, data, updatedAt: new Date().toISOString() },
    })
    .returning({ updatedAt: userAvatar.updatedAt });
  return toIso(row.updatedAt);
}

export async function deleteAvatar(userId: number): Promise<void> {
  await getDb().delete(userAvatar).where(eq(userAvatar.userId, userId));
}
