import { API_BASE } from "@/api/base";
import { throwIfNotOk } from "@/api/errors";
import { AppointmentPayload } from "@/types/appointment";

export const createAppointment = async (data: AppointmentPayload) => {
  const res = await fetch(`${API_BASE}appointments/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(data),
  });

  await throwIfNotOk(res, "Failed to create appointment");

  return res.json();
};

export const getAppointments = async (date?: string) => {
  const params = new URLSearchParams();

  if (date) {
    params.set("date", date);
  }

  const query = params.toString();
  const url = `${API_BASE}appointments/${
    query ? `?${query}` : ""
  }`;

  const res = await fetch(url, {
    credentials: "include",
  });

  await throwIfNotOk(res, "Failed to fetch appointments");

  return res.json();
};

export const updateAppointment = async (
  appointmentId: number,
  data: Partial<AppointmentPayload>
) => {
  const res = await fetch(
    `${API_BASE}appointments/${appointmentId}/`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(data),
    }
  );

  await throwIfNotOk(res, "Failed to update appointment");

  return res.json();
};

export const deleteAppointment = async (appointmentId: number) => {
  const res = await fetch(
    `${API_BASE}appointments/${appointmentId}/`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    }
  );

  // Handle errors by triggering the nearest error boundary
  await throwIfNotOk(res, "Failed to delete appointment");

  // DELETE returns 204 No Content, so we don't need to parse JSON
  // Just return success
  return { success: true };
};
