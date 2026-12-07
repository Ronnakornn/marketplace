/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n/client";
import enMessages from "../../../../messages/en.json";
import thMessages from "../../../../messages/th.json";
import { AdminPayoutsTable, AdminReturnsTable } from "./AdminBackofficeTables";

vi.mock("../hooks/useAdminOperations", () => ({
  PAGE_SIZE: 10,
  useAdminPayoutsList: () => ({
    data: { data: [{ id: "payout", shop: { id: "shop", name: "Shop" }, amount: "9007199254740993", currency: "THB", status: "requested", requestedAt: "2026-10-13T00:00:00.000Z" }], meta: { page: 1, limit: 10, totalCount: 1, totalPages: 1 } },
    isLoading: false, refetch: vi.fn(),
  }),
  useAdminReturnsList: () => ({
    data: { items: [{ id: "return", order: { orderNumber: "ORD-1" }, user: { id: "buyer", name: "Buyer", email: "buyer@example.test" }, reason: "Damaged", status: "REQUESTED", items: [], refunds: [], createdAt: "2026-10-13T00:00:00.000Z" }], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } },
    isLoading: false, refetch: vi.fn(),
  }),
  useApprovePayout: () => ({ mutate: vi.fn() }),
  useRejectPayout: () => ({ mutate: vi.fn() }),
  useMarkPayoutPaid: () => ({ mutate: vi.fn() }),
  useUpdateReturnStatus: () => ({ mutate: vi.fn() }),
}));

afterEach(cleanup);

describe("admin Thai financial display", () => {
  it("preserves every minor unit while localizing the amount and date", () => {
    render(<I18nProvider locale="th" messages={thMessages} fallbackMessages={enMessages}><AdminPayoutsTable /></I18nProvider>);
    expect(screen.getByText("฿90,071,992,547,409.93")).toBeTruthy();
    expect(screen.getByText("13 ต.ค. 2569 07:00")).toBeTruthy();
  });

  it("uses the translated requested return status", () => {
    render(<I18nProvider locale="th" messages={thMessages} fallbackMessages={enMessages}><AdminReturnsTable /></I18nProvider>);
    expect(screen.getByText("ร้องขอแล้ว")).toBeTruthy();
    expect(screen.queryByText("REQUESTED")).toBeNull();
  });
});
