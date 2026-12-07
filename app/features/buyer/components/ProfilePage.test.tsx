/**
 * @vitest-environment jsdom
 */
import { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfilePage } from "./ProfilePage";
import { requestProfilePhoneOtp, updateProfile, verifyProfilePhoneOtp } from "#/features/buyer/api";
import { fetchAffiliateStats } from "#/features/affiliate/api";
import { signOut } from "#/lib/auth-client";
import { ApiClientError } from "#/lib/api-client";

let localePrefix = "";
const { replace, refresh } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("#/lib/auth-client", () => ({ signOut: vi.fn() }));

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) => <a href={href} {...props}>{children}</a>,
}));

vi.mock("#/components/BuyerShell", () => ({
  BuyerTopBar: ({ title }: { title: string }) => <header>{title}</header>,
}));

vi.mock("#/components/BuyerState", () => ({
  BuyerErrorState: ({ message }: { message: string }) => <div>{message}</div>,
  BuyerLoadingList: () => <div>Loading</div>,
}));

vi.mock("#/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AvatarFallback: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AvatarImage: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

vi.mock("#/components/ui/badge", () => ({
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

vi.mock("#/components/ui/button", () => ({
  Button: ({ children, asChild, ...props }: { children: ReactNode; asChild?: boolean }) => asChild ? <>{children}</> : <button {...props}>{children}</button>,
}));

vi.mock("#/i18n/client", () => ({
  useTranslations: () => (key: string) => ({
    "buyer.profile": "Profile",
    "buyer.becomeSeller": "Become a seller",
    "buyer.buyerShortcuts": "Buyer shortcuts",
    "buyer.buyerChat": "Buyer chat",
    "buyer.changePassword": "Change password",
    "buyer.emailUnverified": "Email unverified",
    "buyer.emailVerified": "Email verified",
    "buyer.myOrders": "My orders",
    "buyer.name": "Name",
    "buyer.noPhoneAdded": "No phone added",
    "buyer.addresses": "Addresses",
    "buyer.wishlist": "Wishlist",
    "buyer.vouchers": "Vouchers",
    "buyer.affiliates": "Affiliates",
    "buyer.followedShops": "Followed shops",
    "buyer.notifications": "Notifications",
    "buyer.shippingAddress": "Shipping address",
    "buyer.noSavedAddress": "No saved address",
    "buyer.loadingSavedAddresses": "Loading saved addresses",
    "buyer.savedAddressCount": "{count} saved addresses",
    "buyer.manage": "Manage",
    "buyer.phoneCode": "Phone code",
    "buyer.phoneCodeSent": "Phone verification code sent.",
    "buyer.phoneLinkedVerified": "Phone linked and verified.",
    "buyer.phoneNotVerified": "Phone not verified",
    "buyer.phoneVerified": "Phone verified",
    "buyer.phoneVerificationHelp": "Phone changes require verification before linking.",
    "buyer.profileDetails": "Profile details",
    "buyer.profileUpdated": "Profile updated.",
    "buyer.sellerAccountActive": "Seller account active",
    "buyer.sellerActiveDescription": "{name} is active. Seller tools are available while buyer cart, orders, reviews, returns, and chat remain available.",
    "buyer.sellerApplicationStatus": "Seller application status",
    "buyer.sellerNotStarted": "Not registered yet",
    "buyer.profileRoles.USER": "Buyer",
    "admin.statuses.ACTIVE": "Active",
    "buyer.sellerChat": "Seller chat",
    "buyer.sellerRejectedDescription": "Update your seller application and submit again.",
    "buyer.sellerSubmittedDescription": "Your seller application is waiting for admin review. Buyer shopping tools remain available.",
    "buyer.sendPhoneCode": "Send phone code",
    "buyer.sendingPhoneCode": "Sending...",
    "buyer.startSelling": "Start selling",
    "buyer.startSellingDescription": "Open a shop without changing your buyer account.",
    "buyer.verifying": "Verifying...",
    "buyer.verifyAndLink": "Verify and link",
    "buyer.viewSellerStatus": "View seller status",
    "checkout.phone": "Phone",
    "common.logout": "Sign out",
    "common.add": "Add",
    "common.save": "Save",
    "common.saving": "Saving...",
    "seller.dashboard": "Seller dashboard",
    "state.retry": "Retry",
  })[key] ?? key,
}));

vi.mock("#/i18n/navigation", () => ({
  useLocalePath: () => (path: string) => `${localePrefix}${path}`,
}));

vi.mock("#/features/buyer/api", () => ({
  fetchAddresses: vi.fn(async () => []),
  fetchProfile: vi.fn(async () => ({
    id: "user-1",
    name: "Buyer One",
    email: "buyer@example.com",
    role: "USER",
    status: "ACTIVE",
    emailVerified: false,
    phone: "+66810000000",
    phoneVerified: false,
    image: null,
  })),
  fetchSellerApplicationSummary: vi.fn(async () => ({ application: null, shop: null })),
  requestProfilePhoneOtp: vi.fn(),
  updateProfile: vi.fn(),
  verifyProfilePhoneOtp: vi.fn(),
}));

vi.mock("#/features/affiliate/api", () => ({ fetchAffiliateStats: vi.fn() }));

function renderWithClient(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return { ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>), client };
}

afterEach(() => cleanup());

describe("ProfilePage", () => {
  it("offers start selling and seller chat from the profile", async () => {
    renderWithClient(<ProfilePage />);
    expect((await screen.findByRole("link", { name: "Start selling" })).getAttribute("href")).toBe("/seller/register");
    expect(screen.getByRole("link", { name: "Seller chat" }).getAttribute("href")).toBe("/seller/chat");
    expect(screen.getByText("Buyer")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getByText("Not registered yet")).toBeTruthy();
    expect(screen.queryByText("USER")).toBeNull();
    expect(screen.queryByText("NOT STARTED")).toBeNull();
  });

  it("signs out, clears cached account data and returns home", async () => {
    localePrefix = "/th";
    vi.mocked(signOut).mockResolvedValue({ data: { success: true, url: undefined, redirect: undefined }, error: null });
    const { client } = renderWithClient(<ProfilePage />);
    client.setQueryData(["account-private-cache"], { secret: "cached account value" });
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/th/"));
    expect(signOut).toHaveBeenCalledOnce();
    expect(client.getQueryData(["account-private-cache"])).toBeUndefined();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps the account accessible when signing out fails", async () => {
    vi.mocked(signOut).mockResolvedValue({ data: null, error: { message: "Please try again", status: 500, statusText: "Server error" } });
    renderWithClient(<ProfilePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Please try again");
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveProperty("disabled", false);
  });

  it("disables sign out while the request is pending", async () => {
    vi.mocked(signOut).mockImplementation(() => new Promise(() => {}));
    renderWithClient(<ProfilePage />);
    const button = await screen.findByRole("button", { name: "Sign out" });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveProperty("disabled", true));
    expect(replace).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    localePrefix = "";
    vi.mocked(fetchAffiliateStats).mockResolvedValue({ clicks: 0, conversions: 0, commissionCents: "0" });
  });

  it("puts shopping shortcuts before account editing and keeps sign out last", async () => {
    renderWithClient(<ProfilePage />);
    const orders = await screen.findByRole("link", { name: "My orders" });
    const name = screen.getByLabelText("Name");
    const logout = screen.getByRole("button", { name: "Sign out" });
    expect(orders.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.getAttribute("autocomplete")).toBe("name");
    expect(screen.getByLabelText("Phone").getAttribute("autocomplete")).toBe("tel");
  });

  it("hides the Affiliate shortcut when the program is disabled", async () => {
    vi.mocked(fetchAffiliateStats).mockRejectedValue(new ApiClientError("Affiliate feature is disabled", 403, "AFFILIATE_DISABLED"));
    const { client } = renderWithClient(<ProfilePage />);
    await screen.findByText("Buyer One");
    await waitFor(() => expect(client.getQueryState(["affiliate", "stats"])?.status).toBe("error"));
    expect(screen.queryByRole("link", { name: "Affiliates" })).toBeNull();
    expect(screen.queryByText("Affiliate feature is disabled")).toBeNull();
  });

  it("shows the Affiliate shortcut when the server confirms availability", async () => {
    renderWithClient(<ProfilePage />);
    expect((await screen.findByRole("link", { name: "Affiliates" })).getAttribute("href")).toBe("/affiliates");
  });

  it("preserves phone input and shows update errors", async () => {
    vi.mocked(updateProfile).mockRejectedValue(new Error("Phone is already in use"));
    renderWithClient(<ProfilePage />);

    const phoneInput = await screen.findByLabelText("Phone");
    fireEvent.change(phoneInput, { target: { value: "+66812345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Phone is already in use")).toBeTruthy();
    expect(screen.getByLabelText("Phone")).toHaveProperty("value", "+66812345678");
  });

  it("requests and verifies a profile phone link", async () => {
    vi.mocked(requestProfilePhoneOtp).mockResolvedValue();
    vi.mocked(verifyProfilePhoneOtp).mockResolvedValue();
    renderWithClient(<ProfilePage />);

    const phoneInput = await screen.findByLabelText("Phone");
    fireEvent.change(phoneInput, { target: { value: "+66812345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Send phone code" }));

    expect(await screen.findByText("Phone verification code sent.")).toBeTruthy();
    expect(vi.mocked(requestProfilePhoneOtp).mock.calls[0]?.[0]).toBe("+66812345678");

    fireEvent.change(screen.getByLabelText("Phone code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify and link" }));

    expect(await screen.findByText("Phone linked and verified.")).toBeTruthy();
    expect(vi.mocked(verifyProfilePhoneOtp).mock.calls[0]?.[0]).toEqual({ phone: "+66812345678", otp: "123456" });
  });

  it("preserves phone link values when verification fails", async () => {
    vi.mocked(requestProfilePhoneOtp).mockResolvedValue();
    vi.mocked(verifyProfilePhoneOtp).mockRejectedValue(new Error("Invalid or expired phone verification code"));
    renderWithClient(<ProfilePage />);

    fireEvent.change(await screen.findByLabelText("Phone"), { target: { value: "+66812345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Send phone code" }));
    await screen.findByLabelText("Phone code");
    fireEvent.change(screen.getByLabelText("Phone code"), { target: { value: "111111" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify and link" }));

    expect(await screen.findByText("Invalid or expired phone verification code")).toBeTruthy();
    expect(screen.getByLabelText("Phone")).toHaveProperty("value", "+66812345678");
    expect(screen.getByLabelText("Phone code")).toHaveProperty("value", "111111");
  });
});
