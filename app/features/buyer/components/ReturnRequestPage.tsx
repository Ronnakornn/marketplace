"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcwIcon } from "lucide-react";
import { BuyerEmptyState, BuyerErrorState, BuyerLoadingList } from "#/components/BuyerState";
import { BuyerTopBar } from "#/components/BuyerShell";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";
import { createReturnRequest, fetchOrder } from "#/features/buyer/api";
import { uploadBuyerImage } from "#/features/buyer/upload-helper";
import { useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import { ApiClientError } from "#/lib/api-client";

const reasonKeys = ["buyer.damagedItem", "buyer.wrongItem", "buyer.missingParts", "buyer.qualityIssue"] as const;
type ReturnReasonKey = (typeof reasonKeys)[number];

export function ReturnRequestPage({ orderId }: { orderId: string }) {
  const localePath = useLocalePath();
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [quantityInput, setQuantityInput] = useState("1");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [reason, setReason] = useState<ReturnReasonKey>(reasonKeys[0]);
  const [description, setDescription] = useState("");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const orderQuery = useQuery({ queryKey: ["buyer-order", orderId], queryFn: () => fetchOrder(orderId) });
  const eligibleItems = useMemo(
    () => ["delivered", "fulfilled"].includes(orderQuery.data?.status.toLowerCase() ?? "")
      ? (orderQuery.data?.items ?? []).filter((item) => item.fulfillmentStatus.toLowerCase() === "delivered" && item.remainingReturnQuantity > 0 && !item.hasActiveReturn)
      : [],
    [orderQuery.data],
  );
  const selected = selectedItemId || eligibleItems[0]?.id || "";
  const selectedItem = eligibleItems.find((item) => item.id === selected);
  const quantity = Number(quantityInput);
  const validQuantity = Number.isInteger(quantity) && quantity > 0 && quantity <= (selectedItem?.remainingReturnQuantity ?? 0);
  const returnMutation = useMutation({
    mutationFn: async () => {
      if (!validQuantity) throw new Error(t("buyer.invalidReturnQuantity"));
      const uploads = await Promise.all(imageFiles.map((file) => uploadBuyerImage(file, t("buyer.uploadFailed"))));
      return createReturnRequest({
        orderId,
        orderItemId: selected,
        quantity,
        reason: t(reason),
        description,
        uploadIds: uploads.map((upload) => upload.id),
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["buyer-order", orderId] }),
        queryClient.invalidateQueries({ queryKey: ["buyer-returns", orderId] }),
      ]);
    },
  });
  function returnErrorMessage() {
    const error = returnMutation.error;
    switch (error instanceof ApiClientError ? error.code : undefined) {
      case "RETURN_WINDOW_EXPIRED": return t("buyer.returnWindowExpired");
      case "ORDER_NOT_DELIVERED": return t("buyer.orderNotFullyDelivered");
      case "RETURN_DELIVERY_EVIDENCE_MISSING": return t("buyer.returnDeliveryEvidenceMissing");
      default: return error?.message;
    }
  }

  if (returnMutation.isSuccess) {
    return <>
      <BuyerTopBar />
      <div className="mx-auto max-w-3xl px-3 py-8">
        <section className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm" aria-labelledby="return-success-title">
          <RotateCcwIcon className="size-10 rounded-full bg-emerald-50 p-2 text-emerald-700" aria-hidden="true" />
          <h1 id="return-success-title" className="text-2xl font-bold text-slate-950">{t("buyer.returnSubmitted")}</h1>
          <p role="status" className="text-slate-600">{t("buyer.returnAwaitingSeller")}</p>
          <Button asChild className="bg-orange-600 hover:bg-orange-700"><Link href={localePath(`/orders/${orderId}`)}>{t("buyer.viewReturnProgress")}</Link></Button>
        </section>
      </div>
    </>;
  }

  return (
    <>
      <BuyerTopBar />
      <div className="mx-auto max-w-3xl space-y-4 px-3 pb-28 pt-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-950"><RotateCcwIcon className="size-5 shrink-0 text-orange-600" />{t("buyer.requestReturnRefund")}</h1>
        {orderQuery.isLoading ? <BuyerLoadingList /> : null}
        {orderQuery.isError ? <BuyerErrorState message={orderQuery.error.message} onRetry={() => void orderQuery.refetch()} /> : null}
        {orderQuery.data && eligibleItems.length === 0 ? (
          <BuyerEmptyState title={t("buyer.noItemsEligibleForReturn")} description={t("buyer.returnEligibilityDescription")} />
        ) : null}
        {eligibleItems.length > 0 ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="space-y-2">
              {eligibleItems.map((item) => (
                <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3 has-[:checked]:border-orange-200 has-[:checked]:bg-orange-50">
                  <input type="radio" name="returnItem" value={item.id} checked={selected === item.id} onChange={() => { setSelectedItemId(item.id); setQuantityInput("1"); }} className="mt-1 accent-orange-600" />
                  <span>
                    <span className="font-semibold text-slate-950">{item.productTitle}</span>
                    <span className="block text-sm text-slate-500">{item.variantTitle} - {item.shopName}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <Label htmlFor="return-quantity">{t("buyer.returnQuantity")}</Label>
              <Input id="return-quantity" type="number" min="1" max={selectedItem?.remainingReturnQuantity ?? 0} step="1" value={quantityInput} onChange={(event) => setQuantityInput(event.target.value)} />
              <p className="text-sm text-slate-600">{t("buyer.returnRemaining").replace("{count}", String(selectedItem?.remainingReturnQuantity ?? 0))}</p>
              {!validQuantity ? <p role="alert" className="text-sm text-red-600">{t("buyer.invalidReturnQuantity")}</p> : null}
            </div>
            <div className="mt-4 space-y-2">
              <Label htmlFor="return-reason">{t("buyer.reason")}</Label>
              <select id="return-reason" value={reason} onChange={(event) => setReason(event.target.value as ReturnReasonKey)} className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm">
                {reasonKeys.map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </div>
            <div className="mt-4 space-y-2">
              <Label htmlFor="return-description">{t("buyer.details")}</Label>
              <Textarea id="return-description" value={description} onChange={(event) => setDescription(event.target.value)} className="min-h-28 rounded-2xl" placeholder={t("buyer.returnEligibilityDescription")} />
            </div>
            <div className="mt-4 space-y-2">
              <Label htmlFor="return-images">{t("buyer.evidenceImages")}</Label>
              <Input
                id="return-images"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(event) => setImageFiles(Array.from(event.currentTarget.files ?? []).slice(0, 5))}
              />
              <p className="text-xs text-slate-500">{t("buyer.selectedImageCount").replace("{count}", String(imageFiles.length))}</p>
            </div>
            {returnMutation.isError ? <p role="alert" className="mt-3 text-sm text-red-600">{returnErrorMessage()}</p> : null}
          </section>
        ) : null}
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white p-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] shadow-[0_-12px_30px_rgba(15,23,42,0.12)]">
          <div className="mx-auto flex max-w-3xl gap-2">
            <Button className="flex-1 rounded-2xl bg-orange-600 hover:bg-orange-700" disabled={!selected || !validQuantity || returnMutation.isPending || returnMutation.isSuccess} onClick={() => returnMutation.mutate()}>
              {t("buyer.submitRequest")}
            </Button>
            <Button asChild variant="outline" className="rounded-2xl">
              <Link href={localePath(`/orders/${orderId}`)}>{t("common.back")}</Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
