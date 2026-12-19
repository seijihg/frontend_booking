# Design 04: Editable SMS messages (SMS Reminder Settings)

Status: approved and implemented 2026-12-19 (branch `feat/editable-sms-messages`). Scope: let a salon owner edit the text of the three customer SMS messages (confirmation, reminder, cancellation) from the existing **SMS Reminder Settings** section of the dashboard profile page, with placeholders, live preview and reset-to-default. No behaviour changes for salons that never edit a message.

Related: `02-target-architecture.md` section 7.1 (inline SMS + reminder sweep), section 5.2 (authorization rules), section 6 (HTTP contract).

---

## 1. Current state

| Concern | Today |
|---|---|
| Message text | Three hard-coded functions in `src/server/sms/templates.ts` (`confirmationText`, `cancellationText`, `reminderText`), UTC wall-clock formatting (`YYYY-MM-DD`, `h:mm A`), blank customer name falls back to `Customer`. |
| Send paths | `sendAppointmentConfirmation` (create, time change, voice booking), `sendAppointmentCancellation` (delete, skipped for past appointments), `runReminderSweep` (cron every 15 min, claim-then-send). All call `sendSms` from `twilio.ts`, all run in `after()` or the cron job. |
| Inputs to a message | `SmsContext { customerPhone, customerName, salonName, appointmentTime }` from `loadSmsContext`; `DeletedAppointmentSnapshot { dto, customerPhone, customerName, salonName }` for cancellations. |
| Settings UI | `components/profile/DashboardView.tsx` (858 lines) renders an "SMS Reminder Settings" block with one editable field, `reminder_time_minutes`, saved through `useUpdateSalon` -> `PATCH /api/salons/{id}/`. The Edit button is shown to `user.is_owner` only. |
| Salon model | `salon_salon(id, name, phone_number, reminder_time_minutes, created, modified)`; DTO in `types/salon.ts`. |
| Pre-existing gap | `updateSalon` only checks membership (`user.salons.includes(id)`), so any staff member can PATCH `reminder_time_minutes` even though the UI hides the button. Not fixed here (see section 12), but the new write endpoints must not repeat it. |

---

## 2. Goals and non-goals

**Goals**

1. Owner edits each of the three messages per salon; staff can read them.
2. Placeholders for customer name, salon name, salon phone, date and time; the server fills them at send time with the same UTC wall-clock formatting as today.
3. Live preview with sample data and a character / SMS-segment counter so the owner sees cost and truncation risk before saving.
4. Reset any message to the built-in default.
5. Every send path (confirmation, cancellation, reminder sweep, voice-created bookings) uses the salon's current text at the moment of sending.
6. Zero migration risk: no row = default text, defaults are byte-for-byte today's strings.

**Non-goals (v1)**

- Per-customer language or multiple languages per salon.
- Rich scheduling (second reminder, follow-up after visit). The table is shaped so a new `kind` can be added later.
- WhatsApp / MMS.
- "Send me a test SMS" button: specified as an optional step 5 so it can follow without redesign.

---

