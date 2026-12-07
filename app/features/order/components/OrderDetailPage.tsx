"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircleIcon, PackageCheckIcon, TruckIcon } from "lucide-react";
import { BuyerErrorState, BuyerLoadingList } from "#/components/BuyerState";
import { BuyerTopBar } from "#/components/BuyerShell";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { cancelOrder, fetchOrder, formatMoney } from "#/features/buyer/api";
import { createChatRoom } from "#/features/chat";
import { useFormatters, useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import { useSession } from "#/lib/auth-client";
import { shouldRetryQuery } from "#/lib/query-client";
import { formatOrderStatus } from "../order-status";
import { BuyAgainButton } from "./BuyAgainButton";
import { OrderReturnProgress } from "#/features/buyer/components/OrderReturnProgress";

export function OrderDetailPage({ orderId }: { orderId: string }) {
  const router = useRouter();
  const t = useTranslations();
  const formatters = useFormatters();
  const localePath = useLocalePath();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const canUseBuyerChat = Boolean(session) && session?.user.role !== "ADMIN";
  const orderQuery = useQuery({
    queryKey: ["buyer-order", orderId],
    queryFn: () => fetchOrder(orderId),
  });
  const createChatMutation = useMutation({
    mutationFn: (shopId: string) => createChatRoom({ shopId, orderId }),
    onSuccess: (room) => {
      router.push(localePath(`/chat/${room.roomId}?orderId=${encodeURIComponent(orderId)}`));
    },
  });
  const cancelMutation = useMutation({
    mutationFn: () => cancelOrder(orderId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["buyer-order", orderId] });
      await queryClient.invalidateQueries({ queryKey: ["buyer-orders"] });
    },
  });

  return (
    <>
      <BuyerTopBar title={t("order.details")} />
      <div className="mx-auto max-w-5xl space-y-4 px-3 py-4">
        {orderQuery.isLoading ? <BuyerLoadingList /> : null}
        {orderQuery.isError ? (
          <BuyerErrorState
            message={orderQuery.error.message}
            onRetry={shouldRetryQuery(0, orderQuery.error) ? () => void orderQuery.refetch() : undefined}
          />
        ) : null}
        {orderQuery.data ? (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="break-words text-xl font-bold text-slate-950">{orderQuery.data.orderNo}</h1>
                  <p className="text-sm text-slate-500">{formatters.date(orderQuery.data.createdAt)}</p>
                </div>
                <Badge className="rounded-md bg-orange-600">{formatOrderStatus(orderQuery.data.status, t)}</Badge>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
                <Info label={t("order.payment")} value={formatOrderStatus(orderQuery.data.paymentStatus, t)} />
                <Info label={t("common.total")} value={formatMoney(orderQuery.data.totalCents, orderQuery.data.currency)} />
                {orderQuery.data.taxTotals ? <>
                  <Info label={t("checkout.taxIncluded")} value={formatMoney(orderQuery.data.taxTotals.includedTaxTotal, orderQuery.data.currency)} />
                  <Info label={t("checkout.taxAdded")} value={formatMoney(orderQuery.data.taxTotals.taxTotal, orderQuery.data.currency)} />
                  <Info label={t("checkout.taxReported")} value={formatMoney(orderQuery.data.taxTotals.reportedTaxTotal, orderQuery.data.currency)} />
                </> : null}
              </div>
              {orderQuery.data.status === "PENDING_PAYMENT" && ["PENDING", "REQUIRES_ACTION"].includes(orderQuery.data.paymentStatus) ? (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <Button variant="outline" className="rounded-full text-red-700 hover:bg-red-50 hover:text-red-800" disabled={cancelMutation.isPending} onClick={() => { if (window.confirm(t("order.cancelConfirm"))) cancelMutation.mutate(); }}>{t("order.cancel")}</Button>
                  {cancelMutation.isError ? <p role="alert" className="mt-2 text-sm text-red-600">{t("order.cancelError")}</p> : null}
                </div>
              ) : null}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 flex items-center gap-2 font-bold"><PackageCheckIcon className="size-5" />{t("order.items")}</h2>
              <div className="divide-y divide-slate-100">
                {orderQuery.data.items.map((item) => (
                  <div key={item.id} className="grid gap-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0 break-words">
                      <p className="font-semibold text-slate-950">{item.productTitle}</p>
                      <p className="text-slate-500">{item.variantTitle} - {item.shopName}</p>
                    </div>
                    <div className="min-w-0 break-all sm:text-right">
                      <p>x{item.quantity}</p>
                      <p className="font-semibold">{formatMoney(item.lineTotal, orderQuery.data.currency)}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild variant="outline" className="rounded-full">
                  <Link href={localePath(`/orders/${orderQuery.data.id}/support`)}>{t("support.orderHelp")}</Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full">
                  <Link href={localePath(`/orders/${orderQuery.data.id}/review`)}>{t("order.reviewItems")}</Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full">
                  <Link href={localePath(`/orders/${orderQuery.data.id}/returns/new`)}>{t("order.returnRefund")}</Link>
                </Button>
              </div>
              <BuyAgainButton orderId={orderQuery.data.id} />
            </section>

            <OrderReturnProgress key={orderQuery.data.id} orderId={orderQuery.data.id} orderNumber={orderQuery.data.orderNo} currency={orderQuery.data.currency} />

            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 flex items-center gap-2 font-bold"><TruckIcon className="size-5" />{t("order.shipments")}</h2>
              {createChatMutation.isError ? <p role="alert" className="mb-3 text-sm text-red-700">{t("chat.openError")}</p> : null}
              <div className="space-y-3">
                {orderQuery.data.shipments.map((shipment) => (
                  <div key={shipment.id} className="rounded-2xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 break-words">
                        <p className="font-semibold">{shipment.shopName}</p>
                        <p className="text-sm text-slate-500">{shipment.carrier ?? t("order.carrierPending")} {shipment.trackingNumber ?? ""}</p>
                      </div>
                      <Badge variant="outline" className="rounded-md">{formatOrderStatus(shipment.status, t)}</Badge>
                    </div>
                    {canUseBuyerChat ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3 rounded-full"
                        disabled={createChatMutation.isPending}
                        onClick={() => createChatMutation.mutate(shipment.shopId)}
                      >
                        <MessageCircleIcon className="size-4" />
                        {t("chat.chatSeller")}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
              <Button asChild className="mt-4 bg-orange-600 hover:bg-orange-700"><Link href={localePath(`/orders/${orderQuery.data.id}/tracking`)}>{t("order.trackOrder")}</Link></Button>
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 break-all font-semibold text-slate-950">{value}</p>
    </div>
  );
}
