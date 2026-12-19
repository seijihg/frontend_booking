import { smsTemplateKindSchema, smsTemplatePutSchema } from "@/lib/validation/smsTemplate";
import { requireSession } from "@/server/auth/session";
import { notFound } from "@/server/http/errors";
import { handle, json } from "@/server/http/respond";
import { sendSmsTemplateTest } from "@/server/sms/testSend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; kind: string }> };

async function resolve(ctx: Ctx) {
  const { user } = await requireSession();
  const { id: rawId, kind: rawKind } = await ctx.params;
  if (!/^\d+$/.test(rawId)) throw notFound();
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) throw notFound();
  const kind = smsTemplateKindSchema.safeParse(rawKind);
  if (!kind.success) throw notFound();
  return { user, id, kind: kind.data };
}

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { user, id, kind } = await resolve(ctx);
  const { body } = smsTemplatePutSchema.parse(await req.json().catch(() => ({})));
  return json(await sendSmsTemplateTest(user, id, kind, body));
});
