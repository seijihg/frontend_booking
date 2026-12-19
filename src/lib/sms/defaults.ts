export const SMS_TEMPLATE_KINDS = ["confirmation", "reminder", "cancellation"] as const;
export type SmsTemplateKind = (typeof SMS_TEMPLATE_KINDS)[number];

export const SMS_PLACEHOLDERS = {
  customer_name: "Customer's full name (\"Customer\" when blank)",
  salon_name: "Salon name",
  salon_phone: "Salon phone number",
  date: "Appointment date, e.g. 2026-12-01",
  time: "Appointment time, e.g. 2:30 PM",
} as const;
export type SmsPlaceholder = keyof typeof SMS_PLACEHOLDERS;

export const SMS_TEMPLATE_MAX_LENGTH = 320;

/** Byte-for-byte the texts sent today (templates.test.ts proves it). */
export const DEFAULT_SMS_TEMPLATES: Record<SmsTemplateKind, string> = {
  confirmation:
    "Hi {customer_name}, Your appointment at {salon_name} has been confirmed for {date} at {time}. See you soon!",
  reminder:
    "Hi {customer_name}, You have an appointment coming up at {time}. Regards {salon_name}.",
  cancellation:
    "Hi, We regret to inform you that your scheduled appointment for {date} {time} has been cancelled.",
};
