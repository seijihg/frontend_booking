"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import { AlertTriangle, Loader2, MessageSquare, Send } from "lucide-react";
import {
  useResetSmsTemplate,
  useSendSmsTemplateTest,
  useSmsTemplates,
  useUpdateSmsTemplate,
} from "@/hooks/useSmsTemplates";
import { buildSmsVars, renderSmsTemplate } from "@/lib/sms/render";
import { countSmsSegments } from "@/lib/sms/segments";
import { SMS_TEMPLATE_MAX_LENGTH } from "@/lib/sms/defaults";
import { smsTemplateBodySchema } from "@/lib/validation/smsTemplate";
import type { Salon } from "@/types/salon";
import {
  SMS_TEMPLATE_KINDS,
  type SmsPlaceholder,
  type SmsTemplateDto,
  type SmsTemplateKind,
} from "@/types/smsTemplate";

dayjs.extend(utc);

type Notify = (s: {
  show: true;
  type: "success" | "error";
  message: string;
}) => void;

interface Props {
  salonId: number;
  salon: Salon | undefined;
  canEdit: boolean;
  onNotify: Notify;
}

// Same labels as reminderOptions in DashboardView.
const REMINDER_LABELS: Record<number, string> = {
  15: "15 minutes",
  30: "30 minutes",
  60: "1 hour",
  120: "2 hours",
  1440: "1 day (24 hours)",
};

const KIND_TITLES: Record<SmsTemplateKind, string> = {
  confirmation: "Confirmation",
  reminder: "Reminder",
  cancellation: "Cancellation",
};

const CHIPS: { placeholder: SmsPlaceholder; label: string }[] = [
  { placeholder: "customer_name", label: "customer name" },
  { placeholder: "salon_name", label: "salon name" },
  { placeholder: "salon_phone", label: "salon phone" },
  { placeholder: "date", label: "date" },
  { placeholder: "time", label: "time" },
];

function describeKind(kind: SmsTemplateKind, reminderMinutes?: number): string {
  switch (kind) {
    case "confirmation":
      return "Sent when a booking is made or moved";
    case "reminder": {
      const label =
        reminderMinutes === undefined
          ? undefined
          : (REMINDER_LABELS[reminderMinutes] ?? `${reminderMinutes} minutes`);
      return label
        ? `Sent ${label} before the appointment`
        : "Sent before the appointment";
    }
    case "cancellation":
      return "Sent when a future appointment is deleted";
  }
}

function softWarnings(
  kind: SmsTemplateKind,
  draft: string,
  salonPhone: string
): string[] {
  const warnings: string[] = [];
  if (kind === "reminder" && !draft.includes("{time}")) {
    warnings.push("This message does not mention the appointment {time}.");
  }
  if (
    kind === "confirmation" &&
    (!draft.includes("{date}") || !draft.includes("{time}"))
  ) {
    warnings.push("This message should mention the appointment {date} and {time}.");
  }
  if (kind === "cancellation" && !draft.includes("{date}")) {
    warnings.push("This message does not mention the appointment {date}.");
  }
  if (draft.includes("{salon_phone}") && !salonPhone) {
    warnings.push(
      "This message uses {salon_phone} but the salon has no phone number set."
    );
  }
  return warnings;
}

function PreviewBubble({ text }: { text: string }) {
  return (
    <div className="rounded-2xl rounded-bl-sm bg-gray-100 px-3 py-2 text-sm text-gray-800 whitespace-pre-wrap break-words">
      {text}
    </div>
  );
}

interface EditorProps {
  template: SmsTemplateDto;
  draft: string;
  setDraft: (v: string) => void;
  salonPhone: string;
  sampleVars: ReturnType<typeof buildSmsVars>;
  onSave: (body: string) => Promise<void>;
  onReset: () => Promise<void>;
  onSendTest: (body: string) => Promise<void>;
  isSendingTest: boolean;
  onCancel: () => void;
  isPending: boolean;
  error: string | null;
}

