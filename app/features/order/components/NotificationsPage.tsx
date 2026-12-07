"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useMutation, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon, CheckCheckIcon, CreditCardIcon, MegaphoneIcon, MessageCircleIcon, PackageIcon, RotateCcwIcon } from "lucide-react";
import { BuyerEmptyState, BuyerErrorState, BuyerLoadingList } from "#/components/BuyerState";
import { BuyerTopBar } from "#/components/BuyerShell";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { fetchNotifications, type NotificationCategory } from "#/features/buyer/api";
import { useFormatters, useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import { useSession } from "#/lib/auth-client";
import { requestApi } from "#/lib/api-client";
import { PushNotificationManager } from "./PushNotificationManager";

const tabs = [
  { value: "all", labelKey: "notification.all" },
  { value: "order", labelKey: "notification.orders" },
  { value: "payment", labelKey: "notification.payments" },
  { value: "refund", labelKey: "notification.returns" },
  { value: "chat", labelKey: "notification.chat" },
  { value: "promotion", labelKey: "notification.promos" },
] as const;

const subscribeToHydration = () => () => undefined;

export function NotificationsPage({ showTopBar = true, scope = "all" }: { showTopBar?: boolean; scope?: "all" | "seller" }) {
  const queryClient = useQueryClient();
  const t = useTranslations();
  const formatters = useFormatters();
  const localePath = useLocalePath();
  const { data: currentSession } = useSession();
  const hasHydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const session = hasHydrated ? currentSession : null;
  const [tab, setTab] = useState<NonNullable<NotificationCategory>>("all");
  const notificationsQuery = useInfiniteQuery({
    queryKey: ["notifications", "list", session?.user.id, scope, tab],
    enabled: Boolean(session?.user.id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fetchNotifications(scope, { cursor: pageParam, category: tab, limit: 30 }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const readAllMutation = useMutation({
    mutationFn: () => requestApi(`/api/notifications/read-all${scope === "seller" ? "?scope=seller" : ""}`, { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const notifications = notificationsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      {showTopBar ? <BuyerTopBar /> : null}
      <div className="mx-auto max-w-3xl space-y-3 px-3 py-4">
        <h1 className="text-2xl font-bold text-slate-950">{t(scope === "seller" ? "seller.nav.notifications" : "buyer.notifications")}</h1>
        {scope === "all" ? <PushNotificationManager /> : null}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {tabs.map((item) => (
              <Button key={item.value} aria-pressed={tab === item.value} variant={tab === item.value ? "default" : "ghost"} className={tab === item.value ? "rounded-full bg-orange-600 hover:bg-orange-700" : "rounded-full"} onClick={() => setTab(item.value)}>
                {t(item.labelKey)}
              </Button>
            ))}
          </div>
          <div className="flex justify-end border-t border-slate-100 pt-3">
            <Button variant="outline" className="rounded-full" disabled={readAllMutation.isPending} aria-busy={readAllMutation.isPending} onClick={() => readAllMutation.mutate()}>
              <CheckCheckIcon className="size-4" />
              {t("notification.readAll")}
            </Button>
          </div>
        </div>
        {readAllMutation.isError ? <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("notification.readAllError")}</p> : null}
        {notificationsQuery.isLoading ? <BuyerLoadingList /> : null}
        {notificationsQuery.isError ? <BuyerErrorState message={notificationsQuery.error.message} onRetry={() => void notificationsQuery.refetch()} /> : null}
        {notificationsQuery.isSuccess && notifications.length === 0 && tab === "all" ? <BuyerEmptyState title={t("notification.emptyTitle")} description={t("notification.emptyDescription")} /> : null}
        {notificationsQuery.isSuccess && tab !== "all" && notifications.length === 0 ? <BuyerEmptyState title={t("notification.emptyCategoryTitle")} description={t("notification.emptyCategoryDescription")} /> : null}
        {notifications.map((notification) => {
          const Icon = notificationIcon(notification.type);
          const targetPath = notificationTargetPath(notification, scope);
          const card = (
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-orange-300">
              <div className="flex gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600"><Icon className="size-5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="min-w-0 break-words font-semibold text-slate-950">{formatNotificationTitle(notification, t, scope)}</h2>
                    <Badge variant={notification.readAt ? "outline" : "default"} className="rounded-md">{formatNotificationType(notification.type, t, scope)}</Badge>
                  </div>
                  {formatNotificationBody(notification, t, scope) ? <p className="mt-1 break-words text-sm text-slate-600">{formatNotificationBody(notification, t, scope)}</p> : null}
                  <p className="mt-2 text-xs text-slate-400">{formatters.date(notification.createdAt)}</p>
                </div>
              </div>
            </article>
          );
          return targetPath
            ? <Link key={notification.id} href={localePath(targetPath)} className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2">{card}</Link>
            : <div key={notification.id}>{card}</div>;
        })}
        {notificationsQuery.hasNextPage ? <Button variant="outline" disabled={notificationsQuery.isFetchingNextPage} onClick={() => void notificationsQuery.fetchNextPage()}>{t(notificationsQuery.isFetchingNextPage ? "notification.loadingMore" : "notification.loadMore")}</Button> : null}
      </div>
    </>
  );
}

function notificationTargetPath(notification: { type: string; data: Record<string, unknown> | null }, scope: "all" | "seller"): string | null {
  const roomId = notification.data?.roomId;
  const shopId = notification.data?.shopId;
  if (notificationTypeGroup(notification.type) === "chat" && typeof roomId === "string") {
    const route = scope === "seller" ? `/seller/chat/${encodeURIComponent(roomId)}` : `/chat/${encodeURIComponent(roomId)}`;
    return scope === "seller" && typeof shopId === "string" ? `${route}?shopId=${encodeURIComponent(shopId)}` : route;
  }
  const targetPath = notification.data?.targetPath;
  if (typeof targetPath === "string" && targetPath.startsWith("/")) return targetPath;
  const orderId = notification.data?.orderId;
  return typeof orderId === "string" ? `/orders/${encodeURIComponent(orderId)}` : null;
}

function formatNotificationType(type: string, t: ReturnType<typeof useTranslations>, scope: "all" | "seller"): string {
  const normalized = type.toLowerCase();
  if (notificationTypeGroup(type) === "chat") return t("notification.chat");
  if (scope === "seller" && normalized === "order_paid") return t("notification.event.sellerOrderPaid.badge");
  if (scope === "seller" && normalized === "payout_paid") return t("notification.event.sellerPayoutPaid.badge");
  if (scope === "seller" && normalized === "payout_rejected") return t("notification.event.sellerPayoutRejected.badge");
  if (normalized === "order_paid" && scope === "all") return t("notification.event.orderPaid.badge");
  const category = tabs.find((item) => item.value === notificationTypeGroup(type));
  return t(category?.labelKey ?? "notification.orders");
}

function formatNotificationTitle(notification: { type: string; title: string }, t: ReturnType<typeof useTranslations>, scope: "all" | "seller"): string {
  if (notificationTypeGroup(notification.type) === "chat") return t("chat.newMessage");
  if (scope === "seller" && notification.type.toLowerCase() === "order_paid") return t("notification.event.sellerOrderPaid.title");
  if (scope === "seller" && notification.type.toLowerCase() === "payout_paid") return t("notification.event.sellerPayoutPaid.title");
  if (scope === "seller" && notification.type.toLowerCase() === "payout_rejected") return t("notification.event.sellerPayoutRejected.title");
  if (notification.type.toLowerCase() === "order_paid" && scope === "all") return t("notification.event.orderPaid.title");
  return notification.title;
}

function formatNotificationBody(notification: { type: string; body: string | null; data: Record<string, unknown> | null }, t: ReturnType<typeof useTranslations>, scope: "all" | "seller"): string | null {
  if (notificationTypeGroup(notification.type) === "chat") return t("chat.notificationBody");
  if (scope === "seller" && notification.type.toLowerCase() === "order_paid") return t("notification.event.sellerOrderPaid.body");
  if (scope === "seller" && notification.type.toLowerCase() === "payout_paid") return t("notification.event.sellerPayoutPaid.body");
  if (scope === "seller" && notification.type.toLowerCase() === "payout_rejected") {
    const reason = notification.data?.reason;
    return typeof reason === "string" && reason
      ? t("notification.event.sellerPayoutRejected.body").replace("{reason}", reason)
      : t("notification.event.sellerPayoutRejected.bodyWithoutReason");
  }
  if (notification.type.toLowerCase() !== "order_paid" || scope === "seller") return notification.body;
  const orderNo = notification.data?.orderNo;
  return typeof orderNo === "string"
    ? t("notification.event.orderPaid.body").replace("{orderNo}", orderNo)
    : t("notification.event.orderPaid.bodyWithoutOrder");
}

function notificationTypeGroup(type: string) {
  const value = type.toLowerCase();
  if (value.includes("payment") || value.includes("payout")) return "payment";
  if (value.includes("refund") || value.includes("return")) return "refund";
  if (value.includes("chat")) return "chat";
  if (value.includes("promo") || value.includes("coupon")) return "promotion";
  return "order";
}

function notificationIcon(type: string) {
  const group = notificationTypeGroup(type);
  if (group === "payment") return CreditCardIcon;
  if (group === "refund") return RotateCcwIcon;
  if (group === "chat") return MessageCircleIcon;
  if (group === "promotion") return MegaphoneIcon;
  if (group === "order") return PackageIcon;
  return BellIcon;
}