## 3. Decisions

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| D1 | Store custom texts in a new table `salon_sms_template (salon_id, kind, body, updated_at, updated_by)`, PK `(salon_id, kind)`. Absent row = default. | (a) Three nullable `text` columns on `salon_salon`. (b) One `jsonb` column. | Mirrors the `user_avatar` side-table precedent and keeps the Django-named table untouched. Adding a fourth message kind is a CHECK-constraint change, not a column. Gives `updated_by`/`updated_at` for free. Columns (a) would be simpler but spread SMS concerns into the salon DTO and the permissive salon PATCH. |
| D2 | Dedicated routes `GET /api/salons/{id}/sms-templates/`, `PUT|DELETE /api/salons/{id}/sms-templates/{kind}/`, owner-only writes. | Extend `salonPatchSchema` with `sms_templates`. | Separate authorization boundary (owner only, server-enforced), separate validation (placeholder allow-list), and the salon PATCH stays `.strict()` and unchanged. Same nested-resource shape as `/api/users/{id}/avatar/`. |
| D3 | Placeholder syntax `{customer_name}` (single braces, lowercase snake_case, closed allow-list). | `{{name}}` (Liquid/Mustache), `%name%`, `[Name]`. | Familiar to non-technical users (Square, Fresha, Calendly use `{...}`), easy to type on a phone, unambiguous with a strict allow-list and rejection of any other brace. |
| D4 | Rendering is a pure function in `src/lib/sms/` shared by server and client; the client renders the preview locally, no preview endpoint. | `POST .../preview/` endpoint. | One implementation, instant preview, no extra round trip. `dayjs` + `utc` plugin are already client dependencies (`CalendarView`). |
| D5 | Validate the raw template (1..320 chars, allow-listed placeholders, no stray braces, no control characters other than newline, CRLF normalised to LF). Rendered length is informational only. | Hard cap at 160; cap on rendered length. | Names vary per customer, so a rendered-length cap would be unpredictable. 320 = two GSM-7 segments, enough for any sensible salon message. The counter warns about segments and UCS-2 (emoji, curly quotes) before saving. |
| D6 | Templates are read at send time, per send (one query per appointment, cached per salon within one reminder sweep). | Snapshot the text onto the appointment at booking. | Owner expects an edit to apply to the next SMS. Reminders can be claimed long after booking. Cost is one indexed PK lookup inside `after()`. |
| D7 | Defaults live in `src/lib/sms/defaults.ts` as templates; `templates.ts` keeps its three exported functions (now `render(default or custom)`), so `templates.test.ts` stays green. | Rewrite callers to a single `renderMessage(kind, ctx)`. | Smallest diff; existing tests prove the defaults did not drift. |
| D8 | UI lives in a new client component `components/profile/SmsMessagesSettings.tsx` rendered inside the existing SMS Reminder Settings block; `DashboardView.tsx` gets ~10 lines. | Inline in `DashboardView.tsx`; a new `/settings/sms` page. | `DashboardView` is already 858 lines. The user asked for it *under* SMS Reminder Settings, so no new route. |

---

## 4. Data model

### 4.1 Migration `0004_add_salon_sms_template` (hand-written, idempotent)

```sql
CREATE TABLE IF NOT EXISTS salon_sms_template (
  salon_id   bigint      NOT NULL REFERENCES salon_salon(id) ON DELETE CASCADE,
  kind       varchar(32) NOT NULL
             CHECK (kind IN ('confirmation', 'reminder', 'cancellation')),
  body       text        NOT NULL
             CHECK (char_length(body) BETWEEN 1 AND 320),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by bigint      REFERENCES user_extendeduser(id) ON DELETE SET NULL,
  PRIMARY KEY (salon_id, kind)
);
```

Created with `drizzle-kit generate --custom --name add_salon_sms_template`; then add `salonSmsTemplate` to `src/server/db/schema.ts` by hand (never `db:pull`, it reorders the file). Apply with `yarn db:migrate` locally (compose on 5433) and on Neon via `NEON_DIRECT_URL`.

`deleteSalon` already deletes child rows explicitly inside a transaction; the cascade makes the new table need no change there.

### 4.2 Drizzle schema addition

```ts
export const salonSmsTemplate = pgTable("salon_sms_template", {
  salonId: bigint("salon_id", { mode: "number" }).notNull()
    .references(() => salonSalon.id, { onDelete: "cascade" }),
  kind: varchar({ length: 32 }).notNull(),
  body: text().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
  updatedBy: bigint("updated_by", { mode: "number" })
    .references(() => userExtendeduser.id, { onDelete: "set null" }),
}, (t) => [primaryKey({ columns: [t.salonId, t.kind] })]);
```

---

## 5. Template language and rendering (`src/lib/sms/`, no `server-only`)

### 5.1 Kinds, placeholders, defaults (`defaults.ts`)

