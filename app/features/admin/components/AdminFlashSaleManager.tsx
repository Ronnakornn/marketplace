"use client";

import { formatMinorCurrency, type MinorUnitValue } from "#/lib/money";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BoltIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "#/components/ui/button";
import { CardContent } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "#/components/ui/select";
import { useFormatters, useTranslations } from "#/i18n/client";
import { api } from "#/lib/eden";
import { useAdminProductsList } from "../hooks/useAdminOperations";
import { AdminDataShell } from "./AdminDataShell";

const statuses = ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED", "ENDED", "CANCELLED"] as const;
type FlashSaleStatus = (typeof statuses)[number];

function toIsoDate(value: FormDataEntryValue | null) {
  return new Date(String(value ?? "")).toISOString();
}

function formatMoney(cents: MinorUnitValue) {
  return formatMinorCurrency(cents, "th-TH", "THB");
}

export function AdminFlashSaleManager() {
  const t = useTranslations();
  const formatters = useFormatters();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["admin", "flash-sales", { page, q: search }],
    queryFn: async () => {
      const { data, error } = await api.api.admin["flash-sales"].get({ query: { page, limit: 10, q: search.trim() || undefined } });
      if (error) throw error;
      return data;
    },
  });
  const productsQuery = useAdminProductsList({ page: 1, limit: 100, status: "ACTIVE" });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin", "flash-sales"] });
  const create = useMutation({
    mutationFn: async (input: { title: string; status: FlashSaleStatus; startsAt: string; endsAt: string }) => {
      const { data, error } = await api.api.admin["flash-sales"].post(input);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: async ({ flashSaleId, ...input }: { flashSaleId: string; status: FlashSaleStatus }) => {
      const { data, error } = await api.api.admin["flash-sales"]({ flashSaleId }).patch(input);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
  const addItem = useMutation({
    mutationFn: async (input: { flashSaleId: string; productId: string; variantId: string; salePriceBaht: number | string; stockLimit: number; perUserLimit: number | null }) => {
      const { flashSaleId, ...body } = input;
      const { data, error } = await api.api.admin["flash-sales"]({ flashSaleId }).items.post(body);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
  const updateItem = useMutation({
    mutationFn: async ({ itemId, ...body }: { itemId: string; salePriceBaht?: number | string; stockLimit?: number; perUserLimit?: number | null }) => {
      const { data, error } = await api.api.admin["flash-sale-items"]({ itemId }).patch(body);
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
  const deleteItem = useMutation({
    mutationFn: async (itemId: string) => {
      const { data, error } = await api.api.admin["flash-sale-items"]({ itemId }).delete();
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
  const rows = query.data?.data ?? [];
  const productOptions = (productsQuery.data?.items ?? []).flatMap((product) => product.variants
    .filter((variant) => variant.status === "ACTIVE")
    .map((variant) => ({ productId: product.id, variantId: variant.id, label: `${product.title} · ${variant.title} (${variant.sku})` })));
  const hasMutationError = create.isError || update.isError || addItem.isError || updateItem.isError || deleteItem.isError;

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    create.mutate({
      title: String(values.get("title") ?? "").trim(),
      status: String(values.get("status")) as FlashSaleStatus,
      startsAt: toIsoDate(values.get("startsAt")),
      endsAt: toIsoDate(values.get("endsAt")),
    }, { onSuccess: () => form.reset() });
  }

  return <AdminDataShell title={t("admin.flashSales.title")} description={t("admin.flashSales.description")} icon={BoltIcon} search={search} searchPlaceholder={t("admin.flashSales.search")} onSearchChange={(value) => { setSearch(value); setPage(1); }} isLoading={query.isLoading} error={query.error} onRetry={() => void query.refetch()}>
    <CardContent className="space-y-5 p-5">
      <form className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={handleCreate}>
        <Label className="grid min-w-0 gap-2">{t("admin.flashSales.name")}<Input name="title" required className="border-input bg-background text-foreground" /></Label>
        <div className="grid min-w-0 gap-2"><Label htmlFor="flash-sale-status">{t("common.status")}</Label><Select name="status" defaultValue="DRAFT"><SelectTrigger id="flash-sale-status" className="w-full border-input bg-background text-foreground"><SelectValue /></SelectTrigger><SelectContent>{statuses.map((status) => <SelectItem key={status} value={status}>{t(`admin.flashSales.status.${status}`)}</SelectItem>)}</SelectContent></Select></div>
        <Label className="grid min-w-0 gap-2 text-foreground">{t("admin.flashSales.startsAt")}<Input name="startsAt" required type="datetime-local" className="mt-1 border-input bg-background text-foreground" /></Label>
        <Label className="grid min-w-0 gap-2 text-foreground">{t("admin.flashSales.endsAt")}<Input name="endsAt" required type="datetime-local" className="mt-1 border-input bg-background text-foreground" /></Label>
        <Button type="submit" disabled={create.isPending} className="xl:col-span-4"><PlusIcon className="size-4" />{t("admin.flashSales.create")}</Button>
      </form>
      {hasMutationError ? <p role="alert" className="text-sm text-destructive">{t("admin.flashSales.saveFailed")}</p> : null}
      <div className="grid gap-3">{rows.length ? rows.map((sale) => <article key={sale.id} className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 break-words"><p className="font-semibold text-foreground">{sale.title}</p><p className="text-xs text-muted-foreground">{formatters.date(sale.startsAt)} – {formatters.date(sale.endsAt)}</p></div>
          <div className="flex items-center gap-2"><Select value={sale.status} onValueChange={(status) => update.mutate({ flashSaleId: sale.id, status: status as FlashSaleStatus })}><SelectTrigger aria-label={`${t("common.status")} · ${sale.title}`} className="w-40 border-input bg-background text-foreground"><SelectValue /></SelectTrigger><SelectContent>{statuses.map((status) => <SelectItem key={status} value={status}>{t(`admin.flashSales.status.${status}`)}</SelectItem>)}</SelectContent></Select><span className="text-xs text-muted-foreground">{t("admin.flashSales.items").replace("{count}", String(sale.items.length))}</span></div>
        </div>
        {sale.status === "DRAFT" || sale.status === "SCHEDULED" ? <FlashItemForm campaignId={sale.id} productOptions={productOptions} pending={addItem.isPending} t={t} onSubmit={(input, form) => addItem.mutate(input, { onSuccess: () => form.reset() })} /> : null}
        <div className="space-y-2">{sale.items.map((item) => <form key={item.id} className="grid gap-2 rounded-lg border border-border p-3 items-end sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_auto]" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          updateItem.mutate({ itemId: item.id, salePriceBaht: values.get("salePriceBaht") ? String(values.get("salePriceBaht")) : undefined, stockLimit: values.get("stockLimit") ? Number(values.get("stockLimit")) : undefined, perUserLimit: values.get("perUserLimit") ? Number(values.get("perUserLimit")) : undefined });
        }}>
          <div className="min-w-0 break-all"><p className="text-sm font-medium text-foreground">{item.productId}</p><p className="text-xs text-muted-foreground">{item.variantId} · {formatMoney(item.salePrice)}</p></div>
          <Label className="grid min-w-0 gap-2">{t("admin.flashSales.salePrice")}<Input name="salePriceBaht" disabled={!canManageFlashSaleItems(sale)} type="number" min="0.01" step="0.01" placeholder={t("admin.flashSales.salePrice")} className="border-input bg-background text-foreground" /></Label>
          <Label className="grid min-w-0 gap-2">{t("admin.flashSales.stockLimit")}<Input name="stockLimit" disabled={!canManageFlashSaleItems(sale)} type="number" min={item.soldCount} placeholder={`${t("admin.flashSales.stockLimit")}: ${item.stockLimit}`} className="border-input bg-background text-foreground" /></Label>
          <Label className="grid min-w-0 gap-2">{t("admin.flashSales.perUserLimit")}<Input name="perUserLimit" disabled={!canManageFlashSaleItems(sale)} type="number" min="1" placeholder={`${t("admin.flashSales.perUserLimit")}: ${item.perUserLimit ?? "—"}`} className="border-input bg-background text-foreground" /></Label>
          <div className="flex gap-2"><Button type="submit" variant="outline" disabled={!canManageFlashSaleItems(sale) || updateItem.isPending}>{t("common.save")}</Button><Button type="button" size="icon" variant="destructive" disabled={!canManageFlashSaleItems(sale) || deleteItem.isPending} onClick={() => deleteItem.mutate(item.id)} aria-label={t("admin.flashSales.removeItem")}><Trash2Icon className="size-4" /></Button></div>
        </form>)}</div>
      </article>) : <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t("admin.flashSales.empty")}</p>}</div>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={page <= 1 || query.isFetching} onClick={() => setPage(current => current - 1)}>{t("common.previous")}</Button><Button variant="outline" disabled={!query.data?.meta.hasNextPage || query.isFetching} onClick={() => setPage(current => current + 1)}>{t("common.next")}</Button></div>
    </CardContent>
  </AdminDataShell>;
}

function canManageFlashSaleItems(sale: { status: string }) {
  return ["DRAFT", "SCHEDULED"].includes(sale.status);
}

function FlashItemForm({ campaignId, productOptions, pending, t, onSubmit }: {
  campaignId: string;
  productOptions: Array<{ productId: string; variantId: string; label: string }>;
  pending: boolean;
  t: (key: string) => string;
  onSubmit: (input: { flashSaleId: string; productId: string; variantId: string; salePriceBaht: number | string; stockLimit: number; perUserLimit: number | null }, form: HTMLFormElement) => void;
}) {
  return <form className="grid gap-2 items-end sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_auto]" onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const [productId, variantId] = String(values.get("variant") ?? "").split(":");
    if (!productId || !variantId) return;
    onSubmit({ flashSaleId: campaignId, productId, variantId, salePriceBaht: String(values.get("salePriceBaht")), stockLimit: Number(values.get("stockLimit")), perUserLimit: values.get("perUserLimit") ? Number(values.get("perUserLimit")) : null }, form);
  }}>
    <div className="grid min-w-0 gap-2"><Label htmlFor={`flash-variant-${campaignId}`}>{t("admin.flashSales.selectProduct")}</Label><Select name="variant" required><SelectTrigger id={`flash-variant-${campaignId}`} className="w-full border-input bg-background text-foreground"><SelectValue placeholder={t("admin.flashSales.selectProduct")} /></SelectTrigger><SelectContent>{productOptions.map((option) => <SelectItem key={option.variantId} value={`${option.productId}:${option.variantId}`}>{option.label}</SelectItem>)}</SelectContent></Select></div>
    <Label className="grid min-w-0 gap-2">{t("admin.flashSales.salePrice")}<Input name="salePriceBaht" required type="number" min="0.01" step="0.01" placeholder={t("admin.flashSales.salePrice")} className="border-input bg-background text-foreground" /></Label>
    <Label className="grid min-w-0 gap-2">{t("admin.flashSales.stockLimit")}<Input name="stockLimit" required type="number" min="1" placeholder={t("admin.flashSales.stockLimit")} className="border-input bg-background text-foreground" /></Label>
    <Label className="grid min-w-0 gap-2">{t("admin.flashSales.perUserLimit")}<Input name="perUserLimit" type="number" min="1" placeholder={t("admin.flashSales.perUserLimit")} className="border-input bg-background text-foreground" /></Label>
    <Button type="submit" disabled={pending}>{t("admin.flashSales.addItem")}</Button>
  </form>;
}
