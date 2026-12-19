import "server-only";

import { DEFAULT_SMS_TEMPLATES, type SmsTemplateKind } from "@/lib/sms/defaults";
import { buildSmsVars, renderSmsTemplate } from "@/lib/sms/render";

type TemplateCtx = {
  customerName: string;
  salonName: string;
  salonPhone: string;
  appointmentTime: string;
};

function render(kind: SmsTemplateKind, ctx: TemplateCtx, template: string): string {
  const vars = buildSmsVars(ctx);
  const text = renderSmsTemplate(template, vars);
  if (text.trim() === "") {
    console.warn("[sms] empty rendered template, using default", { kind });
    return renderSmsTemplate(DEFAULT_SMS_TEMPLATES[kind], vars);
  }
  return text;
}

/** Times are UTC wall-clock, never converted to local. */
export function confirmationText(
  args: { customerName: string; salonName: string; salonPhone?: string; appointmentTime: string },
  template: string = DEFAULT_SMS_TEMPLATES.confirmation
): string {
  return render("confirmation", { ...args, salonPhone: args.salonPhone ?? "" }, template);
}

export function cancellationText(
  args: {
    customerName?: string;
    salonName?: string;
    salonPhone?: string;
    appointmentTime: string;
  },
  template: string = DEFAULT_SMS_TEMPLATES.cancellation
): string {
  return render(
    "cancellation",
    {
      ...args,
      customerName: args.customerName ?? "",
      salonName: args.salonName ?? "",
      salonPhone: args.salonPhone ?? "",
    },
    template
  );
}

export function reminderText(
  args: { customerName: string; salonName: string; salonPhone?: string; appointmentTime: string },
  template: string = DEFAULT_SMS_TEMPLATES.reminder
): string {
  return render("reminder", { ...args, salonPhone: args.salonPhone ?? "" }, template);
}
