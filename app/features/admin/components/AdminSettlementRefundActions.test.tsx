/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { EdenFetchError } from "@elysiajs/eden";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PrepareCancellationRefund, RefundSettlementActions } from "./AdminSettlementRefundActions";

const { prepare, updatePlan, updateStatus } = vi.hoisted(() => ({ prepare: vi.fn(), updatePlan: vi.fn(), updateStatus: vi.fn() }));
let planData: { amount: string; payment: { currency: string } } | undefined;
let planError: unknown;
let statusError: unknown;
vi.mock("#/i18n/client", () => ({ useTranslations: () => (key: string) => key === "admin.refunds.planUpdatedReview" ? "Review the new total {amount}" : key }));
vi.mock("#/components/ui/button", () => ({ Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) => <button {...props}>{children}</button> }));
vi.mock("../hooks/useAdminOperations", () => ({
  usePrepareCancellationRefund: () => ({ mutate: prepare, isPending: false, error: planError }),
  useUpdateRefundPlan: () => ({ mutate: updatePlan, isPending: false, data: planData, error: planError }),
  useUpdateRefundStatus: () => ({ mutate: updateStatus, mutateAsync: updateStatus, isPending: false, error: statusError }),
}));
vi.mock("#/components/ui/select", () => ({
  Select: ({ disabled, onValueChange, children }: { disabled?: boolean; onValueChange: (value: string) => void; children: ReactNode }) => <select aria-label="Refund status" disabled={disabled} onChange={(event) => onValueChange(event.target.value)} defaultValue=""><option value="" />{children}</select>,
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => children,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}));

function chooseStatus(status: string) {
  fireEvent.change(screen.getByRole("combobox", { name: "Refund status" }), { target: { value: status } });
}

function confirmStatus(status: string) {
  chooseStatus(status);
  fireEvent.click(screen.getByRole("button", { name: "admin.financialAction.updateRefundStatus" }));
}

