import { z } from "zod";

import {
  SMS_PLACEHOLDERS,
  SMS_TEMPLATE_KINDS,
  SMS_TEMPLATE_MAX_LENGTH,
} from "@/lib/sms/defaults";

const ALLOWED = Object.keys(SMS_PLACEHOLDERS);
const ALLOWED_LIST = ALLOWED.map((k) => `{${k}}`).join(", ");

// Everything below U+0020 except \n, plus DEL.
const CONTROL_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F]/;

function noControlChars(s: string): boolean {
  return !CONTROL_CHARS.test(s);
}

function placeholdersAllowed(s: string, ctx: z.RefinementCtx): void {
  for (const m of Array.from(s.matchAll(/\{[^{}]*\}/g))) {
    if (!ALLOWED.includes(m[0].slice(1, -1))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Unknown placeholder ${m[0]}. Allowed: ${ALLOWED_LIST}.`,
      });
      return;
    }
  }
  if (/[{}]/.test(s.replace(/\{[^{}]*\}/g, ""))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Unmatched brace. Allowed placeholders: ${ALLOWED_LIST}.`,
    });
  }
}

export const smsTemplateKindSchema = z.enum(SMS_TEMPLATE_KINDS);

export const smsTemplateBodySchema = z
  .string()
  .transform((s) => s.replace(/\r\n?/g, "\n").trim())
  .pipe(
    z
      .string()
      .min(1, "Message cannot be empty.")
      .max(
        SMS_TEMPLATE_MAX_LENGTH,
        `Message must be ${SMS_TEMPLATE_MAX_LENGTH} characters or fewer.`
      )
      .refine(noControlChars, "Message contains unsupported control characters.")
      .superRefine(placeholdersAllowed)
  );

export const smsTemplatePutSchema = z.object({ body: smsTemplateBodySchema }).strict();

export type SmsTemplateKindInput = z.infer<typeof smsTemplateKindSchema>;
export type SmsTemplatePutInput = z.infer<typeof smsTemplatePutSchema>;
