"use client";

import { useState } from "react";
import { Button } from "#/components/ui/button";
import { useLocale, useTranslations } from "#/i18n/client";
import { formatMinorCurrency } from "#/lib/money";
import { type AdminOrder, useConfirmShipmentDelivery } from "../hooks/useAdminOperations";
import { AdminActionDialog } from "./AdminActionDialog";

export function AdminConfirmDeliveryAction({ order, shipment }: {
  order: Pick<AdminOrder, "orderNumber" | "grandTotal" | "currency">;
  shipment: Pick<AdminOrder["shipments"][number], "id" | "trackingNumber">;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const confirmDelivery = useConfirmShipmentDelivery();
  const target = [order.orderNumber, shipment.trackingNumber].filter(Boolean).join(" · ");

  return <>
    <Button size="sm" variant="outline" disabled={confirmDelivery.isPending} onClick={() => setOpen(true)}>
      {t("admin.shipments.confirmDelivered")}
    </Button>
    {open ? <AdminActionDialog
      action={t("admin.shipments.confirmDelivered")}
      description={t("admin.shipments.confirmDeliveryDescription")}
      target={target}
      recordId={shipment.id}
      amount={formatMinorCurrency(order.grandTotal, locale, order.currency)}
      currency={order.currency}
      field={{ label: t("admin.shipments.evidenceReference"), helper: t("admin.shipments.evidenceReferencePrompt"), minLength: 1, maxLength: 200 }}
      isPending={confirmDelivery.isPending}
      onClose={() => setOpen(false)}
      onConfirm={(evidenceReference) => confirmDelivery.mutateAsync({ shipmentId: shipment.id, evidenceReference })}
    /> : null}
  </>;
}
