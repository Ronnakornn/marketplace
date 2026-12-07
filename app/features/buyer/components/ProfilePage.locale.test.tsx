/** @vitest-environment node */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n/client";
import { getClientMessages } from "#/i18n/server";
import en from "../../../../messages/en.json";
import th from "../../../../messages/th.json";
import { ProfilePage } from "./ProfilePage";
import { fetchProfile, fetchSellerApplicationSummary } from "#/features/buyer/api";

const state = vi.hoisted(() => ({ role: "USER", applicationStatus: "", activeShop: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("#/i18n/navigation", () => ({ useLocalePath: () => (path: string) => path }));
vi.mock("#/components/BuyerShell", () => ({ BuyerTopBar: () => null }));
vi.mock("#/lib/auth-client", () => ({ signOut: vi.fn() }));
vi.mock("#/lib/eden", () => ({
  api: { api: { seller: { staff: { invitations: { get: async () => ({ data: [], error: null }) } } } } },
}));
vi.mock("#/features/affiliate/api", () => ({
  fetchAffiliateStats: async () => ({ clicks: 0, conversions: 0, commissionCents: "0" }),
}));
vi.mock("#/features/buyer/api", () => ({
  fetchAddresses: async () => [],
  fetchProfile: async () => ({
    id: "user-1", name: "Profile User", email: "buyer@example.test", role: state.role,
    status: "ACTIVE", emailVerified: false, phone: null, phoneVerified: false, image: null,
  }),
  fetchSellerApplicationSummary: async () => ({
    application: state.applicationStatus ? { id: "application-1", status: state.applicationStatus } : null,
    shop: state.activeShop ? { id: "shop-1", name: "Test shop", slug: "test-shop", status: "ACTIVE" } : null,
  }),
  requestProfilePhoneOtp: vi.fn(), updateProfile: vi.fn(), verifyProfilePhoneOtp: vi.fn(),
}));

async function openProfile(locale: "en" | "th") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const publicMessages = await getClientMessages(locale);
  client.setQueryData(["buyer-profile"], await fetchProfile());
  client.setQueryData(["seller", "application"], await fetchSellerApplicationSummary());
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <I18nProvider locale={locale} messages={publicMessages}>
        <ProfilePage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  client.clear();
  return { html, messages: locale === "th" ? th : en };
}

it.each(["en", "th"] as const)("localizes profile roles and active shop badges with public %s messages", async (locale) => {
  state.role = "ADMIN";
  state.applicationStatus = "APPROVED";
  state.activeShop = true;
  const { html, messages } = await openProfile(locale);
  expect(html).toContain(`>${messages.buyer.profileRoles.ADMIN}</span>`);
  expect(html).toContain(messages.buyer.sellerAccountActive);
  expect(html.split(`>${messages.admin.statuses.ACTIVE}</span>`)).toHaveLength(3);
  expect(html).not.toMatch(/admin\.directory|seller\.onboarding/);
});

it.each(["en", "th"] as const)("localizes the unregistered buyer with public %s messages", async (locale) => {
  state.role = "USER";
  state.applicationStatus = "";
  state.activeShop = false;
  const { html, messages } = await openProfile(locale);
  expect(html).toContain(`>${messages.buyer.profileRoles.USER}</span>`);
  expect(html).toContain(`>${messages.buyer.sellerNotStarted}</span>`);
});

const applicationCases = (["en", "th"] as const).flatMap((locale) =>
  (["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "CANCELLED"] as const).map((status) => ({ locale, status })),
);
it.each(applicationCases)("localizes $status applications with public $locale messages", async ({ locale, status }) => {
  state.role = "USER";
  state.applicationStatus = status;
  state.activeShop = false;
  const { html, messages } = await openProfile(locale);
  expect(html).toContain(`>${messages.buyer.sellerApplicationStatuses[status]}</span>`);
  expect(html).not.toMatch(/buyer\.sellerApplicationStatuses|seller\.onboarding/);
});
