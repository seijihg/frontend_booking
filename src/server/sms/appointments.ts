import "server-only";

import {
  loadSmsContext,
  markConfirmationSent,
  type DeletedAppointmentSnapshot,
} from "@/server/services/appointments";
import { sendSms } from "./twilio";
import { cancellationText, confirmationText } from "./templates";
import { loadTemplatesOrDefaults } from "./templateSource";

/** Safe for `after()`: never throws. */
export async function sendAppointmentConfirmation(appointmentId: number): Promise<void> {
  try {
    const ctx = await loadSmsContext(appointmentId);
    if (!ctx) return;
    if (!ctx.customerPhone) {
      console.info("[sms] skipped (customer has no phone number)", { appointmentId });
      return;
    }
    const templates = await loadTemplatesOrDefaults(ctx.salonId);
    const text = confirmationText(ctx, templates.confirmation);
    const result = await sendSms(ctx.customerPhone, text);
    if (result === "skipped") console.info("[sms] skipped, would send", { appointmentId, text });
    if (result === "sent") await markConfirmationSent(appointmentId);
  } catch (err) {
    console.error("[sms] confirmation failed", err);
  }
}

/** Safe for `after()`: never throws. Past appointments are deleted silently. */
export async function sendAppointmentCancellation(
  snapshot: DeletedAppointmentSnapshot,
  now: number = Date.now()
): Promise<void> {
  try {
    if (new Date(snapshot.dto.appointment_time).getTime() < now) {
      console.info("[sms] skipped (appointment already in the past)", {
        appointmentId: snapshot.dto.id,
      });
      return;
    }
    if (!snapshot.customerPhone) {
      console.info("[sms] skipped (customer has no phone number)", {
        appointmentId: snapshot.dto.id,
      });
      return;
    }
    const templates = await loadTemplatesOrDefaults(snapshot.salonId);
    const text = cancellationText(
      {
        customerName: snapshot.customerName,
        salonName: snapshot.salonName,
        salonPhone: snapshot.salonPhone,
        appointmentTime: snapshot.dto.appointment_time,
      },
      templates.cancellation
    );
    const result = await sendSms(snapshot.customerPhone, text);
    if (result === "skipped") {
      console.info("[sms] skipped, would send", { appointmentId: snapshot.dto.id, text });
    }
  } catch (err) {
    console.error("[sms] cancellation failed", err);
  }
}
