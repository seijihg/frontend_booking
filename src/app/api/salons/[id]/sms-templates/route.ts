import { requireSession } from "@/server/auth/session";
import { notFound } from "@/server/http/errors";
import { handle, json } from "@/server/http/respond";
import { getSmsTemplates } from "@/server/services/smsTemplates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function resolve(ctx: Ctx) {
  const { user } = await requireSession();
  const { id: rawId } = await ctx.params;
  if (!/^\d+$/.test(rawId)) throw notFound();
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) throw notFound();
  return { user, id };
}

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { user, id } = await resolve(ctx);
  return json(await getSmsTemplates(user, id));
});
