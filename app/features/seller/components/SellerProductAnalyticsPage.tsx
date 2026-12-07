"use client";

import { compareMinorUnits, formatMinorCurrency, type MinorUnitValue } from "#/lib/money";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { BarChart3Icon, BoxesIcon, RefreshCwIcon, SearchIcon, ShoppingCartIcon, TrendingDownIcon } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "#/components/ui/select";
import { Input } from "#/components/ui/input";
import { SellerPageHeader } from "./SellerShell";
import { SellerDataTable } from "./SellerDataTable";
import { useLocale, useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import {
  type SellerProductAnalyticsFilters,
  type SellerProductAnalyticsProductMetric,
  type SellerProductAnalyticsRange,
  type SellerProductAnalyticsSkuMetric,
  useSellerProductAnalytics,
  validateSellerProductAnalyticsRange,
} from "../hooks/useSellerProductAnalytics";

const productStatusKeys: Record<string, string> = {
  DRAFT: "seller.products.statusDraft", PENDING_REVIEW: "seller.products.statusPendingReview", ACTIVE: "seller.manage.status.active",
  REJECTED: "seller.manage.status.rejected", SUSPENDED: "seller.products.suspended", ARCHIVED: "seller.products.archivedStatus",
};

const rangeOptions: SellerProductAnalyticsRange[] = ["7d", "30d", "90d", "custom"];

export function SellerProductAnalyticsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const localePath = useLocalePath();
  const [filters, setFilters] = useState<SellerProductAnalyticsFilters>({ range: "30d", sort: "revenue", page: 1, limit: 20 });
  const validationError = validateSellerProductAnalyticsRange(filters);
  const query = useSellerProductAnalytics(filters);
  const data = query.data;
  const summary = data?.summary;
  const isEmpty = !query.isLoading && !validationError && !summary?.views && !summary?.addToCart && !summary?.orders && !summary?.unitsSold && compareMinorUnits(summary?.revenue ?? 0, 0) === 0;

  const maxTrendValue = useMemo(() => Math.max(1, ...(data?.daily ?? []).map((item) => Math.max(item.views, item.addToCart, item.orders))), [data?.daily]);
  const productColumns = useMemo<ColumnDef<SellerProductAnalyticsProductMetric>[]>(() => [
    {
      id: "product",
      accessorFn: (product) => product.title,
      enableHiding: false,
      header: t("seller.analytics.product"),
      cell: ({ row }) => <div className="min-w-64"><Link href={localePath(`/seller/products/${row.original.productId}`)} className="font-semibold text-slate-950 no-underline">{row.original.title}</Link><p className="text-xs text-slate-500">{row.original.shop.name} / {t(productStatusKeys[row.original.status] ?? "order.statuses.unknown")}</p></div>,
    },
    { accessorKey: "views", header: t("seller.analytics.views"), cell: ({ row }) => formatNumber(row.original.views) },
    { accessorKey: "addToCart", header: t("seller.analytics.addToCart"), cell: ({ row }) => formatNumber(row.original.addToCart) },
    { accessorKey: "orders", header: t("seller.analytics.orders"), cell: ({ row }) => formatNumber(row.original.orders) },
    { accessorKey: "unitsSold", header: t("seller.analytics.units"), cell: ({ row }) => formatNumber(row.original.unitsSold) },
    { accessorKey: "revenue", header: t("seller.analytics.revenue"), cell: ({ row }) => formatMoney(row.original.revenue, row.original.currency, locale) },
    { accessorKey: "conversionRate", header: t("seller.analytics.conversion"), cell: ({ row }) => formatRate(row.original.conversionRate) },
  ], [locale, localePath, t]);

  function setRange(range: SellerProductAnalyticsRange) {
    setFilters((current) => ({ ...current, range, page: 1 }));
  }

  function setCustomDate(key: "from" | "to", value: string) {
    setFilters((current) => ({ ...current, [key]: value, range: "custom", page: 1 }));
  }

  function submitSearch(formData: FormData) {
    setFilters((current) => ({ ...current, q: String(formData.get("q") ?? ""), page: 1 }));
  }

  return (
    <>
      <SellerPageHeader title={t("seller.analytics.title")} description={t("seller.analytics.description")} />

      <Card className="min-w-0 rounded-lg border-slate-200 bg-white">
        <CardContent className="grid gap-4 pt-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("seller.analytics.dateRange")}>
              {rangeOptions.map((option) => (
                <Button key={option} type="button" variant={filters.range === option ? "default" : "outline"} aria-pressed={filters.range === option} onClick={() => setRange(option)}>
                  {option === "7d" ? t("seller.analytics.days7") : option === "30d" ? t("seller.analytics.days30") : option === "90d" ? t("seller.analytics.days90") : t("seller.analytics.custom")}
                </Button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
              <label className="space-y-1 text-sm font-medium text-slate-700">
                {t("seller.analytics.startDate")}
                <Input type="date" value={filters.from ?? ""} onChange={(event) => setCustomDate("from", event.target.value)} />
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                {t("seller.analytics.endDate")}
                <Input type="date" value={filters.to ?? ""} onChange={(event) => setCustomDate("to", event.target.value)} />
              </label>
            </div>
            {validationError ? <p className="text-sm font-medium text-red-700">{validationError}</p> : null}
          </div>
          <form action={submitSearch} className="flex min-w-0 gap-2">
            <Input name="q" aria-label={t("seller.analytics.searchAnalytics")} placeholder={t("seller.analytics.searchProduct")} defaultValue={filters.q ?? ""} />
            <Button type="submit" variant="outline"><SearchIcon className="size-4" />{t("seller.analytics.search")}</Button>
          </form>
        </CardContent>
      </Card>

      {query.error ? <AnalyticsErrorState error={query.error} retry={() => void query.refetch()} /> : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <KpiCard label={t("seller.analytics.views")} value={formatNumber(summary?.views)} loading={query.isLoading} />
        <KpiCard label={t("seller.analytics.addToCart")} value={formatNumber(summary?.addToCart)} loading={query.isLoading} />
        <KpiCard label={t("seller.analytics.orders")} value={formatNumber(summary?.orders)} loading={query.isLoading} />
        <KpiCard label={t("seller.analytics.unitsSold")} value={formatNumber(summary?.unitsSold)} loading={query.isLoading} />
        <KpiCard label={t("seller.analytics.revenue")} value={formatMoney(summary?.revenue, summary?.currency, locale)} loading={query.isLoading} />
        <KpiCard label={t("seller.analytics.conversion")} value={formatRate(summary?.conversionRate)} loading={query.isLoading} />
      </section>

      {isEmpty ? <EmptyState message={t("seller.analytics.emptyRange")} /> : null}

      <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.6fr)]">
        <Card className="min-w-0 rounded-lg border-slate-200 bg-white">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base"><BarChart3Icon className="size-4 text-emerald-600" />{t("seller.analytics.dailyTrend")}</CardTitle>
            {query.isLoading ? <span className="text-sm text-slate-500">{t("seller.analytics.loadingChart")}</span> : null}
          </CardHeader>
          <CardContent>
            {data?.daily.length ? (
              <div className="h-72 overflow-x-auto">
                <div className="flex h-full min-w-[620px] items-end gap-2 border-b border-l border-slate-200 px-3 pb-6">
                  {data.daily.map((item) => {
                    const date = formatCalendarDay(item.date);
                    return <div key={date} className="flex flex-1 flex-col items-center gap-2">
                      <div className="flex h-52 w-full items-end justify-center gap-1">
                        <TrendBar label={t("seller.analytics.trendViews").replace("{date}", date)} value={item.views} max={maxTrendValue} className="bg-slate-700" />
                        <TrendBar label={t("seller.analytics.trendAddToCart").replace("{date}", date)} value={item.addToCart} max={maxTrendValue} className="bg-emerald-600" />
                        <TrendBar label={t("seller.analytics.trendOrders").replace("{date}", date)} value={item.orders} max={maxTrendValue} className="bg-amber-500" />
                      </div>
                      <span className="w-16 truncate text-center text-[11px] text-slate-500">{date.slice(5)}</span>
                    </div>;
                  })}
                </div>
              </div>
            ) : <EmptyState message={query.isLoading ? t("seller.analytics.loadingDailyTrend") : t("seller.analytics.emptyDailyTrend")} />}
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-lg border-slate-200 bg-white">
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShoppingCartIcon className="size-4 text-emerald-600" />{t("seller.analytics.topSkus")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {(summary?.topSkus?.length ? summary.topSkus : data?.skus ?? []).length ? (summary?.topSkus?.length ? summary.topSkus : data?.skus ?? []).map((sku) => (
              <SkuRow key={sku.variantId} sku={sku} />
            )) : <EmptyState message={query.isLoading ? t("seller.analytics.loadingSkus") : t("seller.analytics.emptySkus")} />}
          </CardContent>
        </Card>
      </section>

      <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="min-w-0 overflow-hidden rounded-lg border-slate-200 bg-white">
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><BoxesIcon className="size-4 text-emerald-600" />{t("seller.analytics.performance")}</CardTitle></CardHeader>
          <CardContent className="p-4 sm:p-6">
            <SellerDataTable columns={productColumns} data={data?.products ?? []} getRowId={(product) => product.productId} isLoading={query.isLoading} loadingMessage={t("seller.analytics.loadingProducts")} emptyMessage={t("seller.analytics.emptyProducts")} className="overflow-x-auto" searchable={false} pagination={{
              pageIndex: (filters.page ?? 1) - 1,
              pageSize: filters.limit ?? 20,
              totalRows: data?.productPagination?.total ?? 0,
              onPaginationChange: (updater) => setFilters((current) => {
                const previous = { pageIndex: (current.page ?? 1) - 1, pageSize: current.limit ?? 20 };
                const next = typeof updater === "function" ? updater(previous) : updater;
                return { ...current, page: next.pageIndex + 1, limit: next.pageSize };
              }),
            }} renderToolbar={() => <Select value={filters.sort ?? "revenue"} onValueChange={(sort) => setFilters((current) => ({ ...current, sort, page: 1 }))}><SelectTrigger className="w-full sm:w-56" aria-label={t("seller.operationsUi.analyticsSort")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="revenue">{t("seller.analytics.revenue")}</SelectItem><SelectItem value="views">{t("seller.analytics.views")}</SelectItem><SelectItem value="orders">{t("seller.analytics.orders")}</SelectItem><SelectItem value="unitsSold">{t("seller.analytics.unitsSold")}</SelectItem></SelectContent></Select>} />
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-lg border-slate-200 bg-white">
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><TrendingDownIcon className="size-4 text-amber-600" />{t("seller.analytics.lowPerforming")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {summary?.lowPerformingProducts?.length ? summary.lowPerformingProducts.map((product) => (
              <div key={product.productId} className="rounded-md border border-slate-200 p-3">
                <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-950">{product.title}</p>
                    <p className="text-xs text-slate-500">{t("seller.analytics.lowPerformerSummary").replace("{views}", formatNumber(product.views)).replace("{conversion}", formatRate(product.conversionRate))}</p>
                  </div>
                  <Link href={localePath(`/seller/products/${product.productId}`)} className="shrink-0 text-xs font-semibold text-emerald-700 no-underline">{t("seller.analytics.tune")}</Link>
                </div>
              </div>
            )) : <EmptyState message={query.isLoading ? t("seller.analytics.loadingLowPerformers") : t("seller.analytics.emptyLowPerformers")} />}
          </CardContent>
        </Card>
      </section>
    </>
  );
}

function KpiCard({ label, value, loading }: { label: string; value: string; loading: boolean }) {
  return (
    <Card className="min-w-0 rounded-lg border-slate-200 bg-white">
      <CardContent className="pt-6">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-2 break-all text-2xl font-semibold text-slate-950">{loading ? "..." : value}</p>
      </CardContent>
    </Card>
  );
}

function TrendBar({ label, value, max, className }: { label: string; value: number; max: number; className: string }) {
  return <div role="img" aria-label={`${label}: ${value}`} className={`w-3 rounded-t ${className}`} style={{ height: `${Math.max(4, (value / max) * 100)}%` }} />;
}

function SkuRow({ sku }: { sku: SellerProductAnalyticsSkuMetric }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-950">{sku.sku}</p>
          <p className="truncate text-xs text-slate-500">{sku.productTitle} / {sku.title}</p>
        </div>
        <p className="min-w-0 break-all text-sm font-semibold text-slate-950">{formatMoney(sku.revenue, sku.currency, locale)}</p>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t("seller.analytics.skuSummary").replace("{units}", formatNumber(sku.unitsSold)).replace("{orders}", formatNumber(sku.orders))}</p>
    </div>
  );
}

function AnalyticsErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations();
  return (
    <Card role="alert" className="border-red-200 bg-red-50">
      <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-red-700">{error instanceof Error ? error.message : t("seller.analytics.loadError")}</p>
        <Button type="button" variant="outline" onClick={retry}><RefreshCwIcon className="size-4" />{t("common.retry")}</Button>
      </CardContent>
    </Card>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">{message}</div>;
}

function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat("en-US").format(value ?? 0);
}

function formatMoney(cents: MinorUnitValue | null | undefined, currency: string | null | undefined = "THB", locale = "en") {
  return formatMinorCurrency(cents ?? 0, locale, currency ?? "THB");
}

function formatRate(value: number | null | undefined) {
  return new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 }).format(value ?? 0);
}

function formatCalendarDay(value: unknown) {
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "").slice(0, 10);
}
