import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

import { SMS_PLACEHOLDERS, type SmsPlaceholder } from "./defaults";

dayjs.extend(utc);

export type SmsVars = Record<SmsPlaceholder, string>;

/** Times are UTC wall-clock, never converted to local. */
export function buildSmsVars(ctx: {
  customerName: string;
  salonName: string;
  salonPhone: string;
  appointmentTime: string;
}): SmsVars {
  const when = dayjs.utc(ctx.appointmentTime);
  return {
    customer_name: ctx.customerName || "Customer",
    salon_name: ctx.salonName,
    salon_phone: ctx.salonPhone,
    date: when.format("YYYY-MM-DD"),
    time: when.format("h:mm A"),
  };
}

/** Replaces every allow-listed `{name}`; anything else is left untouched. Never throws. */
export function renderSmsTemplate(body: string, vars: SmsVars): string {
  return body.replace(/\{([a-z_]+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(SMS_PLACEHOLDERS, key)
      ? (vars[key as SmsPlaceholder] ?? "")
      : match
  );
}
