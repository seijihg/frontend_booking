import "server-only";

import {
  loadSmsContext,
  markConfirmationSent,
  type DeletedAppointmentSnapshot,
} from "@/server/services/appointments";
import { sendSms } from "./twilio";
import { cancellationText, confirmationText } from "./templates";

/** Safe for `after()`: never throws. */
export async function sendAppointmentConfirmation(appointmentId: number): Promise<void> {
  try {
    const ctx = await loadSmsContext(appointmentId);
    if (!ctx) return;
    if (!ctx.customerPhone) {
      console.info("[sms] skipped (customer has no phone number)", { appointmentId });
      return;
    }
    const result = await sendSms(ctx.customerPhone, confirmationText(ctx));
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
    await sendSms(
      snapshot.customerPhone,
      cancellationText({ appointmentTime: snapshot.dto.appointment_time })
    );
  } catch (err) {
    console.error("[sms] cancellation failed", err);
  }
}