```ts
export const SMS_TEMPLATE_KINDS = ["confirmation", "reminder", "cancellation"] as const;
export type SmsTemplateKind = (typeof SMS_TEMPLATE_KINDS)[number];

export const SMS_PLACEHOLDERS = {
  customer_name: "Customer's full name (\"Customer\" when blank)",
  salon_name:    "Salon name",
  salon_phone:   "Salon phone number",
  date:          "Appointment date, e.g. 2026-12-01",
  time:          "Appointment time, e.g. 2:30 PM",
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
```

### 5.2 Renderer (`render.ts`)

```ts
export type SmsVars = Record<SmsPlaceholder, string>;

export function buildSmsVars(ctx: {
  customerName: string; salonName: string; salonPhone: string; appointmentTime: string;
}): SmsVars;
// customer_name -> ctx.customerName || "Customer"
// date -> dayjs.utc(appointmentTime).format("YYYY-MM-DD"), time -> format("h:mm A")  (UTC wall-clock, as today)

export function renderSmsTemplate(body: string, vars: SmsVars): string;
// Replaces every {name} in the allow-list; leaves any other text untouched (validation already rejected it).
```

The renderer never throws. Server callers wrap it: if a custom body renders to whitespace (cannot happen after validation, defensive) they fall back to the default and `console.warn`.

### 5.3 Segment counter (`segments.ts`)

```ts
export function countSmsSegments(text: string): {
  encoding: "GSM-7" | "UCS-2"; length: number; segments: number;
};
```

GSM-7 basic set plus extension table (extension characters such as `€ [ ] { } ~ \ ^ |` count as 2). Single segment 160 (GSM-7) / 70 (UCS-2); concatenated 153 / 67 per segment. Any character outside GSM-7 flips the whole message to UCS-2. Used only by the UI counter.

### 5.4 Validation (`src/lib/validation/smsTemplate.ts`, zod)

```ts
export const smsTemplateKindSchema = z.enum(SMS_TEMPLATE_KINDS);
export const smsTemplateBodySchema = z.string()
  .transform(s => s.replace(/\r\n?/g, "\n").trim())
  .pipe(z.string()
    .min(1, "Message cannot be empty.")
    .max(SMS_TEMPLATE_MAX_LENGTH, `Message must be ${SMS_TEMPLATE_MAX_LENGTH} characters or fewer.`)
    .refine(noControlChars, "Message contains unsupported control characters.")
    .superRefine(placeholdersAllowed)); // every "{...}" must be an allow-listed name; any stray "{" or "}" fails
export const smsTemplatePutSchema = z.object({ body: smsTemplateBodySchema }).strict();
```

Placeholder error message: `Unknown placeholder {foo}. Allowed: {customer_name}, {salon_name}, {salon_phone}, {date}, {time}.` Field errors are DRF-shaped (`{ body: ["..."] }`) through the existing `zodToFieldErrors`.

---

## 6. Server

### 6.1 Service `src/server/services/smsTemplates.ts`

```ts
type Actor = Pick<UserDto, "id" | "salons" | "is_owner">;

export type SmsTemplateDto = {
  kind: SmsTemplateKind;
  body: string;          // custom body or default
  is_custom: boolean;
  default_body: string;
  updated_at: string | null;   // ISO, null for default
};
export type SmsTemplatesDto = {
  placeholders: SmsPlaceholder[];
  templates: Record<SmsTemplateKind, SmsTemplateDto>;
};

export async function getSmsTemplates(user: Actor, salonId: number): Promise<SmsTemplatesDto>;
// membership check -> notFound(); any member may read

export async function setSmsTemplate(user: Actor, salonId: number, kind: SmsTemplateKind, body: string): Promise<SmsTemplatesDto>;
// membership -> 404 first (hides existence), then !is_owner -> 403; upsert ON CONFLICT (salon_id, kind) DO UPDATE SET body, updated_at = now(), updated_by = user.id

export async function resetSmsTemplate(user: Actor, salonId: number, kind: SmsTemplateKind): Promise<SmsTemplatesDto>;
// same checks; DELETE row; idempotent (deleting a default is a no-op, still 200)

/** Not tenancy-scoped: for send paths only. Fills missing kinds with defaults. */
export async function loadSalonSmsTemplates(salonId: number): Promise<Record<SmsTemplateKind, string>>;
```

