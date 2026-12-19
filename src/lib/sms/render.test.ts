import { describe, expect, it } from "vitest";

import { DEFAULT_SMS_TEMPLATES } from "./defaults";
import { buildSmsVars, renderSmsTemplate } from "./render";

const ctx = {
  customerName: "Ada",
  salonName: "Default Salon",
  salonPhone: "+441234567890",
  appointmentTime: "2026-12-01T14:30:00Z",
};
const vars = buildSmsVars(ctx);

describe("renderSmsTemplate", () => {
  it("substitutes each placeholder", () => {
    expect(renderSmsTemplate("{customer_name}", vars)).toBe("Ada");
    expect(renderSmsTemplate("{salon_name}", vars)).toBe("Default Salon");
    expect(renderSmsTemplate("{salon_phone}", vars)).toBe("+441234567890");
    expect(renderSmsTemplate("{date}", vars)).toBe("2026-12-01");
    expect(renderSmsTemplate("{time}", vars)).toBe("2:30 PM");
  });
  it("replaces repeated placeholders", () => {
    expect(renderSmsTemplate("{time} / {time}", vars)).toBe("2:30 PM / 2:30 PM");
  });
  it("leaves unknown tokens and plain text intact", () => {
    expect(renderSmsTemplate("Hello {foo} {Date} world", vars)).toBe("Hello {foo} {Date} world");
  });
  it("falls back to Customer for a blank name", () => {
    expect(buildSmsVars({ ...ctx, customerName: "" }).customer_name).toBe("Customer");
  });
  it("uses UTC wall-clock", () => {
    const v = buildSmsVars({ ...ctx, appointmentTime: "2026-12-31T00:05:00Z" });
    expect(v.date).toBe("2026-12-31");
    expect(v.time).toBe("12:05 AM");
  });
  it("renders the defaults to today's exact texts", () => {
    expect(renderSmsTemplate(DEFAULT_SMS_TEMPLATES.confirmation, vars)).toBe(
      "Hi Ada, Your appointment at Default Salon has been confirmed for 2026-12-01 at 2:30 PM. See you soon!"
    );
    expect(renderSmsTemplate(DEFAULT_SMS_TEMPLATES.cancellation, vars)).toBe(
      "Hi, We regret to inform you that your scheduled appointment for 2026-12-01 2:30 PM has been cancelled."
    );
    expect(renderSmsTemplate(DEFAULT_SMS_TEMPLATES.reminder, vars)).toBe(
      "Hi Ada, You have an appointment coming up at 2:30 PM. Regards Default Salon."
    );
  });
});
