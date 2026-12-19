import { describe, expect, it, vi } from "vitest";

import { createRateLimiter } from "@/server/auth/rate-limit";
import type { SmsResult } from "./twilio";

vi.mock("./twilio", () => ({ sendSms: vi.fn() }));
vi.mock("@/server/db/client", () => ({ getDb: vi.fn() }));

import { maskPhone, renderTestText, sendSmsTemplateTest } from "./testSend";

const salon = { name: "Lich Nails", phoneNumber: "+441234567890" };
const now = new Date("2026-06-01T09:00:00Z");

function setup(over: { phone?: string; status?: SmsResult } = {}) {
  const send = vi.fn(async (_to: string, _b: string) => over.status ?? ("sent" as SmsResult));
  const loadSalon = vi.fn(async () => salon);
  const limiter = createRateLimiter(3, 60 * 60_000, () => 0);
  const user = {
    id: 5,
    salons: [1],
    is_owner: true,
    phone_number: over.phone ?? "+447700900123",
  };
  const run = (u = user, id = 1, body = "Hi {customer_name}, {time}") =>
    sendSmsTemplateTest(u, id, "reminder", body, { send, loadSalon, limiter, now: () => now });
  return { send, loadSalon, limiter, user, run };
}

describe("maskPhone", () => {
  it("keeps a leading + and the last 3 digits", () => {
    expect(maskPhone("+447700900123")).toBe("+*********123");
    expect(maskPhone("07700900123")).toBe("********123");
    expect(maskPhone("12")).toBe("12");
  });
});

describe("renderTestText", () => {
  it("prefixes [Test] and renders the sample", () => {
    expect(renderTestText("Hi {customer_name} at {time} {salon_name}", salon, now)).toBe(
      "[Test] Hi Ada at 2:30 PM Lich Nails"
    );
  });
});

describe("sendSmsTemplateTest", () => {
  it("sends the prefixed rendered draft to the caller and masks the number", async () => {
    const { run, send } = setup();
    const res = await run();
    expect(res).toEqual({
      status: "sent",
      to: "+*********123",
      text: "[Test] Hi Ada, 2:30 PM",
    });
    expect(send).toHaveBeenCalledWith("+447700900123", "[Test] Hi Ada, 2:30 PM");
  });

  it("passes skipped through", async () => {
    const { run } = setup({ status: "skipped" });
    expect((await run()).status).toBe("skipped");
  });

  it("404 for non-members, 403 for non-owners", async () => {
    const { run, user } = setup();
    await expect(run(user, 2)).rejects.toMatchObject({ status: 404 });
    await expect(run({ ...user, is_owner: false })).rejects.toMatchObject({ status: 403 });
  });

  it("400 without a phone number and consumes no quota", async () => {
    const { run, user, limiter, send } = setup();
    const noPhone = { ...user, phone_number: "" };
    for (let i = 0; i < 5; i++) {
      await expect(run(noPhone)).rejects.toMatchObject({ status: 400 });
    }
    expect(send).not.toHaveBeenCalled();
    expect(limiter.attempt(String(user.id))).toBe(true);
  });

  it("429 on the fourth attempt within the window", async () => {
    const { run, send } = setup();
    await run();
    await run();
    await run();
    await expect(run()).rejects.toMatchObject({ status: 429 });
    expect(send).toHaveBeenCalledTimes(3);
  });
});