### 6.2 Routes

| Method | Path | Auth | Response |
|---|---|---|---|
| `GET` | `/api/salons/{id}/sms-templates/` | session, salon member | `200 SmsTemplatesDto` |
| `PUT` | `/api/salons/{id}/sms-templates/{kind}/` | session, member, **owner** | `200 SmsTemplatesDto` (full set, so the client replaces its cache in one step) |
| `DELETE` | `/api/salons/{id}/sms-templates/{kind}/` | session, member, **owner** | `200 SmsTemplatesDto` (not 204, same reason; mirrors avatar `DELETE` returning the user DTO) |

Errors: `401` no session, `404` non-member or non-numeric id or unknown `kind`, `403` member but not owner, `400 { body: [...] }` validation. Files: `src/app/api/salons/[id]/sms-templates/route.ts` and `.../[kind]/route.ts`, `runtime = "nodejs"`, `dynamic = "force-dynamic"`, same `resolve(ctx)` pattern as `salons/[id]/route.ts`; `kind` parsed with `smsTemplateKindSchema.safeParse` -> 404 on failure.

### 6.3 Send paths

```
appointment create/patch/voice ──after()──▶ sendAppointmentConfirmation(id)
appointment delete ─────────────after()──▶ sendAppointmentCancellation(snapshot)
cron /api/jobs/reminders ────────────────▶ runReminderSweep(repo, sendSms)
                                                │
                                                ▼
                               loadSmsContext / snapshot  (+ salonId, salonPhone)
                               loadSalonSmsTemplates(salonId)   ← new, default when no row
                               renderSmsTemplate(body, buildSmsVars(ctx))
                                                │
                                                ▼
                                             sendSms(to, text)
```

Changes:

- `SmsContext` and `DeletedAppointmentSnapshot` gain `salonId: number` and `salonPhone: string` (`salon_salon.phone_number` is already joined in `loadSmsContext`; the delete path reads the salon before deleting).
- `templates.ts`: `confirmationText(ctx, template = DEFAULT_SMS_TEMPLATES.confirmation)` etc. The functions become thin wrappers over `renderSmsTemplate(template, buildSmsVars(ctx))`. Existing tests unchanged and still pass; `ctx` for `cancellationText` now accepts the full context (name and salon become usable in a custom cancellation text).
- `sendAppointmentConfirmation` / `sendAppointmentCancellation`: load templates after the existing skip checks (no phone, past appointment) so a skipped send costs no extra query.
- `ReminderRepo` gains `loadTemplates(salonId): Promise<Record<SmsTemplateKind, string>>`; `runReminderSweep` memoises results per `salonId` in a `Map` for the duration of one sweep. The fake repo in `reminders.test.ts` returns defaults.
- Voice chat route is unchanged: it already calls `sendAppointmentConfirmation`.

### 6.4 Security

- Writes are owner-only **on the server** (`forbidden()`), independent of the UI hiding the button.
- Membership is checked before ownership so a non-member gets 404, never a 403 that leaks the salon id.
- Template text is only ever interpolated by the allow-list replacer; no `eval`, no format strings, no HTML. The preview is React text, auto-escaped.
- Body length is capped both in zod and by the DB CHECK, so a bypassed client cannot store a 10 KB message that costs 60 segments.
- `updated_by` records who changed a message for support questions; it is not exposed in the DTO (v1).

---

## 7. Client

### 7.1 Types, API, hooks (three-layer convention)

