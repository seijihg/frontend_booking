import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SMS_TEMPLATES } from "@/lib/sms/defaults";
import type { DeletedAppointmentSnapshot, SmsContext } from "@/server/services/appointments";

const sendSms = vi.fn(async (_to: string, _body: string) => "sent" as "sent" | "skipped" | "failed");
vi.mock("./twilio", () => ({ sendSms: (to: string, body: string) => sendSms(to, body) }));
vi.mock("@/server/services/appointments", () => ({
  loadSmsContext: vi.fn(),
  markConfirmationSent: vi.fn(),
}));

vi.mock("@/server/services/smsTemplates", () => ({ loadSalonSmsTemplates: vi.fn() }));

import { loadSmsContext, markConfirmationSent } from "@/server/services/appointments";
import { loadSalonSmsTemplates } from "@/server/services/smsTemplates";
import { sendAppointmentCancellation, sendAppointmentConfirmation } from "./appointments";
import { cancellationText, confirmationText } from "./templates";

const loadTemplates = vi.mocked(loadSalonSmsTemplates);
const loadCtx = vi.mocked(loadSmsContext);
const markSent = vi.mocked(markConfirmationSent);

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
    salonId: 1,
    salonPhone: "01234 567890",
  };
}

function smsCtx(over: Partial<SmsContext> = {}): SmsContext {
  return {
    customerPhone: "+447700900123",
    customerName: "Ellie",
    salonName: "Salon",
    salonId: 1,
    salonPhone: "01234 567890",
    appointmentTime: "2026-06-02T10:00:00.000Z",
    ...over,
  };
}

beforeEach(() => {
  sendSms.mockReset();
  sendSms.mockResolvedValue("sent");
  loadTemplates.mockReset();
  loadTemplates.mockResolvedValue({ ...DEFAULT_SMS_TEMPLATES });
  loadCtx.mockReset();
  markSent.mockReset();
});

describe("sendAppointmentCancellation", () => {
  it("texts the customer when a future appointment is deleted", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z"), now);
    expect(sendSms).toHaveBeenCalledTimes(1);
    expect(sendSms.mock.calls[0][0]).toBe("+447700900123");
  });

  it("does not text when the appointment time has already passed", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-01T11:59:59.000Z"), now);
    expect(sendSms).not.toHaveBeenCalled();
    expect(loadTemplates).not.toHaveBeenCalled();
  });

  it("does not text when the customer has no phone number", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z", ""), now);
    expect(sendSms).not.toHaveBeenCalled();
    expect(loadTemplates).not.toHaveBeenCalled();
  });

  it("uses the custom cancellation template when the salon has one", async () => {
    loadTemplates.mockResolvedValue({
      ...DEFAULT_SMS_TEMPLATES,
      cancellation: "Sorry {customer_name}, call {salon_phone}",
    });
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z"), now);
    expect(loadTemplates).toHaveBeenCalledWith(1);
    expect(sendSms.mock.calls[0][1]).toBe("Sorry Ellie, call 01234 567890");
  });

  it("uses the default cancellation text otherwise", async () => {
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z"), now);
    expect(sendSms.mock.calls[0][1]).toBe(
      cancellationText({
        customerName: "Ellie",
        salonName: "Salon",
        salonPhone: "01234 567890",
        appointmentTime: "2026-06-02T10:00:00.000Z",
      })
    );
  });

  it("still sends the default text and warns when loading templates fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    loadTemplates.mockRejectedValue(new Error("db down"));
    await sendAppointmentCancellation(snapshot("2026-06-02T10:00:00.000Z"), now);
    expect(sendSms).toHaveBeenCalledTimes(1);
    expect(sendSms.mock.calls[0][1]).toBe(
      cancellationText({
        customerName: "Ellie",
        salonName: "Salon",
        salonPhone: "01234 567890",
        appointmentTime: "2026-06-02T10:00:00.000Z",
      })
    );
    expect(warn).toHaveBeenCalledWith(
      "[sms] template load failed, using defaults",
      expect.objectContaining({ salonId: 1 })
    );
    warn.mockRestore();
  });
});

describe("sendAppointmentConfirmation", () => {
  it("uses the custom confirmation template, including {salon_phone}", async () => {
    loadCtx.mockResolvedValue(smsCtx());
    loadTemplates.mockResolvedValue({
      ...DEFAULT_SMS_TEMPLATES,
      confirmation: "Hi {customer_name}, ring {salon_phone}",
    });
    await sendAppointmentConfirmation(7);
    expect(loadTemplates).toHaveBeenCalledWith(1);
    expect(sendSms.mock.calls[0][1]).toBe("Hi Ellie, ring 01234 567890");
    expect(markSent).toHaveBeenCalledWith(7);
  });

  it("uses the default confirmation text otherwise", async () => {
    const ctx = smsCtx();
    loadCtx.mockResolvedValue(ctx);
    await sendAppointmentConfirmation(7);
    expect(sendSms.mock.calls[0][1]).toBe(confirmationText(ctx));
  });

  it("still sends the default confirmation when loading templates fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const ctx = smsCtx();
    loadCtx.mockResolvedValue(ctx);
    loadTemplates.mockRejectedValue(new Error("db down"));
    await sendAppointmentConfirmation(7);
    expect(sendSms.mock.calls[0][1]).toBe(confirmationText(ctx));
    expect(markSent).toHaveBeenCalledWith(7);
    warn.mockRestore();
  });

  it("does not load templates or send when the customer has no phone", async () => {
    loadCtx.mockResolvedValue(smsCtx({ customerPhone: "" }));
    await sendAppointmentConfirmation(7);
    expect(loadTemplates).not.toHaveBeenCalled();
    expect(sendSms).not.toHaveBeenCalled();
    expect(markSent).not.toHaveBeenCalled();
  });

  it('marks confirmation sent only on "sent"', async () => {
    loadCtx.mockResolvedValue(smsCtx());
    sendSms.mockResolvedValue("skipped");
    await sendAppointmentConfirmation(7);
    sendSms.mockResolvedValue("failed");
    await sendAppointmentConfirmation(7);
    expect(markSent).not.toHaveBeenCalled();
    sendSms.mockResolvedValue("sent");
    await sendAppointmentConfirmation(7);
    expect(markSent).toHaveBeenCalledTimes(1);
  });
});
