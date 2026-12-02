/** Versioned avatar URL (cache-busting via the updated timestamp), or null when there is no avatar. */
export function avatarUrl(
  userId: number,
  updatedAt: string | null
): string | null {
  if (!updatedAt) return null;
  return `/api/users/${userId}/avatar/?v=${Date.parse(updatedAt)}`;
}
