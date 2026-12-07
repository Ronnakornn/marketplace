"use client";

import { compareMinorUnits, type MinorUnitValue } from "#/lib/money";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FlameIcon,
  Grid3X3Icon,
  HeartIcon,
  PackageIcon,
  ShoppingBagIcon,
  SparklesIcon,
  StarIcon,
  TicketPercentIcon,
} from "lucide-react";
import { BuyerTopBar, MobileBottomNavigation } from "#/components/BuyerShell";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import { addCartItem } from "#/features/buyer/api";
import {
  marketplaceHomeQueryOptions,
  normalizeMarketplaceHome,
  type DiscoveryHomeResponse,
  type MarketplaceBanner,
  type MarketplaceHomeData,
  type MarketplaceProductCard,
  type MarketplacePromotion,
  type MarketplaceShop,
} from "#/features/marketplace/queries";
import { ProductCard as BuyerProductCard } from "#/features/product/components/ProductCard";
import { FavoriteStatusesProvider } from "#/features/buyer/favorites";
import { showAddToCartError, showAddToCartSuccess } from "#/features/product/cart-handoff";
import { getAnonymousSessionId, trackDiscoveryEvent, useTrackVisibleProducts } from "#/features/tracking";
import { useFormatters, useLocale, useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import { resolveUploadedImageUrl } from "#/lib/assets";
import { MarketplaceHeroPromo } from "./MarketplaceHeroPromo";

interface MarketplaceHomeProps {
  initialHome?: DiscoveryHomeResponse;

  user?: {
    name?: string;
    email?: string;
    role?: string | null;
  } | null;
}
const categoryStyles = [
  "bg-rose-100 text-rose-600",
  "bg-pink-100 text-pink-600",
  "bg-slate-100 text-slate-900",
  "bg-emerald-100 text-emerald-900",
  "bg-orange-100 text-orange-700",
  "bg-violet-100 text-violet-600",
  "bg-lime-100 text-emerald-900",
  "bg-amber-100 text-amber-700",
  "bg-red-100 text-red-600",
  "bg-slate-100 text-slate-900",
];

const productGradients = [
  "from-orange-100 via-rose-100 to-white",
  "from-cyan-100 via-sky-100 to-white",
  "from-emerald-100 via-lime-100 to-white",
  "from-violet-100 via-fuchsia-100 to-white",
  "from-amber-100 via-orange-100 to-white",
  "from-slate-100 via-zinc-100 to-white",
];

const PERSONALIZATION_DELAY_MS = 10_000;

export function MarketplaceHome({ initialHome, user = null }: MarketplaceHomeProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const localePath = useLocalePath();
  const locale = useLocale();
  const formatters = useFormatters();
  const t = useTranslations();
  const [sessionId, setSessionId] = useState("");
  const canUseBuyerCart = user?.role === "USER";
  const homeQuery = useQuery({
    ...marketplaceHomeQueryOptions({ locale, limit: 12, sessionId }),
    initialData: sessionId ? undefined : initialHome,
    placeholderData: (previousData) => previousData,
    select: normalizeMarketplaceHome,
  });
  const addToCartMutation = useMutation({
    mutationFn: ({ product, variantId }: { product: MarketplaceProductCard; variantId: string }) => addCartItem(variantId, 1).then(() => product),
    onSuccess: async (product) => {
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
        },
        onViewCart: () => router.push(localePath("/cart")),
      });
    },
    onError: (error) => showAddToCartError({
      error,
      copy: {
        errorTitle: t("cart.handoffErrorTitle"),
        errorDescription: t("cart.handoffErrorDescription"),
      },
    }),
  });
  const [visibleCount, setVisibleCount] = useState(8);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);


  const home = homeQuery.data ?? emptyMarketplaceHome;
  const visibleProducts = home.recommendedProducts.slice(0, visibleCount);
  const categories = home.categories.map((category, index) => ({
      id: category.id,
      slug: category.slug,
      label: category.name,
      className: categoryStyles[index % categoryStyles.length] ?? categoryStyles.at(-1)!,
    }));
  const productImpressionsRef = useTrackVisibleProducts(
    [...visibleProducts, ...home.newArrivals, ...(home.flashSale?.items ?? [])].map((product) => ({ id: product.id, shop: { id: product.shop.id } })),
    "marketplace_home",
  );

  function handleAddToCart(product: MarketplaceProductCard) {
    if (!user) {
      router.push(localePath("/login"));
      return;
    }
    if (!canUseBuyerCart) return;
    if (product.variantId && product.stock !== 0) addToCartMutation.mutate({ product, variantId: product.variantId });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setSessionId(getAnonymousSessionId()), PERSONALIZATION_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const element = loadMoreRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisibleCount((current) => Math.min(home.recommendedProducts.length, current + 6));
        }
      },
      { rootMargin: "420px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [home.recommendedProducts.length]);

  return (
    <div className="min-h-screen bg-[#f7f8fb] pb-36 text-slate-950">
      <BuyerTopBar title={user?.name ? t("home.welcomeBack").replace("{name}", user.name) : t("common.marketplace")} prefetchLinks={false} />

      <FavoriteStatusesProvider productIds={[...visibleProducts, ...home.newArrivals, ...home.recentlyViewed].map((product) => product.id)}>
      <main ref={productImpressionsRef} className="mx-auto w-full max-w-6xl px-3 pb-10 pt-3 sm:px-5 lg:px-8">
        <h1 className="sr-only">{t("common.marketplace")}</h1>
        <HeroPromo banners={home.banners} />
        <VoucherStrip
          promotions={home.promotions}
          isLoading={homeQuery.isLoading}
        />
        <FlashSaleSection
          flashSale={home.flashSale}
          isLoading={homeQuery.isLoading}
          onAddToCart={handleAddToCart}
          pendingVariantId={addToCartMutation.variables?.variantId}
          formatMoney={formatters.currency}
        />
        <CategoryGrid categories={categories} isLoading={homeQuery.isLoading} />
        <ProductRail
          title={t("home.recommendedTitle")}
          subtitle={t("home.recommendedSubtitle")}
          products={visibleProducts}
          source="marketplace_home_recommended"
          isLoading={homeQuery.isLoading}
          isError={homeQuery.isError}
          emptyTitle={t("home.recommendedEmptyTitle")}
          emptyDescription={t("home.recommendedEmptyDescription")}
          hasMore={visibleCount < home.recommendedProducts.length}
          loadMoreRef={loadMoreRef}
          onAddToCart={handleAddToCart}
          pendingVariantId={addToCartMutation.variables?.variantId}
          formatMoney={formatters.currency}
          onRetry={() => void homeQuery.refetch()}
          prioritizeFirstImage
        />
        <ProductRail
          title={t("home.newArrivalsTitle")}
          subtitle={t("home.newArrivalsSubtitle")}
          products={home.newArrivals}
          source="marketplace_home_new_arrivals"
          isLoading={homeQuery.isLoading}
          isError={false}
          emptyTitle={t("home.newArrivalsEmptyTitle")}
          emptyDescription={t("home.newArrivalsEmptyDescription")}
          onAddToCart={handleAddToCart}
          pendingVariantId={addToCartMutation.variables?.variantId}
          formatMoney={formatters.currency}
        />
        <FeaturedShopsSection shops={home.featuredShops} isLoading={homeQuery.isLoading} />
        <ProductRail
          title={t("home.recentlyViewedTitle")}
          subtitle={t("home.recentlyViewedSubtitle")}
          products={home.recentlyViewed}
          source="marketplace_home_recently_viewed"
          isLoading={homeQuery.isLoading}
          isError={false}
          emptyTitle={t("home.recentlyViewedEmptyTitle")}
          emptyDescription={t("home.recentlyViewedEmptyDescription")}
          onAddToCart={handleAddToCart}
          pendingVariantId={addToCartMutation.variables?.variantId}
          formatMoney={formatters.currency}
        />
        {homeQuery.isError ? <HomeErrorState onRetry={() => void homeQuery.refetch()} /> : null}
      </main>
      </FavoriteStatusesProvider>

      <MobileBottomNavigation prefetchLinks={false} />
    </div>
  );
}
const emptyMarketplaceHome: MarketplaceHomeData = {
  banners: [],
  categories: [],
  flashSale: null,
  recommendedProducts: [],
  newArrivals: [],
  featuredShops: [],
  recentlyViewed: [],
  promotions: [],
};

