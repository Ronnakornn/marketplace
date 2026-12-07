export function adminActionErrorMessage(error: unknown, fallback: string, secondAdminMessage: string): string {
  if (!error || typeof error !== "object") return fallback;
  if ("value" in error && error.value && typeof error.value === "object") {
    return adminActionErrorMessage(error.value, fallback, secondAdminMessage);
  }
  if ("error" in error && error.error && typeof error.error === "object") {
    return adminActionErrorMessage(error.error, fallback, secondAdminMessage);
  }
  if (!("message" in error) || typeof error.message !== "string" || !error.message.trim() || error.message === "[object Object]") return fallback;
  if ("code" in error && error.code === "INVALID_STATUS_TRANSITION"
    && error.message === "Refund must be completed by a different administrator") return secondAdminMessage;
  return error.message;
}
