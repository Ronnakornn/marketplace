import { EdenFetchError } from "@elysiajs/eden";
import { expect, it } from "vitest";
import en from "../../../../messages/en.json";
import th from "../../../../messages/th.json";
import { adminActionErrorMessage } from "./admin-action-error";

it.each([en, th])("localizes the actual Eden second-admin error", (messages) => {
  const error = new EdenFetchError(409, { error: { code: "INVALID_STATUS_TRANSITION", message: "Refund must be completed by a different administrator" } });
  expect(adminActionErrorMessage(error, "Failed", messages.admin.refunds.secondAdminRequired)).toBe(messages.admin.refunds.secondAdminRequired);
});

it("preserves other structured rejection messages instead of the Eden wrapper", () => {
  const error = new EdenFetchError(409, { error: { code: "INVALID_STATUS_TRANSITION", message: "Refund status changed. Refresh and retry." } });
  expect(adminActionErrorMessage(error, "Failed", "Second admin required")).toBe("Refund status changed. Refresh and retry.");
});

it.each([new Error("[object Object]"), { value: { error: { message: {} } } }, undefined])("uses a useful fallback for malformed errors", (error) => {
  expect(adminActionErrorMessage(error, "Please retry", "Second admin required")).toBe("Please retry");
});