function order(): Parameters<typeof PrepareCancellationRefund>[0]["order"] {
  return { id: "order-1", status: "PAID", paymentStatus: "SUCCEEDED", items: [{ id: "item-1", quantity: 2 }],
    shipments: [{ status: "PENDING" }], refunds: [], shopOrders: [{ id: "shop-order-1", shopId: "shop-1", saleSnapshot: { policyVersion: 1 } }] };
}
function refund(): Parameters<typeof RefundSettlementActions>[0]["refund"] {
  return { payment: { currency: "THB" }, id: "refund-1", returnRequestId: null, status: "PENDING", amount: "8300", order: { orderNumber: "ORD-1", shopOrders: order().shopOrders },
    itemAllocations: [{ orderItemId: "item-1", quantity: 2, remainingQuantity: 3, cashMerchandise: "8300", buyerTaxRefund: "0", platformCouponReversal: "0", platformCouponTaxReversal: "0", coinFundingReversal: "0", coinTaxReversal: "0" }],
    shopAllocations: [{ shopOrderId: "shop-order-1", shippingCause: "NONE", buyerShippingRefund: "0", buyerShippingTaxRefund: "0", platformShippingReversal: "0", platformShippingTaxReversal: "0" }] };
}
beforeEach(() => { planData = undefined; planError = undefined; statusError = undefined; vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("settlement refund review controls", () => {
  it("prepares a pending cancellation with original full item quantities and shop intent", () => {
    render(<PrepareCancellationRefund order={order()} />);
    fireEvent.click(screen.getByRole("button", { name: "admin.refunds.prepareCancellation" }));
    expect(prepare).toHaveBeenCalledWith({ orderId: "order-1", plan: {
      items: [{ orderItemId: "item-1", quantity: 2 }], shipping: [{ shopOrderId: "shop-order-1", cause: "PRE_SHIPMENT_CANCEL" }],
    } });
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it.each(["shipped", "legacy", "unpaid"] as const)("does not offer cancellation preparation for %s orders", reason => {
    const data = order();
    if (reason === "shipped") data.shipments = [{ status: "SHIPPED" }];
    if (reason === "legacy") data.shopOrders = [{ id: "shop-order-1", shopId: "shop-1", saleSnapshot: null }];
    if (reason === "unpaid") data.paymentStatus = "PENDING";
    render(<PrepareCancellationRefund order={data} />);
    expect(screen.queryByRole("button", { name: "admin.refunds.prepareCancellation" })).toBeNull();
  });

  it("requires saving shipping and reviewing the refreshed server total before processing", () => {
    const data = refund();
    const view = render(<RefundSettlementActions refund={data} />);
    const shippingCheckbox = screen.getByRole("checkbox", { name: "admin.refunds.confirmedSellerFaultShipping" });
    fireEvent.click(screen.getByText("admin.refunds.confirmedSellerFaultShipping"));
    expect(shippingCheckbox).toHaveProperty("checked", true);
    expect(screen.getByRole("combobox", { name: "Refund status" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "admin.refunds.updatePlan" }));
    expect(updatePlan).toHaveBeenCalledWith({ refundId: "refund-1", plan: {
      items: [{ orderItemId: "item-1", quantity: 2 }], shipping: [{ shopOrderId: "shop-order-1", cause: "SELLER_FAULT" }],
    } }, expect.objectContaining({ onSuccess: expect.any(Function) }));
    expect(updateStatus).not.toHaveBeenCalled();
    planData = { amount: "8700", payment: { currency: "THB" } };
    view.rerender(<RefundSettlementActions refund={{ ...data, amount: "8700", shopAllocations: [{ shopOrderId: "shop-order-1", shippingCause: "SELLER_FAULT", buyerShippingRefund: "400", buyerShippingTaxRefund: "0", platformShippingReversal: "0", platformShippingTaxReversal: "0" }] }} />);
    expect(screen.getByRole("status").textContent).toMatch(/87\.00/);
    expect(screen.getByRole("combobox", { name: "Refund status" }).hasAttribute("disabled")).toBe(false);
    confirmStatus("PROCESSING");
    expect(updateStatus).toHaveBeenCalledWith({ id: "refund-1", status: "PROCESSING", externalReference: undefined });
  });

  it("keeps an unchanged refund plan when processing without a shipping edit", () => {
    render(<RefundSettlementActions refund={refund()} />);
    confirmStatus("PROCESSING");
    expect(updatePlan).not.toHaveBeenCalled();
    expect(updateStatus).toHaveBeenCalledWith({ id: "refund-1", status: "PROCESSING", externalReference: undefined });
  });

  it("preserves the final cent in the server review total at the safe integer boundary", () => {
    planData = { amount: "9007199254740991", payment: { currency: "THB" } };
    render(<RefundSettlementActions refund={refund()} />);
    expect(screen.getByRole("status").textContent).toContain("90,071,992,547,409.91");
  });

  it("uses an internal evidence reference to complete a zero-cash adjustment", () => {
    render(<RefundSettlementActions refund={{ ...refund(), amount: "0", status: "PROCESSING" }} />);
    chooseStatus("SUCCESS");
    expect(screen.getByRole("textbox", { name: "admin.financialAction.internalReference" })).toBeTruthy();
    expect(updateStatus).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "INTERNAL-1" } });
    fireEvent.click(screen.getByRole("button", { name: "admin.financialAction.updateRefundStatus" }));
    expect(updateStatus).toHaveBeenCalledWith({ id: "refund-1", status: "SUCCESS", externalReference: "INTERNAL-1" });
  });

  it("cancels a cash refund confirmation without writing and requires an external reference", () => {
    render(<RefundSettlementActions refund={{ ...refund(), status: "PROCESSING" }} />);
    chooseStatus("SUCCESS");
    expect(screen.getByText("refund-1")).toBeTruthy();
    expect(screen.getByText("ORD-1")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "admin.financialAction.externalReference" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "admin.financialAction.updateRefundStatus" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "REFUND-1" } });
    fireEvent.click(screen.getByRole("button", { name: "admin.common.cancel" }));
    expect(updateStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("submits a cash SUCCESS reference through the existing refund mutation", async () => {
    updateStatus.mockResolvedValueOnce(undefined);
    render(<RefundSettlementActions refund={{ ...refund(), status: "PROCESSING" }} />);
    chooseStatus("SUCCESS");
    fireEvent.change(screen.getByRole("textbox", { name: "admin.financialAction.externalReference" }), { target: { value: "  BANK-REFUND-1  " } });
    fireEvent.click(screen.getByRole("button", { name: "admin.financialAction.updateRefundStatus" }));
    expect(updateStatus).toHaveBeenCalledWith({ id: "refund-1", status: "SUCCESS", externalReference: "BANK-REFUND-1" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the reference dialog open after the server denies refund completion", async () => {
    updateStatus.mockRejectedValueOnce({ value: { error: { message: "A different reviewer must complete this refund" } } });
    render(<RefundSettlementActions refund={{ ...refund(), status: "PROCESSING" }} />);
    chooseStatus("SUCCESS");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "BANK-REFUND-1" } });
    fireEvent.click(screen.getByRole("button", { name: "admin.financialAction.updateRefundStatus" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A different reviewer must complete this refund");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("textbox")).toHaveProperty("value", "BANK-REFUND-1");
  });

  it("retains the original status choices without adding transitions", () => {
    render(<RefundSettlementActions refund={refund()} />);
    expect(screen.getAllByRole("option").map((option) => option.getAttribute("value"))).toEqual(["", "PROCESSING", "SUCCESS", "FAILED"]);
  });

  it("explains the second-administrator requirement in the dialog and inline after an Eden rejection", async () => {
    const error = new EdenFetchError(409, { error: { code: "INVALID_STATUS_TRANSITION", message: "Refund must be completed by a different administrator" } });
    expect(error.message).toBe("[object Object]");
    updateStatus.mockRejectedValueOnce(error);
    const data = { ...refund(), status: "PROCESSING" as const };
    const view = render(<RefundSettlementActions refund={data} />);
    chooseStatus("SUCCESS");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "BANK-REFUND-1" } });
    fireEvent.click(screen.getByRole("button", { name: "admin.financialAction.updateRefundStatus" }));
    expect((await screen.findByRole("alert")).textContent).toBe("admin.refunds.secondAdminRequired");
    expect(screen.getByRole("textbox")).toHaveProperty("value", "BANK-REFUND-1");
    statusError = error;
    view.rerender(<RefundSettlementActions refund={data} />);
    fireEvent.click(screen.getByRole("button", { name: "admin.common.cancel" }));
    expect(screen.getByRole("alert").textContent).toBe("admin.refunds.secondAdminRequired");
    expect(screen.queryByText("[object Object]")).toBeNull();
    expect(updateStatus).toHaveBeenCalledTimes(1);
  });

  it("shows the server conflict and retains the review gate after a failed plan edit", () => {
    const view = render(<RefundSettlementActions refund={refund()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "admin.refunds.confirmedSellerFaultShipping" }));
    planError = { value: { error: { message: "Shipping has already been refunded" } } };
    view.rerender(<RefundSettlementActions refund={refund()} />);
    expect(screen.getByRole("alert").textContent).toBe("Shipping has already been refunded");
    expect(screen.getByRole("combobox", { name: "Refund status" }).hasAttribute("disabled")).toBe(true);
  });
  it("saves a partial quantity using the authoritative remaining capacity", () => {
    render(<RefundSettlementActions refund={refund()} />);
    fireEvent.change(screen.getByRole("spinbutton", { name: "admin.refunds.quantity 1" }), { target: { value: "1" } });
    expect(screen.getByRole("combobox", { name: "Refund status" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "admin.refunds.updatePlan" }));
    expect(updatePlan).toHaveBeenCalledWith({ refundId: "refund-1", plan: { items: [{ orderItemId: "item-1", quantity: 1 }], shipping: [{ shopOrderId: "shop-order-1", cause: "NONE" }] } }, expect.objectContaining({ onSuccess: expect.any(Function) }));
  });

  it.each(["0", "4", "1.5"])("blocks an invalid partial quantity %s without updating rights", (quantity) => {
    render(<RefundSettlementActions refund={refund()} />);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: quantity } });
    expect(screen.getByRole("button", { name: "admin.refunds.updatePlan" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("combobox", { name: "Refund status" })).toHaveProperty("disabled", true);
    expect(updatePlan).not.toHaveBeenCalled();
  });

  it("keeps approved return quantities read-only while allowing seller-fault shipping review", () => {
    render(<RefundSettlementActions refund={{ ...refund(), returnRequestId: "return-1" }} />);
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getByText("admin.refunds.quantity: 2")).toBeTruthy();
    expect(screen.getByText("admin.refunds.approvedReturnQuantity")).toBeTruthy();
    const shipping = screen.getByRole("checkbox", { name: "admin.refunds.confirmedSellerFaultShipping" });
    expect(shipping).toHaveProperty("disabled", false);
    fireEvent.click(shipping);
    expect(screen.getByRole("combobox", { name: "Refund status" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "admin.refunds.updatePlan" }));
    expect(updatePlan).toHaveBeenCalledWith({ refundId: "refund-1", plan: {
      items: [{ orderItemId: "item-1", quantity: 2 }], shipping: [{ shopOrderId: "shop-order-1", cause: "SELLER_FAULT" }],
    } }, expect.objectContaining({ onSuccess: expect.any(Function) }));
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it("lets direct admin plans use the full remaining quantity without an approved-return restriction", () => {
    render(<RefundSettlementActions refund={refund()} />);
    const quantity = screen.getByRole("spinbutton", { name: "admin.refunds.quantity 1" });
    expect(quantity.getAttribute("max")).toBe("3");
    expect(screen.queryByText("admin.refunds.approvedReturnQuantity")).toBeNull();
    fireEvent.change(quantity, { target: { value: "3" } });
    expect(screen.getByRole("button", { name: "admin.refunds.updatePlan" })).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", { name: "admin.refunds.updatePlan" }));
    expect(updatePlan).toHaveBeenCalledWith({ refundId: "refund-1", plan: {
      items: [{ orderItemId: "item-1", quantity: 3 }], shipping: [{ shopOrderId: "shop-order-1", cause: "NONE" }],
    } }, expect.objectContaining({ onSuccess: expect.any(Function) }));
  });

  it.each([
    { cash: "31", tax: "2", amount: "33", cashLabel: "0.31", taxLabel: "0.02" },
    { cash: "31", tax: "2", amount: "33", cashLabel: "0.31", taxLabel: "0.02" },
    { cash: "32", tax: "3", amount: "35", cashLabel: "0.32", taxLabel: "0.03" },
  ])("shows original net $cash and tax $tax separately for a cash refund of $amount", (scenario) => {
    const data = refund();
    data.amount = scenario.amount;
    if (!data.itemAllocations?.[0]) throw new Error("Missing original item allocation");
    data.itemAllocations[0].cashMerchandise = scenario.cash;
    data.itemAllocations[0].buyerTaxRefund = scenario.tax;
    data.order.shopOrders = [{ id: "shop-order-1", shopId: "shop-1", saleSnapshot: { policyVersion: 2 } }];
    render(<RefundSettlementActions refund={data} />);
    expect(screen.getByText(/admin.refunds.merchandiseNet:/).textContent).toContain(scenario.cashLabel);
    expect(screen.getByText(/admin.refunds.buyerTax:/).textContent).toContain(scenario.taxLabel);
    expect(screen.getByRole("spinbutton")).toBeTruthy();
  });

});
