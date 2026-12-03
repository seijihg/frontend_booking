import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DeletedAppointmentSnapshot } from "@/server/services/appointments";

const sendSms = vi.fn(async (_to: string, _body: string) => "sent" as const);
vi.mock("./twilio", () => ({ sendSms: (to: string, body: string) => sendSms(to, body) }));
vi.mock("@/server/services/appointments", () => ({
  loadSmsContext: vi.fn(),
  markConfirmationSent: vi.fn(),
}));

import { sendAppointmentCancellation } from "./appointments";

const now = Date.parse("2026-06-01T12:00:00Z");

function snapshot(appointmentTime: string, phone = "+447700900123"): DeletedAppointmentSnapshot {
  return {
    dto: {
      id: 7,
      created: "2026-05-01T00:00:00.000Z",
      modified: "2026-05-01T00:00:00.000Z",
      appointment_time: appointmentTime,
      end_time: null,
      comment: "",
      column_id: 1,
      salon: 1,
      user: 1,
      customer: 2,
    },
    customerPhone: phone,
    customerName: "Ellie",
    salonName: "Salon",
  };
}

beforeEach(() => sendSms.mockClear());

describe("sendAppointmentCancellation", () => {
  it("texts the customer when a future appointment is deleted", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z"), now);
    expect(sendSms).toHaveBeenCalledTimes(1);
    expect(sendSms.mock.calls[0][0]).toBe("+447700900123");
  });

  it("does not text when the appointment time has already passed", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-01T11:59:59.000Z"), now);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("does not text when the customer has no phone number", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z", ""), now);
    expect(sendSms).not.toHaveBeenCalled();
  });
});
