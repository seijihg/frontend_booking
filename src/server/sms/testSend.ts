import "server-only";
import { eq } from "drizzle-orm";

import type { SmsTemplateKind } from "@/lib/sms/defaults";
import { buildSmsVars, renderSmsTemplate } from "@/lib/sms/render";
import { getDb } from "@/server/db/client";
import { salonSalon } from "@/server/db/schema";
import { ApiError, forbidden, notFound } from "@/server/http/errors";
import { testSmsLimiter } from "@/server/auth/rate-limit";
import type { UserDto } from "@/server/services/users";
import { sendSms, type SmsResult } from "./twilio";

export const TEST_SMS_PREFIX = "[Test] ";

type Actor = Pick<UserDto, "id" | "salons" | "is_owner" | "phone_number">;

export type SmsTestSendResult = { status: SmsResult; to: string; text: string };

export type SmsTestDeps = {
  send: (to: string, body: string) => Promise<SmsResult>;
  limiter: { attempt(key: string): boolean };
  loadSalon: (salonId: number) => Promise<{ name: string; phoneNumber: string } | null>;
  now: () => Date;
};

async function loadSalon(salonId: number) {
  const [row] = await getDb()
    .select({ name: salonSalon.name, phoneNumber: salonSalon.phoneNumber })
    .from(salonSalon)
    .where(eq(salonSalon.id, salonId))
    .limit(1);
  return row ?? null;
}

/** Keeps a leading "+" and the last 3 characters; everything else becomes "*". */
export function maskPhone(phone: string): string {
  const plus = phone.startsWith("+") ? "+" : "";
  const rest = phone.slice(plus.length);
  const visible = Math.min(3, rest.length);
  return plus + "*".repeat(rest.length - visible) + rest.slice(rest.length - visible);
}

/** Renders the draft with the same sample the UI preview uses (Ada, today 14:30 UTC). */
export function renderTestText(
  draft: string,
  salon: { name: string; phoneNumber: string },
  now: Date
): string {
  const day = now.toISOString().slice(0, 10);
  const vars = buildSmsVars({
    customerName: "Ada",
    salonName: salon.name,
    salonPhone: salon.phoneNumber,
    appointmentTime: `${day}T14:30:00.000Z`,
  });
  return TEST_SMS_PREFIX + renderSmsTemplate(draft, vars);
}

/**
 * Sends the (unsaved) draft to the caller's own phone. Order: membership (404),
 * owner (403), phone on file (400), rate limit (429), then send. Only an attempt
 * that passes the earlier checks consumes quota. `body` is already validated.
 */
export async function sendSmsTemplateTest(
  user: Actor,
  salonId: number,
  _kind: SmsTemplateKind,
  body: string,
  deps: Partial<SmsTestDeps> = {}
): Promise<SmsTestSendResult> {
  if (!user.salons.includes(salonId)) throw notFound();
  if (!user.is_owner) throw forbidden();

  const phone = (user.phone_number ?? "").trim();
  if (!phone) {
    throw new ApiError(400, {
      detail: "Add a phone number to your profile to receive a test message.",
    });
  }

  const limiter = deps.limiter ?? testSmsLimiter();
  if (!limiter.attempt(String(user.id))) {
    throw new ApiError(429, { detail: "Too many test messages. Try again later." });
  }

  const salon = await (deps.loadSalon ?? loadSalon)(salonId);
  if (!salon) throw notFound();

  const text = renderTestText(body, salon, (deps.now ?? (() => new Date()))());
  const status = await (deps.send ?? sendSms)(phone, text);
  return { status, to: maskPhone(phone), text };
}