- `src/types/smsTemplate.ts`: `SmsTemplateKind`, `SmsTemplateDto`, `SmsTemplatesDto` (mirrors section 6.1), re-exporting the kind/placeholder constants from `src/lib/sms/defaults.ts`.
- `src/api/smsTemplateApi.ts`: `getSmsTemplates(salonId)`, `putSmsTemplate(salonId, kind, body)`, `deleteSmsTemplate(salonId, kind)`; `credentials: "include"`, trailing slashes, throw `Error` whose message is the first `body` field error when the response is a 400, otherwise the `detail` or status text.
- `src/hooks/useSmsTemplates.ts`: add `smsTemplates: (id) => [...salonKeys.detail(id), "sms-templates"]` to `salonKeys` in `useSalon.ts`; `useSmsTemplates(salonId)` (`enabled: !!salonId`, staleTime 5 min like `useGetSalon`), `useUpdateSmsTemplate(salonId)` and `useResetSmsTemplate(salonId)` mutations that `setQueryData(smsTemplates(salonId), response)` on success (the response is the full set).

### 7.2 Component `components/profile/SmsMessagesSettings.tsx`

Rendered by `DashboardView` directly under the reminder-time block inside the "SMS Reminder Settings" section (`<SmsMessagesSettings salonId={salonId} salon={salon} canEdit={!!user?.is_owner} onNotify={setAlertState} />`). Reuses the section's visual language (Tailwind UI, `lucide-react` icons, indigo accents) and the shared `Alert` for success/error.

```
SMS Reminder Settings                                   [Edit]
Send reminder SMS … before their appointment: 1 hour

Messages
┌ Confirmation  · Sent when a booking is made or moved ─ Default ─ [Edit] ┐
│ ╭────────────────────────────────────────────────────────────────╮     │
│ │ Hi Ada, Your appointment at Lich Nails has been confirmed for  │     │
│ │ 2026-12-20 at 2:30 PM. See you soon!                           │     │
│ ╰────────────────────────────────────────────────────────────────╯     │
└──────────────────────────────────────────────────────────────────────────┘
┌ Reminder      · Sent 1 hour before the appointment  ─ Customised ─ [Edit] ┐
│ … preview …                                                               │
└──────────────────────────────────────────────────────────────────────────┘
┌ Cancellation  · Sent when a future appointment is deleted ─ Default ─ [Edit] ┐
│ … preview …                                                                  │
└──────────────────────────────────────────────────────────────────────────────┘
```

Editing state (one card at a time; opening another card cancels the first with no prompt if unchanged, else asks):

```
┌ Reminder ──────────────────────────────────────────────────────────────┐
│ Message                                                                │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │ Hi {customer_name}, see you at {time} today at {salon_name}.      │ │
│ │ Call {salon_phone} to reschedule.                                  │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│ Insert: [customer name] [salon name] [salon phone] [date] [time]       │
│ 98 / 320 characters · 1 SMS segment                                    │
│                                                                        │
│ Preview                                                                │
│ ╭────────────────────────────────────────────────────────────────────╮ │
│ │ Hi Ada, see you at 2:30 PM today at Lich Nails. Call +44… to       │ │
│ │ reschedule.                                                        │ │
│ ╰────────────────────────────────────────────────────────────────────╯ │
│ ⚠ This message does not mention the appointment {time}.   (soft, if absent) │
│                                                                        │
│ [Save]  [Reset to default]  [Cancel]                                   │
└────────────────────────────────────────────────────────────────────────┘
```

Behaviour:

- **Textarea**: `maxLength={320}`, 3-6 rows auto-grow, `aria-describedby` pointing at the counter and any error.
- **Insert chips**: buttons that insert `{name}` at the caret (track `selectionStart` via ref), then refocus the textarea.
- **Counter**: from `countSmsSegments(renderedPreview)`. Grey at 1 segment; amber at 2+ segments or UCS-2 with the hint "Contains characters (e.g. emoji or curly quotes) that shorten each SMS to 70 characters."; red at >320 raw characters (Save disabled).
- **Preview**: `renderSmsTemplate(draft, sampleVars)` where sample = `{ customer_name: "Ada", salon_name: salon.name, salon_phone: salon.phone_number, date/time: today at 14:30 UTC wall-clock }`. Rendered as text in a chat-bubble box.
- **Soft warnings** (never block Save): reminder without `{time}`; confirmation without `{date}` or `{time}`; cancellation without `{date}`.
- **Client-side validation** mirrors the zod schema (same `src/lib/validation/smsTemplate.ts`, imported directly since it is plain zod) so unknown placeholders are flagged while typing; the server remains authoritative.
- **Save**: disabled when invalid, unchanged, or a mutation is pending; on success close the editor and `onNotify({type:"success", message:"Reminder message updated."})`; on failure keep the editor open and show the error both inline and via the Alert.
- **Reset to default**: shown only when `is_custom`; first click turns into "Confirm reset" for 5 s (same pattern as destructive inline actions), second click calls the reset mutation, notifies "Reminder message reset to default."
- **Cancel**: discard draft, close.
- **Read-only** (staff): same cards with previews and badges, no Edit, a one-line note "Only the salon owner can change these messages."
- **Loading**: three skeleton cards. **Error**: inline "Could not load SMS messages." with a Retry button that calls `refetch`.
- Order of cards follows the appointment lifecycle: Confirmation, Reminder, Cancellation. The Reminder description interpolates the current `reminder_time_minutes` label so the two settings read as one feature.

---

## 8. Edge cases

| Case | Handling |
|---|---|
| Owner edits reminder text after reminders were already *claimed* in the current sweep | Text is read per send inside the sweep, so the new text applies to anything not yet sent; claimed-and-sent messages are unaffected. |
| Customer with blank name | `{customer_name}` -> `Customer`, same as today. |
| Salon with blank phone | `{salon_phone}` -> empty string; UI soft-warns when the template uses it and `salon.phone_number` is empty. |
| Emoji / non-GSM characters | Allowed; counter flips to UCS-2 and warns. Twilio handles encoding. |
| `{Customer_Name}`, `{name}`, stray `{` | Rejected at validation with the allow-list message, client and server. |
| CRLF from Windows paste | Normalised to LF before validation and storage. |
| Two owners edit at once | Last write wins; `updated_at` is returned and shown as "Last changed …" on custom cards. Acceptable for a single-salon business. |
| Salon deleted | Rows cascade. |
| Rendered message > 320 chars because of a long name | Allowed (informational only); the counter uses the sample preview to make this visible. |
| Twilio unconfigured locally | Unchanged: `sendSms` returns `"skipped"`; the rendered text is still logged at info level so a developer can see the custom template take effect. |

---

## 9. Testing

Unit (vitest, node env, `src/**/*.test.ts`):

- `src/lib/sms/render.test.ts`: each placeholder substituted; repeated placeholders; unknown text left intact; blank name fallback; `DEFAULT_SMS_TEMPLATES` rendered with the fixture from `templates.test.ts` equals today's three strings exactly.
- `src/lib/sms/segments.test.ts`: 160/161 GSM-7 boundary, 153-per-segment concatenation, one emoji flips to UCS-2 70/67, extension characters count double.
- `src/lib/validation/smsTemplate.test.ts`: empty, 320 vs 321, unknown placeholder, stray brace, uppercase placeholder, CRLF normalisation, control character rejection, newline accepted.
- `src/server/sms/templates.test.ts`: unchanged (regression guard for defaults) plus one case per function with a custom template.
- `src/server/sms/appointments.test.ts`: confirmation and cancellation use the salon's custom text when present, default otherwise (templates loader injected or mocked with `vi.mock`, as the file already does for its dependencies).
- `src/server/sms/reminders.test.ts`: fake repo returns a custom reminder for one salon; sweep sends custom for that salon's appointments and default for others; `loadTemplates` called once per salon per sweep.
- Services and routes: the repo has no DB-backed unit tests. Verify manually against the compose database: GET as owner and staff (200), PUT as staff (403), PUT for a salon the user is not in (404), PUT with `{foo}` (400 with the allow-list message), DELETE twice (200, 200), then book an appointment with Twilio configured and confirm the custom text arrives.

