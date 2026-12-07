"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { HeartIcon, ImageIcon, ShoppingCartIcon, StoreIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { BuyerEmptyState, BuyerErrorState, BuyerLoadingGrid } from "#/components/BuyerState";
import { BuyerTopBar } from "#/components/BuyerShell";
import { Button } from "#/components/ui/button";
import { addCartItem, fetchFavoriteProducts, formatMoney, removeFavoriteProduct, type BuyerFavoriteProduct } from "#/features/buyer/api";
import { showAddToCartError, showAddToCartSuccess } from "#/features/product/cart-handoff";
import { useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import { resolveUploadedImageUrl } from "#/lib/assets";
import { useSession } from "#/lib/auth-client";
import { favoriteQueryKeys, updateFavoriteCaches } from "#/features/buyer/favorites";

export function WishlistPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const localePath = useLocalePath();
  const t = useTranslations();
  const { data: session } = useSession();
  const buyerId = session?.user.role === "USER" ? session.user.id : "";
  const favoriteQueryKey = favoriteQueryKeys.list(buyerId);
  const favoritesQuery = useInfiniteQuery({
    queryKey: favoriteQueryKey, initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchFavoriteProducts(pageParam),
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.page + 1 : undefined,
    enabled: Boolean(buyerId),
  });
  const removeMutation = useMutation({
    mutationFn: removeFavoriteProduct,
    onMutate: async (productId) => {
      await queryClient.cancelQueries({ queryKey: favoriteQueryKey });
      const previousFavorites = queryClient.getQueryData<InfiniteData<Awaited<ReturnType<typeof fetchFavoriteProducts>>>>(favoriteQueryKey);

      queryClient.setQueryData<InfiniteData<Awaited<ReturnType<typeof fetchFavoriteProducts>>>>(favoriteQueryKey, (current) =>
        current ? { ...current, pages: current.pages.map((page) => ({ ...page, items: page.items.filter((favorite) => favorite.productId !== productId) })) } : current,
      );

      return { previousFavorites, buyerId, favoriteQueryKey };
    },
    onSuccess: async (_result, productId, context) => {
      await updateFavoriteCaches(queryClient, context.buyerId, productId, false);
      toast.success(t("buyer.removedFromWishlist"), {
        description: t("buyer.removedFromWishlistDescription"),
      });
    },
    onError: async (error, _productId, context) => {
      if (context?.previousFavorites) {
        queryClient.setQueryData(context.favoriteQueryKey, context.previousFavorites);
      }

      await queryClient.invalidateQueries({ queryKey: context?.favoriteQueryKey ?? favoriteQueryKey });
      await queryClient.invalidateQueries({ queryKey: favoriteQueryKeys.all(context?.buyerId ?? buyerId) });
      toast.error(t("buyer.wishlistRemoveErrorTitle"), {
        description: error instanceof Error ? error.message : t("buyer.wishlistRemoveErrorDescription"),
      });
    },
  });
  const addToCartMutation = useMutation({
    mutationFn: ({ variantId }: { product: BuyerFavoriteProduct; variantId: string }) => addCartItem(variantId, 1),
    onSuccess: async (_cart, { product }) => {
      await queryClient.invalidateQueries({ queryKey: ["buyer-cart"] });
      showAddToCartSuccess({
        copy: {
          successTitle: t("cart.handoffAddedTitle"),
          successDescription: t("cart.handoffAddedDescription"),
          viewCart: t("cart.viewCart"),
          continueShopping: t("cart.continueShopping"),
        },
        context: {
          productTitle: product.title,
          variantTitle: product.purchaseVariant?.title,
        },
        onViewCart: () => router.push(localePath("/cart")),
      });
    },
    onError: async (error) => {
      await queryClient.invalidateQueries({ queryKey: ["buyer-cart"] });
      showAddToCartError({
        error,
        copy: {
          errorTitle: t("cart.handoffErrorTitle"),
          errorDescription: t("cart.handoffErrorDescription"),
        },
      });
    },
  });

  const favorites = favoritesQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <BuyerTopBar />
      <div className="mx-auto max-w-6xl space-y-4 px-3 pb-28 pt-4">
        <h1 className="text-2xl font-bold text-slate-950">{t("buyer.wishlist")}</h1>
        {favoritesQuery.isLoading ? <BuyerLoadingGrid /> : null}
        {favoritesQuery.isError ? <BuyerErrorState message={favoritesQuery.error.message} onRetry={() => void favoritesQuery.refetch()} /> : null}
        {favoritesQuery.isSuccess && favorites.length === 0 ? (
          <div className="space-y-3">
            <BuyerEmptyState title={t("buyer.noFavoritesTitle")} description={t("buyer.noFavoritesDescription")} />
            <div className="flex justify-center">
              <Button asChild className="h-11 rounded-2xl bg-orange-600 px-5 hover:bg-orange-700">
                <Link href={localePath("/")}>{t("buyer.shopMore")}</Link>
              </Button>
            </div>
          </div>
        ) : null}
        {favorites.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {favorites.map((favorite) => {
              const isRemoving = removeMutation.isPending && removeMutation.variables === favorite.productId;
              const imageUrl = resolveUploadedImageUrl(favorite.imageUrls[0]);
              const disabledReason = getAddToCartDisabledReason(favorite, t);
              const canAddToCart = Boolean(favorite.purchaseVariant) && !disabledReason;
              const isAdding = addToCartMutation.isPending && addToCartMutation.variables?.product.productId === favorite.productId;
              const availabilityLabel = disabledReason ?? (
                favorite.purchaseVariant?.stock && favorite.purchaseVariant.stock <= 5
                  ? t("buyer.onlyLeft").replace("{count}", String(favorite.purchaseVariant.stock))
                  : t("buyer.readyToShip")
              );

              return (
                <article key={favorite.id} className="group flex min-h-full flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <Link href={localePath(`/products/${favorite.productId}`)} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
                    <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-gradient-to-br from-orange-50 via-white to-slate-100 text-orange-500">
                      {imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imageUrl} alt={favorite.title} className="absolute inset-0 h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
                      ) : (
                        <ImageIcon className="size-12 opacity-70" />
                      )}
                    </div>
                  </Link>
                  <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <StoreIcon className="size-3.5 shrink-0 text-orange-500" />
                        <span className="truncate">{favorite.shop.name}</span>
                      </div>
                      <Link href={localePath(`/products/${favorite.productId}`)} className="line-clamp-2 min-h-10 font-semibold leading-5 text-slate-950 hover:text-orange-600">
                        {favorite.title}
                      </Link>
                      <p className="mt-2 break-all text-lg font-bold text-orange-600">{formatMoney(favorite.price, favorite.currency)}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700">
                          <HeartIcon className="size-3.5 fill-orange-500 text-orange-500" />
                          {t("buyer.wishlist")}
                        </span>
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${disabledReason ? "bg-slate-100 text-slate-500" : "bg-emerald-50 text-emerald-700"}`}>
                          {availabilityLabel}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                      <Button
                        type="button"
                        className="h-11 rounded-2xl bg-orange-600 px-3 hover:bg-orange-700"
                        disabled={!canAddToCart || isAdding}
                        title={disabledReason ?? t("buyer.addFavoriteToCart").replace("{title}", favorite.title)}
                        onClick={() => {
                          if (!favorite.purchaseVariant || disabledReason) return;
                          addToCartMutation.mutate({ product: favorite, variantId: favorite.purchaseVariant.id });
                        }}
                      >
                        <ShoppingCartIcon className="size-4" />
                        <span className="truncate">{isAdding ? t("product.adding") : t("common.add")}</span>
                      </Button>
                      <Button asChild variant="outline" className="size-11 rounded-2xl px-0">
                        <Link href={localePath(`/products/${favorite.productId}`)} aria-label={t("buyer.viewFavorite").replace("{title}", favorite.title)}>
                          <ImageIcon className="size-4" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-11 rounded-2xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                        disabled={isRemoving}
                        aria-label={t("buyer.removeFavorite").replace("{title}", favorite.title)}
                        onClick={() => removeMutation.mutate(favorite.productId)}
                      >
                        <Trash2Icon className="size-4" />
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
        {removeMutation.isError && favorites.length > 0 ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {removeMutation.error instanceof Error ? removeMutation.error.message : t("buyer.wishlistRemoveFallback")}
          </div>
        ) : null}
        {favoritesQuery.hasNextPage ? <div className="flex justify-center"><Button type="button" onClick={() => void favoritesQuery.fetchNextPage()} disabled={favoritesQuery.isFetchingNextPage} aria-busy={favoritesQuery.isFetchingNextPage}>{t(favoritesQuery.isFetchingNextPage ? "common.loading" : "common.loadMore")}</Button></div> : null}
        {favoritesQuery.isFetching && !favoritesQuery.isLoading ? (
          <div className="text-center text-sm text-slate-500">{t("common.loading")}</div>
        ) : null}
      </div>
    </>
  );
}

function getAddToCartDisabledReason(favorite: BuyerFavoriteProduct, t: ReturnType<typeof useTranslations>): string | null {
  if (favorite.status !== "ACTIVE") return t("product.productUnavailable");
  if (favorite.shop.status !== "ACTIVE") return t("product.shopUnavailable");
  if (!favorite.purchaseVariant) return t("product.chooseOptions");
  if (favorite.purchaseVariant.stock <= 0) return t("product.outOfStock");
  return null;
}
