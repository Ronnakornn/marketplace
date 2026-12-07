/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n/client";
import en from "../../../../messages/en.json";
import th from "../../../../messages/th.json";
import { OrderTrackingPage } from "./OrderTrackingPage";

vi.mock("#/components/BuyerShell", () => ({ BuyerTopBar: () => null }));
vi.mock("#/features/buyer/api", () => ({ fetchOrderTracking: async () => ({
  shipments: [{ shipmentId: "shipment-1", shopName: "Test Shop", status: "delivered", carrier: "Test Express", trackingNo: "TRACK-1", timeline: [
    { status: "pending_pack", label: "Seller is preparing your order", timestamp: "2026-10-25T01:00:00Z" },
    { status: "packed", label: "Seller packed your order", timestamp: "2026-10-25T02:00:00Z" },
    { status: "shipped", label: "Your parcel has been shipped", timestamp: "2026-10-25T03:00:00Z" },
    { status: "delivered", label: "Delivered", timestamp: "2026-10-25T04:00:00Z" },
    { status: "shipped", label: "Custom carrier note: gate 7", timestamp: "2026-10-25T03:30:00Z" },
  ] }],
}) }));

afterEach(cleanup);

it.each([
  { locale: "th" as const, messages: th, expected: ["ผู้ขายกำลังเตรียมสินค้า", "ผู้ขายแพ็กสินค้าแล้ว", "พัสดุของคุณถูกจัดส่งแล้ว", "พัสดุส่งถึงแล้ว"] },
  { locale: "en" as const, messages: en, expected: ["Seller is preparing your order", "Seller packed your order", "Your parcel has been shipped", "Delivered"] },
])("renders system timeline in $locale and preserves custom carrier notes", async ({ locale, messages, expected }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<I18nProvider locale={locale} messages={messages}><QueryClientProvider client={client}><OrderTrackingPage orderId="order-1" /></QueryClientProvider></I18nProvider>);
  expect(await screen.findByText("Test Express TRACK-1")).toBeTruthy();
  for (const label of expected) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  expect(screen.getByText("Custom carrier note: gate 7")).toBeTruthy();
  if (locale === "th") expect(screen.queryByText("Your parcel has been shipped")).toBeNull();
});
