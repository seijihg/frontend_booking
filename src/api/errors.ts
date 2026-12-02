export class ApiClientError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.body = body;
  }
}

const FIELD_LABELS: Record<string, string> = {
  avatar: "Photo",
  appointment_time: "Appointment time",
  end_time: "End time",
  customer: "Customer",
  salon: "Salon",
  column_id: "Column",
  comment: "Comment",
  full_name: "Name",
  phone_number: "Phone number",
  salon_ids: "Salon",
};

const DETAIL_BY_STATUS: Record<number, string> = {
  401: "Your session has expired. Please log in again.",
  403: "You do not have permission to do this.",
  404: "This record no longer exists. Refresh the page and try again.",
  500: "Something went wrong on the server. Please try again.",
};

function labelFor(key: string): string {
  if (key === "non_field_errors") return "";
  const known = FIELD_LABELS[key];
  if (known) return known;
  const spaced = key.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function toMessages(value: unknown): string[] | null {
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
    return value as string[];
  }
  return null;
}

export function formatApiErrorBody(
  status: number,
  body: unknown,
  fallback: string
): string {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return fallback;
  }
  const record = body as Record<string, unknown>;

  if (typeof record.detail === "string") {
    return DETAIL_BY_STATUS[status] ?? record.detail;
  }

  const entries = Object.entries(record);
  if (entries.length === 0) return fallback;

  const parsed: [string, string[]][] = [];
  for (const [key, value] of entries) {
    const messages = toMessages(value);
    if (!messages || messages.length === 0) return fallback;
    parsed.push([key, messages]);
  }

  const sentences = parsed.map(([key, messages]) => {
    if (key === "customer" && messages.some((m) => m.startsWith("Invalid pk"))) {
      return "The selected customer does not belong to this salon.";
    }
    if (key === "salon" && messages.some((m) => m.startsWith("Invalid pk"))) {
      return "You do not have access to this salon.";
    }
    const label = labelFor(key);
    const text = messages.join(" ");
    return label ? `${label}: ${text}` : text;
  });

  return sentences.join(" ");
}

export async function throwIfNotOk(
  res: Response,
  fallback: string
): Promise<void> {
  if (res.ok) return;

  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // keep the raw text
  }
  throw new ApiClientError(
    res.status,
    body,
    formatApiErrorBody(res.status, body, fallback)
  );
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof TypeError) {
    return "Could not reach the server. Check your connection and try again.";
  }
  return fallback;
}