function Editor({
  template,
  draft,
  setDraft,
  salonPhone,
  sampleVars,
  onSave,
  onReset,
  onSendTest,
  isSendingTest,
  onCancel,
  isPending,
  error,
}: EditorProps) {
  const { kind } = template;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef<number | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  // Confirm-reset reverts after 5 seconds.
  useEffect(() => {
    if (!confirmingReset) return;
    const t = setTimeout(() => setConfirmingReset(false), 5000);
    return () => clearTimeout(t);
  }, [confirmingReset]);

  // Restore the caret after an inserted placeholder re-renders the textarea.
  useEffect(() => {
    if (caretRef.current !== null && textareaRef.current) {
      const pos = caretRef.current;
      caretRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos, pos);
    }
  }, [draft]);

  const parsed = smsTemplateBodySchema.safeParse(draft);
  const validationError = parsed.success
    ? null
    : (parsed.error.issues[0]?.message ?? "Invalid message.");
  const normalised = parsed.success ? parsed.data : draft;
  const unchanged = normalised === template.body;
  const overLimit = draft.length > SMS_TEMPLATE_MAX_LENGTH;

  const preview = renderSmsTemplate(draft, sampleVars);
  const counter = countSmsSegments(preview);
  const multiSegment = counter.encoding === "UCS-2" || counter.segments > 1;
  const warnings = softWarnings(kind, draft, salonPhone);

  const counterId = `sms-${kind}-counter`;
  const errorId = `sms-${kind}-error`;
  const shownError = error ?? validationError;
  const rows = Math.min(6, Math.max(3, draft.split("\n").length, Math.ceil(draft.length / 60)));

  const insert = (placeholder: SmsPlaceholder) => {
    const el = textareaRef.current;
    const token = `{${placeholder}}`;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + token + draft.slice(end);
    if (next.length > SMS_TEMPLATE_MAX_LENGTH) return;
    caretRef.current = start + token.length;
    setDraft(next);
  };

  const counterColour = overLimit
    ? "text-red-600"
    : multiSegment
    ? "text-amber-600"
    : "text-gray-500";

  return (
    <div className="mt-3 space-y-3">
      <div>
        <label
          htmlFor={`sms-${kind}-body`}
          className="block text-sm text-gray-600 mb-1"
        >
          Message
        </label>
        <textarea
          id={`sms-${kind}-body`}
          ref={textareaRef}
          value={draft}
          rows={rows}
          maxLength={SMS_TEMPLATE_MAX_LENGTH}
          onChange={(e) => setDraft(e.target.value)}
          aria-invalid={!!shownError}
          aria-describedby={shownError ? `${counterId} ${errorId}` : counterId}
          className="block w-full rounded-md border-0 py-2 px-3 text-gray-900 ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-indigo-600 sm:text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-500">Insert:</span>
        {CHIPS.map((chip) => (
          <button
            key={chip.placeholder}
            type="button"
            onClick={() => insert(chip.placeholder)}
            className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div id={counterId} className={`text-xs ${counterColour}`}>
        <p>
          {draft.length} / {SMS_TEMPLATE_MAX_LENGTH} characters ·{" "}
          {counter.segments} SMS segment{counter.segments === 1 ? "" : "s"}
        </p>
        {counter.encoding === "UCS-2" && (
          <p>
            Contains characters (e.g. emoji or curly quotes) that shorten each
            SMS to 70 characters.
          </p>
        )}
      </div>

      {shownError && (
        <p id={errorId} role="alert" className="text-xs text-red-600">
          {shownError}
        </p>
      )}

      <div>
        <p className="text-xs font-medium text-gray-500 mb-1">Preview</p>
        <PreviewBubble text={preview} />
      </div>

      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-1.5 text-xs text-amber-700">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>{w}</span>
        </p>
      ))}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onSave(normalised)}
          disabled={isPending || !!validationError || overLimit || unchanged}
          className="inline-flex items-center px-3 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Saving...
            </>
          ) : (
            "Save"
          )}
        </button>
        {template.is_custom && (
          <button
            type="button"
            disabled={isPending}
            onClick={async () => {
              if (!confirmingReset) {
                setConfirmingReset(true);
                return;
              }
              setConfirmingReset(false);
              await onReset();
            }}
            className={`px-3 py-2 text-sm font-medium rounded-md border focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 ${
              confirmingReset
                ? "text-red-700 bg-red-50 border-red-300 hover:bg-red-100"
                : "text-gray-700 bg-white border-gray-300 hover:bg-gray-50"
            }`}
          >
            {confirmingReset ? "Confirm reset" : "Reset to default"}
          </button>
        )}
        <button
          type="button"
          onClick={() => onSendTest(normalised)}
          disabled={
            isPending ||
            isSendingTest ||
            !!validationError ||
            overLimit ||
            draft.trim() === ""
          }
          className="inline-flex items-center px-3 py-2 text-sm font-medium text-gray-700 bg-white rounded-md border border-gray-300 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSendingTest ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Sending...
            </>
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" aria-hidden="true" />
              Send test to my phone
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isPending}
          className="px-3 py-2 text-sm font-medium text-gray-700 bg-white rounded-md border border-gray-300 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function SmsMessagesSettings({
  salonId,
  salon,
  canEdit,
  onNotify,
}: Props) {
  const { data, isLoading, isError, refetch } = useSmsTemplates(salonId);
  const updateMutation = useUpdateSmsTemplate(salonId);
  const resetMutation = useResetSmsTemplate(salonId);
  const testMutation = useSendSmsTemplateTest(salonId);

  const [editing, setEditing] = useState<{
    kind: SmsTemplateKind;
    draft: string;
  } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const salonPhone = salon?.phone_number ?? "";
  const sampleVars = useMemo(
    () =>
      buildSmsVars({
        customerName: "Ada",
        salonName: salon?.name ?? "Your salon",
        salonPhone,
        appointmentTime: dayjs
          .utc()
          .hour(14)
          .minute(30)
          .second(0)
          .millisecond(0)
          .toISOString(),
      }),
    [salon?.name, salonPhone]
  );

  const isPending =
    updateMutation.isPending ||
    resetMutation.isPending ||
    testMutation.isPending;

  const startEditing = (template: SmsTemplateDto) => {
    if (editing && editing.kind !== template.kind) {
      const current = data?.templates[editing.kind];
      const dirty = current && editing.draft !== current.body;
      if (
        dirty &&
        !window.confirm("Discard your unsaved changes to the other message?")
      ) {
        return;
      }
    }
    setEditError(null);
    setEditing({ kind: template.kind, draft: template.body });
  };

  const handleSave = async (kind: SmsTemplateKind, body: string) => {
    setEditError(null);
    try {
      await updateMutation.mutateAsync({ kind, body });
      setEditing(null);
      onNotify({
        show: true,
        type: "success",
        message: `${KIND_TITLES[kind]} message updated.`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to update message.";
      setEditError(message);
      onNotify({ show: true, type: "error", message });
    }
  };

  const handleReset = async (kind: SmsTemplateKind) => {
    setEditError(null);
    try {
      await resetMutation.mutateAsync(kind);
      setEditing(null);
      onNotify({
        show: true,
        type: "success",
        message: `${KIND_TITLES[kind]} message reset to default.`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to reset message.";
      setEditError(message);
      onNotify({ show: true, type: "error", message });
    }
  };

  const handleSendTest = async (kind: SmsTemplateKind, body: string) => {
    try {
      const result = await testMutation.mutateAsync({ kind, body });
      if (result.status === "sent") {
        onNotify({
          show: true,
          type: "success",
          message: `Test message sent to ${result.to}.`,
        });
      } else {
        onNotify({
          show: true,
          type: "error",
          message:
            result.status === "skipped"
              ? "SMS is not configured on this server, so no test was sent."
              : "The SMS provider rejected the test message.",
        });
      }
    } catch (err) {
      onNotify({
        show: true,
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to send test message.",
      });
    }
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <MessageSquare className="h-4 w-4 text-indigo-600" aria-hidden="true" />
        <h4 className="text-sm font-medium text-gray-900">Messages</h4>
      </div>

      {isLoading && (
        <div className="space-y-3" aria-label="Loading SMS messages">
          {SMS_TEMPLATE_KINDS.map((kind) => (
            <div
              key={kind}
              className="animate-pulse rounded-md ring-1 ring-inset ring-gray-200 p-4"
            >
              <div className="h-4 w-1/3 rounded bg-gray-200" />
              <div className="mt-3 h-12 rounded-2xl bg-gray-100" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-md bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
          <span>Could not load SMS messages.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1.5 text-sm font-medium text-red-800 bg-white rounded-md border border-red-300 hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      )}

      {data && (
        <div className="space-y-3">
          {SMS_TEMPLATE_KINDS.map((kind) => {
            const template = data.templates[kind];
            const isEditing = editing?.kind === kind;
            return (
              <div
                key={kind}
                className="rounded-md ring-1 ring-inset ring-gray-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h5 className="text-sm font-medium text-gray-900">
                      {KIND_TITLES[kind]}
                    </h5>
                    <p className="text-xs text-gray-500">
                      {describeKind(kind, salon?.reminder_time_minutes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        template.is_custom
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {template.is_custom ? "Customised" : "Default"}
                    </span>
                    {template.is_custom && template.updated_at && (
                      <span className="text-xs text-gray-500">
                        Last changed{" "}
                        {dayjs(template.updated_at).format("D MMM YYYY")}
                      </span>
                    )}
                    {canEdit && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditing(template)}
                        className="text-sm text-indigo-600 hover:text-indigo-500"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && editing ? (
                  <Editor
                    template={template}
                    draft={editing.draft}
                    setDraft={(draft) => {
                      setEditError(null);
                      setEditing((prev) => (prev ? { ...prev, draft } : prev));
                    }}
                    salonPhone={salonPhone}
                    sampleVars={sampleVars}
                    onSave={(body) => handleSave(kind, body)}
                    onReset={() => handleReset(kind)}
                    onSendTest={(body) => handleSendTest(kind, body)}
                    isSendingTest={testMutation.isPending}
                    onCancel={() => {
                      setEditError(null);
                      setEditing(null);
                    }}
                    isPending={isPending}
                    error={editError}
                  />
                ) : (
                  <div className="mt-3">
                    <PreviewBubble
                      text={renderSmsTemplate(template.body, sampleVars)}
                    />
                  </div>
                )}
              </div>
            );
          })}
          {!canEdit && (
            <p className="text-xs text-gray-500 italic">
              Only the salon owner can change these messages.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
