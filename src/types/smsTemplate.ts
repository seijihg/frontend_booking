import type { SmsPlaceholder, SmsTemplateKind } from "@/lib/sms/defaults";

export {
  SMS_PLACEHOLDERS,
  SMS_TEMPLATE_KINDS,
  type SmsPlaceholder,
  type SmsTemplateKind,
} from "@/lib/sms/defaults";

// Mirrors the server DTO (design 04, section 6.1); defined here because client
// code must not import from src/server/**.
export interface SmsTemplateDto {
  kind: SmsTemplateKind;
  body: string;
  is_custom: boolean;
  default_body: string;
  updated_at: string | null;
}

export interface SmsTemplatesDto {
  placeholders: SmsPlaceholder[];
  templates: Record<SmsTemplateKind, SmsTemplateDto>;
}

export interface SmsTestSendResult {
  status: "sent" | "skipped" | "failed";
  to: string;
  text: string;
}
