import { afterEach, describe, expect, it, vi } from "vitest";

import { cancellationText, confirmationText, reminderText } from "./templates";

const args = {
  customerName: "Ada",
  salonName: "Default Salon",
  appointmentTime: "2026-12-01T14:30:00Z",
};

describe("sms templates", () => {
  afterEach(() => vi.restoreAllMocks());
  it("confirmation", () => {
    expect(confirmationText(args)).toBe(
      "Hi Ada, Your appointment at Default Salon has been confirmed for 2026-12-01 at 2:30 PM. See you soon!"
    );
  });
  it("falls back to Customer for a blank name", () => {
    expect(confirmationText({ ...args, customerName: "" })).toContain("Hi Customer, ");
    expect(reminderText({ ...args, customerName: "" })).toContain("Hi Customer, ");
  });
  it("cancellation", () => {
    expect(cancellationText(args)).toBe(
      "Hi, We regret to inform you that your scheduled appointment for 2026-12-01 2:30 PM has been cancelled."
    );
  });
  it("reminder", () => {
    expect(reminderText(args)).toBe(
      "Hi Ada, You have an appointment coming up at 2:30 PM. Regards Default Salon."
    );
  });
  it("uses UTC wall-clock around midnight and 12-hour edges", () => {
    expect(cancellationText({ appointmentTime: "2026-12-31T00:05:00Z" })).toContain("2026-12-31 12:05 AM");
    expect(cancellationText({ appointmentTime: "2026-12-31T12:00:00Z" })).toContain("2026-12-31 12:00 PM");
  });
  it("confirmation uses a custom template", () => {
    expect(
      confirmationText(
        { ...args, salonPhone: "+441234567890" },
        "{salon_name}: {date} {time}. Call {salon_phone}, {customer_name}."
      )
    ).toBe("Default Salon: 2026-12-01 2:30 PM. Call +441234567890, Ada.");
  });
  it("reminder uses a custom template", () => {
    expect(reminderText({ ...args, salonPhone: "+441234567890" }, "See you at {time}! {salon_phone}")).toBe(
      "See you at 2:30 PM! +441234567890"
    );
  });
  it("cancellation uses a custom template with the full context", () => {
    expect(
      cancellationText(
        { ...args, salonPhone: "+441234567890" },
        "{customer_name}, {salon_name} cancelled {date}. Call {salon_phone}"
      )
    ).toBe("Ada, Default Salon cancelled 2026-12-01. Call +441234567890");
  });
  it("falls back to the default when a custom template renders blank", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(reminderText(args, "   ")).toBe(reminderText(args));
    expect(warn).toHaveBeenCalledWith("[sms] empty rendered template, using default", {
      kind: "reminder",
    });
  });
});
