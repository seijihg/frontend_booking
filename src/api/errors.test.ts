import { describe, expect, it } from "vitest";

import {
  ApiClientError,
  formatApiErrorBody,
  getErrorMessage,
  throwIfNotOk,
} from "./errors";

const FB = "Failed to create appointment";

describe("formatApiErrorBody", () => {
  it("passes detail through", () => {
    expect(formatApiErrorBody(400, { detail: "Bad thing." }, FB)).toBe("Bad thing.");
  });
  it("maps generic detail statuses to friendly text", () => {
    expect(formatApiErrorBody(401, { detail: "x" }, FB)).toBe("Your session has expired. Please log in again.");
    expect(formatApiErrorBody(403, { detail: "x" }, FB)).toBe("You do not have permission to do this.");
    expect(formatApiErrorBody(404, { detail: "x" }, FB)).toBe(
      "This record no longer exists. Refresh the page and try again."
    );
    expect(formatApiErrorBody(500, { detail: "x" }, FB)).toBe(
      "Something went wrong on the server. Please try again."
    );
  });
  it("labels known fields", () => {
    expect(
      formatApiErrorBody(400, { appointment_time: ["The appointment time cannot be in the past."] }, FB)
    ).toBe("Appointment time: The appointment time cannot be in the past.");
  });
  it("labels the avatar field as Photo", () => {
    expect(
      formatApiErrorBody(400, { avatar: ["File too large. Max size is 1 MB."] }, "x")
    ).toBe("Photo: File too large. Max size is 1 MB.");
  });

  it("omits the prefix for non_field_errors", () => {
    expect(formatApiErrorBody(400, { non_field_errors: ["Nope."] }, FB)).toBe("Nope.");
  });
  it("joins multiple fields and messages", () => {
    expect(
      formatApiErrorBody(400, { full_name: ["Required.", "Too short."], phone_number: ["Enter a valid phone number."] }, FB)
    ).toBe("Name: Required. Too short. Phone number: Enter a valid phone number.");
  });
  it("explains Invalid pk for customer and salon", () => {
    expect(formatApiErrorBody(400, { customer: ['Invalid pk "5" - object does not exist.'] }, FB)).toBe(
      "The selected customer does not belong to this salon."
    );
    expect(formatApiErrorBody(400, { salon: ['Invalid pk "5"'] }, FB)).toBe(
      "You do not have access to this salon."
    );
  });
  it("humanises unknown keys", () => {
    expect(formatApiErrorBody(400, { some_field: ["Bad."] }, FB)).toBe("Some field: Bad.");
  });
  it("falls back for non-object bodies", () => {
    expect(formatApiErrorBody(502, "<html>", FB)).toBe(FB);
    expect(formatApiErrorBody(400, null, FB)).toBe(FB);
    expect(formatApiErrorBody(400, [1], FB)).toBe(FB);
  });
});

describe("getErrorMessage", () => {
  it("uses the ApiClientError message", () => {
    expect(getErrorMessage(new ApiClientError(400, {}, "Shown."), "fb")).toBe("Shown.");
  });
  it("describes network failures", () => {
    expect(getErrorMessage(new TypeError("Failed to fetch"), "fb")).toBe(
      "Could not reach the server. Check your connection and try again."
    );
  });
  it("falls back for other errors", () => {
    expect(getErrorMessage(new Error("boom"), "fb")).toBe("fb");
  });
});

describe("throwIfNotOk", () => {
  it("resolves for ok responses", async () => {
    await expect(throwIfNotOk(new Response("{}", { status: 200 }), FB)).resolves.toBeUndefined();
  });
  it("throws ApiClientError with status, body and message", async () => {
    const body = { appointment_time: ["The appointment time cannot be in the past."] };
    const err = await throwIfNotOk(new Response(JSON.stringify(body), { status: 400 }), FB).catch((e) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err.status).toBe(400);
    expect(err.body).toEqual(body);
    expect(err.message).toBe("Appointment time: The appointment time cannot be in the past.");
  });
  it("keeps raw text and uses the fallback for non-JSON bodies", async () => {
    const err = await throwIfNotOk(new Response("oops", { status: 502 }), FB).catch((e) => e);
    expect(err.body).toBe("oops");
    expect(err.message).toBe(FB);
  });
});
