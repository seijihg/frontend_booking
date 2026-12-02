import { describe, expect, it } from "vitest";

import { avatarUrl } from "./avatar";

describe("avatarUrl", () => {
  it("is null without an avatar", () => {
    expect(avatarUrl(7, null)).toBeNull();
  });

  it("is versioned by the updated timestamp", () => {
    expect(avatarUrl(7, "2026-01-02T03:04:05.000Z")).toBe(
      "/api/users/7/avatar/?v=1767323045000"
    );
  });
});
