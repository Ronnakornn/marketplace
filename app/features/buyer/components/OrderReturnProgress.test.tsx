/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrderReturnProgress } from "./OrderReturnProgress";
import { fetchBuyerReturns, type BuyerReturnsPage } from "#/features/buyer/api";
import { formatMinorCurrency, type MinorUnitValue } from "#/lib/money";

vi.mock("#/i18n/client", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("#/features/buyer/api", () => ({ fetchBuyerReturns: vi.fn(), formatMoney: (amount: MinorUnitValue, currency: string) => formatMinorCurrency(amount, "en-US", currency) }));
function result(status = "requested", refundStatus?: string): BuyerReturnsPage {
  return { data: [{ id: "return-1", orderId: "order-1", userId: "buyer-1", status, reason: "Damaged", description: null, images: [], createdAt: new Date("2026-10-25T00:00:00Z"), updatedAt: new Date("2026-10-25T00:00:00Z"), refund: refundStatus ? { id: "refund-1", status: refundStatus, amount: "123" } : null,
    items: [{ id: "return-item-1", orderItemId: "item-1", shopId: "shop-1", productTitle: "Test product", variantTitle: "Blue", quantity: 1, lineTotal: "500", currency: "THB", fulfillmentStatus: "delivered" }] }], meta: { page: 1, limit: 10, totalCount: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false } };
}
function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><OrderReturnProgress orderId="order-1" orderNumber="ORD-1" currency="THB" /></QueryClientProvider>);
}
beforeEach(() => vi.mocked(fetchBuyerReturns).mockReset().mockResolvedValue(result()));
afterEach(cleanup);

it.each([
  ["requested", undefined, "buyer.returnProgressRequested", "buyer.returnAwaitingSeller"],
  ["approved", "pending", "buyer.returnProgressApproved", "buyer.returnRefundPending"],
  ["received", "processing", "buyer.returnProgressReceived", "buyer.returnRefundProcessing"],
  ["completed", "success", "buyer.returnProgressCompleted", "buyer.returnRefundSuccess"],
])("shows %s progress and the server refund", async (status, refund, returnLabel, nextLabel) => {
  vi.mocked(fetchBuyerReturns).mockResolvedValue(result(status, refund));
  mount();
  await screen.findByText(returnLabel);
  expect(screen.getByText(nextLabel)).toBeTruthy();
  expect(screen.getByText("Test product · Blue")).toBeTruthy();
  if (refund) expect(screen.getByText(/1\.23/)).toBeTruthy();
});

it("filters other orders and allows loading the next page", async () => {
  const page = result(); page.data[0]!.orderId = "other-order"; page.meta.hasNextPage = true; page.meta.totalPages = 2;
  vi.mocked(fetchBuyerReturns).mockResolvedValueOnce(page).mockResolvedValue(result());
  mount();
  await screen.findByText("buyer.returnProgressEmpty");
  expect(screen.queryByText("Test product · Blue")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "common.nextPage" }));
  await screen.findByText("Test product · Blue");
  expect(fetchBuyerReturns).toHaveBeenLastCalledWith("ORD-1", 2);
});

it("recovers from failure using refresh", async () => {
  vi.mocked(fetchBuyerReturns).mockRejectedValueOnce(new Error("private backend details")).mockResolvedValue(result());
  mount();
  await screen.findByRole("alert");
  expect(screen.queryByText("private backend details")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "buyer.returnProgressRefresh" }));
  await screen.findByText("Test product · Blue");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});
