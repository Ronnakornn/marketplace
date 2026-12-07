"use client";

import { useQuery } from "@tanstack/react-query";
import { TruckIcon } from "lucide-react";
import { BuyerEmptyState, BuyerErrorState, BuyerLoadingList } from "#/components/BuyerState";
import { BuyerTopBar } from "#/components/BuyerShell";
import { Badge } from "#/components/ui/badge";
import { fetchOrderTracking } from "#/features/buyer/api";
import { useFormatters, useTranslations } from "#/i18n/client";
import { order as englishOrder } from "../../../../messages/en.json";
import { formatOrderStatus } from "../order-status";

const systemTimelineLabels = [
  { status: "pending_pack", label: englishOrder.trackingEvents.preparing, key: "order.trackingEvents.preparing" },
  { status: "packed", label: englishOrder.trackingEvents.packed, key: "order.trackingEvents.packed" },
  { status: "shipped", label: englishOrder.trackingEvents.shipped, key: "order.trackingEvents.shipped" },
  { status: "delivered", label: englishOrder.trackingEvents.delivered, key: "order.trackingEvents.delivered" },
] as const;

export function OrderTrackingPage({ orderId }: { orderId: string }) {
  const t = useTranslations();
  const formatters = useFormatters();
  const trackingQuery = useQuery({ queryKey: ["buyer-order-tracking", orderId], queryFn: () => fetchOrderTracking(orderId) });

  return (
    <>
      <BuyerTopBar />
      <div className="mx-auto max-w-4xl space-y-4 px-3 py-4">
        <h1 className="text-2xl font-bold text-slate-950">{t("order.tracking")}</h1>
        {trackingQuery.data?.shipments.length ? (
          <p className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            {t("order.trackingSourceNotice")}
          </p>
        ) : null}
        {trackingQuery.isLoading ? <BuyerLoadingList /> : null}
        {trackingQuery.isError ? <BuyerErrorState message={trackingQuery.error.message} onRetry={() => void trackingQuery.refetch()} /> : null}
        {trackingQuery.data?.shipments.length === 0 ? <BuyerEmptyState title={t("order.noTrackingTitle")} description={t("order.noTrackingDescription")} /> : null}
        {trackingQuery.data?.shipments.map((shipment) => (
          <section key={shipment.shipmentId} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 break-words">
                <h2 className="flex items-center gap-2 font-bold"><TruckIcon className="size-5 shrink-0 text-orange-600" />{shipment.shopName}</h2>
                <p className="mt-1 break-all text-sm text-slate-500">{shipment.carrier ?? t("order.carrierPending")} {shipment.trackingNo ?? ""}</p>
              </div>
              <Badge variant="secondary" className="rounded-md">{formatOrderStatus(shipment.status, t)}</Badge>
            </div>
            <div className="space-y-4">
              {shipment.timeline.map((step, index) => {
                const systemLabel = systemTimelineLabels.find((event) => event.status === step.status && event.label === step.label);
                return (
                <div key={`${shipment.shipmentId}-${index}`} className="grid grid-cols-[20px_1fr] gap-3">
                  <div className="flex flex-col items-center">
                    <span className="size-3 rounded-full bg-orange-600" />
                    {index < shipment.timeline.length - 1 ? <span className="mt-1 h-full w-px bg-slate-200" /> : null}
                  </div>
                  <div className="min-w-0 break-words">
                    <p className="font-semibold text-slate-950">{systemLabel ? t(systemLabel.key) : step.label}</p>
                    <p className="text-sm text-slate-500">{formatOrderStatus(step.status, t)} - {formatters.date(step.timestamp)}</p>
                  </div>
                </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
