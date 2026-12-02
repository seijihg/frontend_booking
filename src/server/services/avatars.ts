import "server-only";
import { eq } from "drizzle-orm";

import { getDb } from "@/server/db/client";
import { userAvatar } from "@/server/db/schema";

const toIso = (value: string): string => new Date(value).toISOString();

export async function getAvatar(
  userId: number
): Promise<{ contentType: string; data: Buffer; updatedAt: string } | null> {
  const [row] = await getDb()
    .select()
    .from(userAvatar)
    .where(eq(userAvatar.userId, userId))
    .limit(1);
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
  const [row] = await getDb()
    .select({ updatedAt: userAvatar.updatedAt })
    .from(userAvatar)
    .where(eq(userAvatar.userId, userId))
    .limit(1);
  return row ? toIso(row.updatedAt) : null;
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
