"use client";

import type { User } from "@/types/user";

interface UserAvatarProps {
  user: User | null;
  size: 32 | 40;
  className?: string;
}

export default function UserAvatar({ user, size, className }: UserAvatarProps) {
  if (user?.avatar_url) {
    // A plain <img>: the source is a same-origin, versioned API route that the
    // Next image optimizer adds nothing to (and would need images.localPatterns).
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatar_url}
        alt="Your profile photo"
        width={size}
        height={size}
        className={`rounded-full object-cover ${className ?? ""}`}
        style={{ width: size, height: size }}
      />
    );
  }

  const initials =
    `${user?.first_name?.charAt(0) ?? ""}${user?.last_name?.charAt(0) ?? ""}`.toUpperCase() ||
    "?";

  return (
    <div
      className={`flex items-center justify-center rounded-full bg-indigo-600 font-medium text-white ${
        size === 32 ? "text-xs" : "text-sm"
      } ${className ?? ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
