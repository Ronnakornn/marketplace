"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcwIcon } from "lucide-react";
import { Button } from "#/components/ui/button";
import { fetchBuyerReturns, formatMoney } from "#/features/buyer/api";
import { useTranslations } from "#/i18n/client";

const returnStatusKeys = {
  requested: "buyer.returnProgressRequested", approved: "buyer.returnProgressApproved",
  received: "buyer.returnProgressReceived", completed: "buyer.returnProgressCompleted",
  rejected: "buyer.returnProgressRejected", cancelled: "buyer.returnProgressCancelled",
} as const;
const refundStatusKeys = {
  pending: "buyer.returnRefundPending", processing: "buyer.returnRefundProcessing",
  success: "buyer.returnRefundSuccess", failed: "buyer.returnRefundFailed",
} as const;

export function OrderReturnProgress({ orderId, orderNumber, currency }: { orderId: string; orderNumber: string; currency: string }) {
  const t = useTranslations();
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ["buyer-returns", orderId, orderNumber, page], queryFn: () => fetchBuyerReturns(orderNumber, page) });
  const requests = query.data?.data.filter((request) => request.orderId === orderId) ?? [];
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4" aria-labelledby="return-progress-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="return-progress-title" className="flex items-center gap-2 font-bold"><RotateCcwIcon className="size-5" aria-hidden="true" />{t("buyer.returnProgressTitle")}</h2>
      <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("buyer.returnProgressRefresh")}</Button>
    </div>
    {query.isLoading ? <p role="status" className="text-sm text-slate-600">{t("buyer.returnProgressLoading")}</p> : null}
    {query.isError ? <p role="alert" className="text-sm text-red-700">{t("buyer.returnProgressError")}</p> : null}
    {query.isSuccess && requests.length === 0 ? <p className="text-sm text-slate-600">{t("buyer.returnProgressEmpty")}</p> : null}
    {requests.map((request) => <article key={request.id} className="space-y-3 rounded-xl border border-slate-200 p-4">
      <p className="font-semibold text-slate-950">{t(returnStatusKeys[request.status.toLowerCase() as keyof typeof returnStatusKeys] ?? "buyer.returnProgressUnknown")}</p>
      {request.status.toLowerCase() === "requested" ? <p className="text-sm text-slate-600">{t("buyer.returnAwaitingSeller")}</p> : null}
      {request.items.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 text-sm">
        <span className="min-w-0 break-words">{item.productTitle} · {item.variantTitle}</span>
        <span>{t("buyer.returnProgressQuantity").replace("{count}", String(item.quantity))}</span>
      </div>)}
      {request.reason ? <p className="break-words text-sm text-slate-600">{t("buyer.reason")}: {request.reason}</p> : null}
      {request.refund ? <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-semibold">{t("buyer.returnRefundAmount")}: {formatMoney(request.refund.amount, request.items[0]?.currency ?? currency)}</p>
        <p>{t(refundStatusKeys[request.refund.status.toLowerCase() as keyof typeof refundStatusKeys] ?? "buyer.returnProgressUnknown")}</p>
      </div> : null}
    </article>)}
    {query.data && (query.data.meta.hasPreviousPage || query.data.meta.hasNextPage) ? <nav aria-label={t("buyer.returnProgressPages")} className="flex items-center justify-between gap-2">
      <Button variant="outline" disabled={!query.data.meta.hasPreviousPage || query.isFetching} onClick={() => setPage(page - 1)}>{t("common.previousPage")}</Button>
      <span className="text-sm">{page} / {query.data.meta.totalPages}</span>
      <Button variant="outline" disabled={!query.data.meta.hasNextPage || query.isFetching} onClick={() => setPage(page + 1)}>{t("common.nextPage")}</Button>
    </nav> : null}
  </section>;
}
