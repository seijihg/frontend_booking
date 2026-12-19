import "server-only";

import { DEFAULT_SMS_TEMPLATES, type SmsTemplateKind } from "@/lib/sms/defaults";
import { loadSalonSmsTemplates } from "@/server/services/smsTemplates";

/** A template read failure must never cost the customer the message: fall back to defaults. */
export async function loadTemplatesOrDefaults(
  salonId: number,
  load: (salonId: number) => Promise<Record<SmsTemplateKind, string>> = loadSalonSmsTemplates
): Promise<Record<SmsTemplateKind, string>> {
  try {
    return await load(salonId);
  } catch (err) {
    console.warn("[sms] template load failed, using defaults", { salonId, err });
    return { ...DEFAULT_SMS_TEMPLATES };
  }
}
