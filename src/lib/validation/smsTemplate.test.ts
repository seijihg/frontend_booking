import { describe, expect, it } from "vitest";

import { smsTemplateBodySchema, smsTemplateKindSchema, smsTemplatePutSchema } from "./smsTemplate";

const ALLOWED_MSG = "{customer_name}, {salon_name}, {salon_phone}, {date}, {time}.";

function errors(body: string): string[] {
  const r = smsTemplateBodySchema.safeParse(body);
  return r.success ? [] : r.error.issues.map((i) => i.message);
}

describe("smsTemplateBodySchema", () => {
  it("rejects empty and whitespace-only", () => {
    expect(errors("")).toEqual(["Message cannot be empty."]);
    expect(errors("   \n ")).toEqual(["Message cannot be empty."]);
  });
  it("enforces the 320 limit", () => {
    expect(smsTemplateBodySchema.safeParse("a".repeat(320)).success).toBe(true);
    expect(errors("a".repeat(321))).toEqual(["Message must be 320 characters or fewer."]);
  });
  it("accepts allow-listed placeholders", () => {
    const body = "{customer_name} {salon_name} {salon_phone} {date} {time}";
    expect(smsTemplateBodySchema.parse(body)).toBe(body);
  });
  it("rejects unknown placeholders with the allow-list message", () => {
    expect(errors("Hi {foo}")).toEqual([`Unknown placeholder {foo}. Allowed: ${ALLOWED_MSG}`]);
  });
  it("rejects uppercase placeholders", () => {
    expect(errors("Hi {Customer_Name}")[0]).toContain("Unknown placeholder {Customer_Name}.");
  });
  it("rejects stray braces", () => {
    expect(errors("Hi {")).toEqual([`Unmatched brace. Allowed placeholders: ${ALLOWED_MSG}`]);
    expect(errors("Hi } there")[0]).toContain("Unmatched brace.");
  });
  it("normalises CRLF and CR to LF and trims", () => {
    expect(smsTemplateBodySchema.parse("  a\r\nb\rc  ")).toBe("a\nb\nc");
  });
  it("rejects control characters other than newline", () => {
    expect(errors("a\tb")).toEqual(["Message contains unsupported control characters."]);
    expect(errors("a\u0007b")).toEqual(["Message contains unsupported control characters."]);
  });
  it("accepts newlines", () => {
    expect(smsTemplateBodySchema.parse("a\nb")).toBe("a\nb");
  });
});

describe("smsTemplatePutSchema", () => {
  it("accepts a body and rejects extra keys", () => {
    expect(smsTemplatePutSchema.safeParse({ body: "Hi {time}" }).success).toBe(true);
    expect(smsTemplatePutSchema.safeParse({ body: "Hi", extra: 1 }).success).toBe(false);
  });
});

describe("smsTemplateKindSchema", () => {
  it("accepts the three kinds only", () => {
    expect(smsTemplateKindSchema.safeParse("reminder").success).toBe(true);
    expect(smsTemplateKindSchema.safeParse("other").success).toBe(false);
  });
});
