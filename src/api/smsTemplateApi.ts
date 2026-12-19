import { API_BASE } from "@/api/base";
import type {
  SmsTemplateKind,
  SmsTemplatesDto,
  SmsTestSendResult,
} from "@/types/smsTemplate";

// DRF-shaped 400s look like { body: ["..."] }; other errors use { detail }.
async function handleResponse<T = SmsTemplatesDto>(response: Response): Promise<T> {
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const bodyErrors: unknown = data?.body;
    const firstBody = Array.isArray(bodyErrors) ? bodyErrors[0] : bodyErrors;
    const message =
      typeof firstBody === "string"
        ? firstBody
        : typeof data?.detail === "string"
        ? data.detail
        : `HTTP error! status: ${response.status}`;
    throw new Error(message);
  }
  return response.json();
}

const templatesUrl = (salonId: number) =>
  `${API_BASE}salons/${salonId}/sms-templates/`;

export async function getSmsTemplates(salonId: number): Promise<SmsTemplatesDto> {
  const response = await fetch(templatesUrl(salonId), {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  return handleResponse(response);
}

export async function putSmsTemplate(
  salonId: number,
  kind: SmsTemplateKind,
  body: string
): Promise<SmsTemplatesDto> {
  const response = await fetch(`${templatesUrl(salonId)}${kind}/`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ body }),
  });
  return handleResponse(response);
}

export async function deleteSmsTemplate(
  salonId: number,
  kind: SmsTemplateKind
): Promise<SmsTemplatesDto> {
  const response = await fetch(`${templatesUrl(salonId)}${kind}/`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  return handleResponse(response);
}

export async function sendSmsTemplateTest(
  salonId: number,
  kind: SmsTemplateKind,
  body: string
): Promise<SmsTestSendResult> {
  const response = await fetch(`${templatesUrl(salonId)}${kind}/test/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ body }),
  });
  return handleResponse<SmsTestSendResult>(response);
}
