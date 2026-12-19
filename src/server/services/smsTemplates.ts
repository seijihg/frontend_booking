import "server-only";
import { and, eq } from "drizzle-orm";

import {
  DEFAULT_SMS_TEMPLATES,
  SMS_PLACEHOLDERS,
  SMS_TEMPLATE_KINDS,
  type SmsPlaceholder,
  type SmsTemplateKind,
} from "@/lib/sms/defaults";
import { getDb } from "@/server/db/client";
import { salonSmsTemplate } from "@/server/db/schema";
import { forbidden, notFound } from "@/server/http/errors";
import type { UserDto } from "@/server/services/users";

type Actor = Pick<UserDto, "id" | "salons" | "is_owner">;

export type SmsTemplateDto = {
  kind: SmsTemplateKind;
  body: string;
  is_custom: boolean;
  default_body: string;
  updated_at: string | null;
};

export type SmsTemplatesDto = {
  placeholders: SmsPlaceholder[];
  templates: Record<SmsTemplateKind, SmsTemplateDto>;
};

const PLACEHOLDERS = Object.keys(SMS_PLACEHOLDERS) as SmsPlaceholder[];

async function buildDto(salonId: number): Promise<SmsTemplatesDto> {
  const rows = await getDb()
    .select()
    .from(salonSmsTemplate)
    .where(eq(salonSmsTemplate.salonId, salonId));
  const byKind = new Map(rows.map((r) => [r.kind, r]));

  const templates = {} as Record<SmsTemplateKind, SmsTemplateDto>;
  for (const kind of SMS_TEMPLATE_KINDS) {
    const row = byKind.get(kind);
    templates[kind] = {
      kind,
      body: row ? row.body : DEFAULT_SMS_TEMPLATES[kind],
      is_custom: row !== undefined,
      default_body: DEFAULT_SMS_TEMPLATES[kind],
      updated_at: row ? new Date(row.updatedAt).toISOString() : null,
    };
  }
  return { placeholders: [...PLACEHOLDERS], templates };
}

function assertMember(user: Actor, salonId: number): void {
  if (!user.salons.includes(salonId)) throw notFound();
}

function assertOwnerMember(user: Actor, salonId: number): void {
  // Membership first so a non-member gets 404 and never learns the salon exists.
  assertMember(user, salonId);
  if (!user.is_owner) throw forbidden();
}

/** Any salon member may read. */
export async function getSmsTemplates(user: Actor, salonId: number): Promise<SmsTemplatesDto> {
  assertMember(user, salonId);
  return buildDto(salonId);
}

/** Owner-only upsert; returns the fresh full set. */
export async function setSmsTemplate(
  user: Actor,
  salonId: number,
  kind: SmsTemplateKind,
  body: string
): Promise<SmsTemplatesDto> {
  assertOwnerMember(user, salonId);
  const now = new Date().toISOString();
  await getDb()
    .insert(salonSmsTemplate)
    .values({ salonId, kind, body, updatedAt: now, updatedBy: user.id })
    .onConflictDoUpdate({
      target: [salonSmsTemplate.salonId, salonSmsTemplate.kind],
      set: { body, updatedAt: now, updatedBy: user.id },
    });
  return buildDto(salonId);
}

/** Owner-only; deletes the custom row. Idempotent: resetting a default is a no-op. */
export async function resetSmsTemplate(
  user: Actor,
  salonId: number,
  kind: SmsTemplateKind
): Promise<SmsTemplatesDto> {
  assertOwnerMember(user, salonId);
  await getDb()
    .delete(salonSmsTemplate)
    .where(and(eq(salonSmsTemplate.salonId, salonId), eq(salonSmsTemplate.kind, kind)));
  return buildDto(salonId);
}

/**
 * Not tenancy-scoped: for server send paths only (the salon id comes from an
 * appointment row, never from a request). Fills missing kinds with defaults.
 */
export async function loadSalonSmsTemplates(
  salonId: number
): Promise<Record<SmsTemplateKind, string>> {
  const rows = await getDb()
    .select({ kind: salonSmsTemplate.kind, body: salonSmsTemplate.body })
    .from(salonSmsTemplate)
    .where(eq(salonSmsTemplate.salonId, salonId));
  const out: Record<SmsTemplateKind, string> = { ...DEFAULT_SMS_TEMPLATES };
  for (const row of rows) {
    if ((SMS_TEMPLATE_KINDS as readonly string[]).includes(row.kind)) {
      out[row.kind as SmsTemplateKind] = row.body;
    }
  }
  return out;
}