function HeroPromo({ banners }: { banners: MarketplaceBanner[] }) {
  const t = useTranslations();
  const localePath = useLocalePath();
  const banner = banners[0];
  if (!banner) return null;
  const href = normalizeHomepageHref(banner.targetUrl, localePath("/search?q=deals"));
  return <MarketplaceHeroPromo
    banner={banner}
    href={href}
    voucherHref={localePath("/vouchers")}
    shopNowLabel={t("home.shopNow")}
    claimVoucherLabel={t("home.claimVoucher")}
    onBannerClick={() => trackDiscoveryEvent({ eventType: "banner_clicked", bannerId: banner.id, source: "marketplace_home_hero", position: 0 })}
  />;
}

function VoucherStrip({ promotions, isLoading }: { promotions: MarketplacePromotion[]; isLoading: boolean }) {
  const localePath = useLocalePath();
  if (isLoading) {
    return <div className="mt-3 flex gap-2 overflow-hidden">{Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-14 min-w-[154px] rounded-2xl" />)}</div>;
  }
  if (promotions.length === 0) return null;

  return (
    <section className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {promotions.slice(0, 3).map((promotion) => (
        <Link key={promotion.id} href={localePath("/vouchers")} prefetch={false} className="flex min-w-[154px] items-center gap-2 rounded-2xl border border-orange-100 bg-white px-3 py-2 shadow-sm transition hover:border-orange-200 hover:bg-orange-50">
          <div className="flex size-9 items-center justify-center rounded-full bg-orange-50 text-orange-700">
            <TicketPercentIcon className="size-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-950">{promotion.title}</p>
            <p className="text-xs text-slate-900">{promotion.description ?? promotion.code}</p>
          </div>
        </Link>
      ))}
    </section>
  );
}

function FlashSaleSection({
  flashSale,
  isLoading,
  onAddToCart,
  pendingVariantId,
  formatMoney,
}: {
  flashSale: MarketplaceHomeData["flashSale"];
  isLoading: boolean;
  onAddToCart: (product: MarketplaceProductCard) => void;
  pendingVariantId?: string;
  formatMoney: (cents: MinorUnitValue, currency?: string) => string;
}) {
  const t = useTranslations();
  const localePath = useLocalePath();
  const formatters = useFormatters();
  const products = flashSale?.items ?? [];
  if (!isLoading && !flashSale) return null;
  return (
    <section className="mt-5 min-h-[286px] rounded-3xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70 sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-full bg-red-50 text-red-600">
            <FlameIcon className="size-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">{flashSale?.title ?? t("home.flashSale")}</h2>
            <p className="text-xs text-slate-900">{flashSale?.description ?? (flashSale?.endsAt ? t("home.endsAt").replace("{time}", formatters.date(flashSale.endsAt, { dateStyle: "short" })) : t("home.limitedTimeDeals"))}</p>
          </div>
        </div>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isLoading ? Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-52 min-w-[132px] rounded-2xl" />
        )) : products.length ? products.map((product, index) => (
          <article key={product.id} data-product-id={product.id} className="min-w-[132px] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <Link
              href={localePath(`/products/${product.id}`)}
              prefetch={false}
              onClick={() => trackDiscoveryEvent({ eventType: "recommendation_clicked", productId: product.id, shopId: product.shop.id, source: "flash_sale", position: index })}
            >
              <ProductVisual product={product} compact />
            </Link>
            <div className="p-2">
              <p className="line-clamp-2 min-h-9 text-xs font-semibold text-slate-800">{product.title}</p>
              <p className="mt-1 text-base font-extrabold text-orange-700">{formatMoney(product.price, product.currency)}</p>
              <div className="mt-2 h-2 rounded-full bg-orange-100">
                <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-red-500" style={{ width: String(Math.min(92, 42 + product.soldCount * 4)) + "%" }} />
              </div>
              <p className="mt-1 text-[11px] text-slate-900">{product.soldCount.toLocaleString()} {t("product.sold")}</p>
              <Button
                size="sm"
                className="mt-2 h-8 w-full rounded-full bg-orange-700 text-white hover:bg-orange-800"
                disabled={!product.variantId || product.stock === 0 || pendingVariantId === product.variantId}
                onClick={() => onAddToCart(product)}
              >
                {pendingVariantId === product.variantId ? t("product.adding") : t("product.add")}
              </Button>
            </div>
          </article>
        )) : <SectionEmptyState title={t("home.noFlashSaleTitle")} description={t("home.noFlashSaleDescription")} />}
      </div>
    </section>
  );
}