Quality gate per step, as always: `yarn typecheck`, `yarn lint`, `yarn test` green.

---

## 10. Implementation plan (one engineer step each, architect reviews)

| Step | Branch | Contents | Done when |
|---|---|---|---|
| 1 | `feat/sms-template-lib` | `src/lib/sms/{defaults,render,segments}.ts`, `src/lib/validation/smsTemplate.ts`, tests in 9. `templates.ts` rewired to the renderer with default templates. No DB, no UI. | All new tests plus the untouched `templates.test.ts` pass; `confirmationText`/`cancellationText`/`reminderText` outputs are byte-identical to before. |
| 2 | `feat/sms-template-storage` | Migration 0004, `schema.ts` entry, `services/smsTemplates.ts`, the two route files, section 6.2 error semantics. | Manual checks in section 9 pass against the local DB; `yarn db:migrate` is idempotent when re-run. |
| 3 | `feat/sms-template-sending` | `SmsContext`/snapshot gain `salonId`, `salonPhone`; senders and `ReminderRepo.loadTemplates` use `loadSalonSmsTemplates`; per-sweep memo. | `appointments.test.ts` and `reminders.test.ts` cover custom-vs-default; a booking against a salon with a custom confirmation sends the custom text (Twilio or info log). |
| 4 | `feat/sms-template-ui` | `types/smsTemplate.ts`, `api/smsTemplateApi.ts`, `hooks/useSmsTemplates.ts` (+ `salonKeys.smsTemplates`), `components/profile/SmsMessagesSettings.tsx`, ~10-line integration in `DashboardView.tsx`. | Owner can edit, preview, save and reset each message from `/dashboard`; staff see read-only cards; counter and warnings behave as in 7.2; Alert messages shown. |
| 5 (optional) | `feat/sms-template-test-send` | `POST /api/salons/{id}/sms-templates/{kind}/test/` renders the sample and `sendSms`s it to the caller's own `phone_number`; owner only; 3 per user per hour via the existing in-memory limiter pattern; "Send test to my phone" button in the editor. | Owner receives the test SMS; fourth call within an hour returns 429. |

Commit messages: `feat(sms): add shared template renderer and defaults`, `feat(sms): store per-salon message templates`, `feat(sms): send appointment SMS from salon templates`, `feat(dashboard): editable SMS messages under reminder settings`, `feat(sms): send a test SMS from the template editor`.

Rollout: no feature flag needed. Step 2 adds an empty table; steps 1 and 3 send identical text until an owner edits something. Migration 0004 must be applied to Neon before step 3 is deployed (the sender queries the table).

---

## 11. Confirmed decisions (owner, 2026-12-19)

1. **Placeholder syntax**: `{customer_name}` single braces.
2. **Who can read**: staff see messages read-only; only owners write.
3. **Length cap**: 320 characters with the segment warning.
4. **Extra placeholder** `{salon_phone}`: included.
5. **Test SMS** (step 5) ships in the same release as steps 1 to 4.

Delivery: one branch `feat/editable-sms-messages`, one commit per step, one pull request.

---

## 12. Follow-up outside this design

- `updateSalon` lets any salon member PATCH `name`, `phone_number`, `addresses` and `reminder_time_minutes`; the UI hides Edit from staff but the server does not enforce it. Recommend a one-line `if (!user.is_owner) throw forbidden()` in `updateSalon` on its own branch (`fix/salon-patch-owner-only`), after confirming staff should not edit the address.
- `src/api/salonApi.ts` has a stray `console.log(data)` in `updateSalon`; remove when touching the file.
