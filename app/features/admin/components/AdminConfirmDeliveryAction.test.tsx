/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n/client";
import en from "../../../../messages/en.json";
import th from "../../../../messages/th.json";
import { AdminConfirmDeliveryAction } from "./AdminConfirmDeliveryAction";

const mutation = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
vi.mock("../hooks/useAdminOperations", () => ({ useConfirmShipmentDelivery: () => ({ ...mutation, isPending: false }) }));

beforeEach(() => { mutation.mutateAsync.mockResolvedValue({ status: "delivered" }); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function renderAction(locale: "en" | "th" = "en") {
  const messages = locale === "th" ? th : en;
  render(<I18nProvider locale={locale} messages={messages} fallbackMessages={en}>
    <AdminConfirmDeliveryAction order={{ orderNumber: "ORD-TEST-1", grandTotal: "20000", currency: "THB" }} shipment={{ id: "shipment-1", trackingNumber: "TRACK-1" }} />
  </I18nProvider>);
  fireEvent.click(screen.getByRole("button", { name: messages.admin.shipments.confirmDelivered }));
  return within(screen.getByRole("dialog"));
}

it.each(["en", "th"] as const)("shows order, shipment and tracking context with localized evidence label in %s", (locale) => {
  const dialog = renderAction(locale);
  const messages = locale === "th" ? th : en;
  expect(dialog.getByText("ORD-TEST-1 · TRACK-1")).toBeTruthy();
  expect(dialog.getByText("shipment-1")).toBeTruthy();
  expect(dialog.getByRole("textbox", { name: messages.admin.shipments.evidenceReference })).toBeTruthy();
});

it("cancels without recording delivery", () => {
  const dialog = renderAction();
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "PROOF-1" } });
  fireEvent.click(dialog.getByRole("button", { name: en.admin.common.cancel }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mutation.mutateAsync).not.toHaveBeenCalled();
});

it("requires evidence, trims it and prevents duplicate confirmation while pending", async () => {
  let finish!: (value: unknown) => void;
  mutation.mutateAsync.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const dialog = renderAction();
  const confirm = dialog.getByRole("button", { name: en.admin.shipments.confirmDelivered });
  expect(confirm).toHaveProperty("disabled", true);
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "   " } });
  expect(confirm).toHaveProperty("disabled", true);
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "  PROOF-1  " } });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ shipmentId: "shipment-1", evidenceReference: "PROOF-1" });
  expect(dialog.getByRole("button", { name: en.admin.common.cancel })).toHaveProperty("disabled", true);
  await act(async () => finish({ status: "delivered" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("retains proof and shows a failed confirmation so the administrator can retry", async () => {
  mutation.mutateAsync.mockRejectedValueOnce({ value: { message: "Shipment is not ready" } }).mockResolvedValueOnce({ status: "delivered" });
  const dialog = renderAction();
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "PROOF-2" } });
  fireEvent.click(dialog.getByRole("button", { name: en.admin.shipments.confirmDelivered }));
  await waitFor(() => expect(dialog.getByRole("alert").textContent).toBe("Shipment is not ready"));
  expect(dialog.getByRole("textbox")).toHaveProperty("value", "PROOF-2");
  fireEvent.click(dialog.getByRole("button", { name: en.admin.shipments.confirmDelivered }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(mutation.mutateAsync).toHaveBeenCalledTimes(2);
});