function CategoryGrid({
  categories,
  isLoading,
}: {
  categories: Array<{ id: string; slug: string; label: string; className: string }>;
  isLoading: boolean;
}) {
  const t = useTranslations();
  const localePath = useLocalePath();
  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-slate-950">{t("common.categories")}</h2>
        <Grid3X3Icon className="size-5 text-slate-900" />
      </div>
      {isLoading ? <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4 sm:grid-cols-6 lg:grid-cols-8">{Array.from({ length: 10 }).map((_, index) => <Skeleton key={index} className="h-20 rounded-2xl" />)}</div> : null}
      <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4 sm:grid-cols-6 lg:grid-cols-8">
        {categories.map(({ id, slug, label, className }) => (
          <Link
            key={slug}
            href={localePath(`/categories/${slug}`)}
            prefetch={false}
            onClick={() => trackDiscoveryEvent({ eventType: "category_viewed", categoryId: id, source: "marketplace_home_categories" })}
            className="group flex min-w-0 flex-col items-center gap-2 rounded-2xl px-2 py-3 transition hover:bg-orange-50"
          >
            <span className={`flex size-11 items-center justify-center rounded-2xl ${className}`}>
              <PackageIcon className="size-5" />
            </span>
            <span className="w-full break-words text-center text-xs font-medium leading-5 text-slate-700">
              {label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ProductRail(props: {
  title: string;
  subtitle: string;
  source: string;
  products: MarketplaceProductCard[];
  isLoading: boolean;
  isError: boolean;
  emptyTitle: string;
  emptyDescription: string;
  hasMore?: boolean;
  loadMoreRef?: React.RefObject<HTMLDivElement | null>;
  onAddToCart: (product: MarketplaceProductCard) => void;
  pendingVariantId?: string;
  formatMoney: (cents: MinorUnitValue, currency?: string) => string;
  onRetry?: () => void;
  prioritizeFirstImage?: boolean;
}) {
  const t = useTranslations();
  return (
    <section className="mt-5">
      <div className="mb-3 flex items-center justify-between px-1">
        <div>
          <h2 className="text-lg font-extrabold text-slate-950">{props.title}</h2>
          <p className="text-xs text-slate-900">{props.subtitle}</p>
        </div>
        <SparklesIcon className="size-5 text-orange-500" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {props.products.map((product, index) => (
          <div key={[props.source, product.id, index].join("-")}>
            <BuyerProductCard
              product={product.buyerProduct}
              prefetch={false}
              eagerImage={props.prioritizeFirstImage && index === 0}
            />
          </div>
        ))}
        {props.isLoading ? Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-72 rounded-3xl" />
        )) : null}
      </div>
      {props.isError ? (
        <div className="mt-3 rounded-3xl border border-red-100 bg-white p-4 text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-950">{t("state.loadErrorTitle")}</p>
          {props.onRetry ? <Button className="mt-3 rounded-full" variant="outline" onClick={props.onRetry}>{t("state.retry")}</Button> : null}
        </div>
      ) : null}
      {!props.isLoading && !props.isError && props.products.length === 0 ? (
        <div className="mt-3 rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <p className="text-sm font-bold text-slate-950">{props.emptyTitle}</p>
          <p className="mt-1 text-xs text-slate-900">{props.emptyDescription}</p>
        </div>
      ) : null}
      <div ref={props.loadMoreRef} className="py-6 text-center text-xs text-slate-900">
        {props.hasMore ? t("home.loadingMore") : t("home.youAreCaughtUp")}
      </div>
    </section>
  );
}

function ProductVisual({ product, compact = false }: { product: MarketplaceProductCard; compact?: boolean }) {
  const t = useTranslations();
  const imageUrl = resolveUploadedImageUrl(product.imageUrl);
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${productGradients[Math.abs(hashString(product.id)) % productGradients.length]} ${compact ? "h-28" : "aspect-square"}`}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={product.title}
          className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          loading="lazy"
        />
      ) : null}
      {imageUrl ? <div className="absolute inset-0 bg-gradient-to-t from-slate-950/10 via-transparent to-transparent" /> : null}
      {product.originalPrice && compareMinorUnits(product.originalPrice, product.price) > 0 ? <div className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-1 text-[10px] font-bold text-orange-700 shadow-sm">{t("home.saleBadge")}</div> : null}
      <span className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-white/85 text-slate-900 shadow-sm">
        <HeartIcon className="size-4" />
        <span className="sr-only">{t("product.saveProduct")}</span>
      </span>
      <div className={`absolute inset-0 flex items-center justify-center ${imageUrl ? "hidden" : ""}`}>
        <ShoppingBagIcon className={`${compact ? "size-12" : "size-20"} text-slate-900/60`} />
      </div>
    </div>
  );
}

function FeaturedShopsSection({ shops, isLoading }: { shops: MarketplaceShop[]; isLoading: boolean }) {
  const localePath = useLocalePath();
  const t = useTranslations();
  if (isLoading) return <Skeleton className="mt-5 h-40 rounded-3xl" />;
  if (shops.length === 0) return <SectionEmptyState title={t("home.featuredShopsEmptyTitle")} description={t("home.featuredShopsEmptyDescription")} />;
  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-slate-950">{t("home.featuredShopsTitle")}</h2>
        <ShoppingBagIcon className="size-5 text-orange-500" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {shops.map((shop, index) => (
          <Link
            key={shop.id}
            href={localePath(["/shops", shop.slug || shop.id].join("/"))}
            prefetch={false}
            onClick={() => trackDiscoveryEvent({ eventType: "recommendation_clicked", shopId: shop.id, source: "marketplace_home_featured_shops", position: index })}
            className="min-w-0 rounded-2xl border border-slate-100 p-3 transition hover:bg-slate-50"
          >
            <p className="truncate text-sm font-extrabold text-slate-950">{shop.name}</p>
            <p className="mt-1 text-xs text-slate-900">
              {t("buyer.productsCount").replace("{count}", shop.productCount.toLocaleString())} · {t("buyer.followersCount").replace("{count}", shop.followerCount.toLocaleString())}
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><StarIcon className="size-3 fill-amber-400 text-amber-400" /> {shop.ratingAverage.toFixed(1)} ({shop.ratingCount})</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

function HomeErrorState({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations();
  return (
    <div className="mt-5 rounded-3xl border border-red-100 bg-white p-5 text-center shadow-sm">
      <p className="text-sm font-bold text-slate-950">{t("home.homepageLoadError")}</p>
      <Button className="mt-3 rounded-full" variant="outline" onClick={onRetry}>{t("state.retry")}</Button>
    </div>
  );
}

function SectionEmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
      <p className="text-sm font-bold text-slate-950">{title}</p>
      <p className="mt-1 text-xs text-slate-900">{description}</p>
    </div>
  );
}

function normalizeHomepageHref(href: string | null | undefined, fallback: string): string {
  if (!href) return fallback;
  if (href.startsWith("http://") || href.startsWith("https://") || href.startsWith("/")) return href;
  return fallback;
}

function hashString(value: string): number {
  return [...value].reduce((hash, char) => hash + char.charCodeAt(0), 0);
}

