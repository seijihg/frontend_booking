import { describe, expect, it } from "vitest";

import { countSmsSegments } from "./segments";

describe("countSmsSegments", () => {
  it("returns 0 segments for empty text", () => {
    expect(countSmsSegments("")).toEqual({ encoding: "GSM-7", length: 0, segments: 0 });
  });
  it("handles the 160/161 GSM-7 boundary", () => {
    expect(countSmsSegments("a".repeat(160))).toEqual({ encoding: "GSM-7", length: 160, segments: 1 });
    expect(countSmsSegments("a".repeat(161)).segments).toBe(2);
  });
  it("uses 153 per concatenated segment", () => {
    expect(countSmsSegments("a".repeat(306)).segments).toBe(2);
    expect(countSmsSegments("a".repeat(307)).segments).toBe(3);
  });
  it("flips to UCS-2 for an emoji", () => {
    const one = countSmsSegments("😀");
    expect(one.encoding).toBe("UCS-2");
    expect(one.length).toBe(2);
    expect(countSmsSegments("a".repeat(68) + "😀")).toMatchObject({ length: 70, segments: 1 });
    expect(countSmsSegments("a".repeat(69) + "😀").segments).toBe(2);
    expect(countSmsSegments("a".repeat(133) + "😀")).toMatchObject({ length: 135, segments: 3 });
    expect(countSmsSegments("a".repeat(132) + "😀")).toMatchObject({ length: 134, segments: 2 });
  });
  it("counts extension characters double", () => {
    expect(countSmsSegments("€")).toEqual({ encoding: "GSM-7", length: 2, segments: 1 });
    expect(countSmsSegments("a".repeat(159) + "€").segments).toBe(2);
    expect(countSmsSegments("[]{}").length).toBe(8);
  });
});
