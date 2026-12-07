"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon, HeartIcon, LinkIcon, LogOutIcon, MailIcon, MapPinIcon, MessageCircleIcon, PackageIcon, PhoneIcon, StoreIcon, TicketIcon, UserCircleIcon } from "lucide-react";
import { BuyerErrorState, BuyerLoadingList } from "#/components/BuyerState";
import { BuyerTopBar } from "#/components/BuyerShell";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { fetchAddresses, fetchProfile, fetchSellerApplicationSummary, requestProfilePhoneOtp, updateProfile, verifyProfilePhoneOtp } from "#/features/buyer/api";
import { fetchAffiliateStats } from "#/features/affiliate/api";
import { useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";
import { signOut } from "#/lib/auth-client";
import { api } from "#/lib/eden";

export function ProfilePage() {
  const localePath = useLocalePath();
  const t = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const signOutMutation = useMutation({
    mutationFn: async () => {
      const result = await signOut();
      if (result.error) throw new Error(result.error.message ?? t("auth.unexpectedError"));
    },
    onSuccess: () => {
      queryClient.clear();
      router.replace(localePath("/"));
      router.refresh();
    },
  });
  const profileQuery = useQuery({ queryKey: ["buyer-profile"], queryFn: fetchProfile });
  const addressesQuery = useQuery({ queryKey: ["buyer-addresses"], queryFn: fetchAddresses });
  const affiliateQuery = useQuery({ queryKey: ["affiliate", "stats"], queryFn: fetchAffiliateStats });
  const sellerApplicationQuery = useQuery({ queryKey: ["seller", "application"], queryFn: fetchSellerApplicationSummary });
  const staffInvitationsQuery = useQuery({ queryKey: ["shop-staff-invitations"], queryFn: async () => { const { data, error } = await api.api.seller.staff.invitations.get(); if (error) throw error; return data; } });
  const defaultAddress = addressesQuery.data?.find((address) => address.isDefault) ?? addressesQuery.data?.[0];

  return (
    <>
      <BuyerTopBar title={t("buyer.profile")} />
      <div className="mx-auto max-w-3xl space-y-5 px-3 py-6 sm:px-5">
        {profileQuery.isLoading ? <BuyerLoadingList /> : null}
        {profileQuery.isError ? <BuyerErrorState message={profileQuery.error.message} onRetry={() => void profileQuery.refetch()} /> : null}
        {profileQuery.data ? (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-4">
                <Avatar className="size-16 shrink-0">
                  <AvatarImage src={profileQuery.data.image ?? undefined} alt={profileQuery.data.name} />
                  <AvatarFallback><UserCircleIcon className="size-8" /></AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <h1 className="break-words text-xl font-bold text-slate-950">{profileQuery.data.name}</h1>
                  <p className="mt-1 flex items-center gap-1 text-sm font-medium text-slate-700"><MailIcon aria-hidden="true" className="size-4 shrink-0 text-slate-500" /><span className="min-w-0 break-all">{profileQuery.data.email}</span></p>
                  <p className="mt-1 flex items-center gap-1 text-sm font-medium text-slate-700"><PhoneIcon className="size-4 text-slate-500" />{profileQuery.data.phone ?? t("buyer.noPhoneAdded")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge className="rounded-md bg-orange-600">{t(`buyer.profileRoles.${profileQuery.data.role}`)}</Badge>
                    <Badge variant="outline" className="rounded-md border-slate-300 text-slate-800">{t(`admin.statuses.${profileQuery.data.status}`)}</Badge>
                    <Badge variant="outline" className="rounded-md border-slate-300 text-slate-800">{profileQuery.data.emailVerified ? t("buyer.emailVerified") : t("buyer.emailUnverified")}</Badge>
                  </div>
                </div>
              </div>
            </section>


            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="font-bold text-slate-950">{t("buyer.buyerShortcuts")}</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/support")}><MessageCircleIcon className="size-4 text-orange-600" />{t("support.title")}</Link></Button>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/orders")}><PackageIcon className="size-4 text-orange-600" />{t("buyer.myOrders")}</Link></Button>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/chat")}><MessageCircleIcon className="size-4 text-orange-600" />{t("buyer.buyerChat")}</Link></Button>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/account/addresses")}><MapPinIcon className="size-4 text-orange-600" />{t("buyer.addresses")}</Link></Button>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/wishlist")}><HeartIcon className="size-4 text-orange-600" />{t("buyer.wishlist")}</Link></Button>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/vouchers")}><TicketIcon className="size-4 text-orange-600" />{t("buyer.vouchers")}</Link></Button>
                {affiliateQuery.isSuccess ? <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/affiliates")}><LinkIcon className="size-4 text-orange-600" />{t("buyer.affiliates")}</Link></Button> : null}
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/followed-shops")}><StoreIcon className="size-4 text-orange-600" />{t("buyer.followedShops")}</Link></Button>
                <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal rounded-xl border-slate-200 px-4 py-3 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"><Link href={localePath("/notifications")}><BellIcon className="size-4 text-orange-600" />{t("buyer.notifications")}</Link></Button>
              </div>
            </section>

            <SellerAccountStatusCard
              isLoading={sellerApplicationQuery.isLoading}
              error={sellerApplicationQuery.error}
              onRetry={() => void sellerApplicationQuery.refetch()}
              application={sellerApplicationQuery.data?.application ?? null}
              shop={sellerApplicationQuery.data?.shop ?? null}
            />
            <ShopStaffInvitations invitations={staffInvitationsQuery.data ?? []} />

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold">{t("buyer.shippingAddress")}</h2>
                  {addressesQuery.isLoading ? <p className="mt-1 text-sm text-slate-700">{t("buyer.loadingSavedAddresses")}</p> : null}
                  {defaultAddress ? (
                    <>
                      <p className="mt-2 font-semibold text-slate-950">{defaultAddress.recipientName}</p>
                      <p className="mt-1 text-sm text-slate-700">
                        {[defaultAddress.line1, defaultAddress.line2, defaultAddress.city, defaultAddress.region, defaultAddress.postalCode, defaultAddress.country].filter(Boolean).join(", ")}
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-600">{t("buyer.savedAddressCount").replace("{count}", String(addressesQuery.data?.length ?? 0))}</p>
                    </>
                  ) : !addressesQuery.isLoading ? (
                    <p className="mt-1 text-sm text-slate-700">{t("buyer.noSavedAddress")}</p>
                  ) : null}
                </div>
                <Button asChild className="shrink-0 rounded-full bg-orange-600 hover:bg-orange-700">
                  <Link href={localePath("/account/addresses")}>{defaultAddress ? t("buyer.manage") : t("common.add")}</Link>
                </Button>
              </div>
              {addressesQuery.isError ? <p className="mt-3 text-sm text-red-600">{addressesQuery.error.message}</p> : null}
            </section>
            <ProfileIdentityForm profile={profileQuery.data} />

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <Button type="button" variant="outline" disabled={signOutMutation.isPending} onClick={() => signOutMutation.mutate()} className="w-full justify-start border-slate-300 text-slate-900 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700">
                <LogOutIcon className="size-4 text-orange-600" />{t("common.logout")}
              </Button>
              {signOutMutation.error ? <p role="alert" className="mt-3 text-sm text-red-700">{signOutMutation.error.message}</p> : null}
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}

function ShopStaffInvitations({ invitations }: { invitations: Array<{ id: string; role: string; permissions: string[]; user: { name: string } }> }) {
  const t = useTranslations(); const queryClient = useQueryClient();
  const accept = useMutation({ mutationFn: async (staffId: string) => { const { data, error } = await api.api.seller.staff.invitations({ staffId }).accept.post(); if (error) throw error; return data; }, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shop-staff-invitations'] }) });
  if (!invitations.length) return null;
  return <section className="rounded-2xl border border-orange-200 bg-orange-50 p-4 shadow-sm"><h2 className="font-bold text-slate-950">{t('buyer.shopStaffInvitations')}</h2>{invitations.map((invitation) => <div key={invitation.id} className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-700">{t('buyer.shopStaffInvitationDescription').replace('{role}', invitation.role).replace('{permissions}', invitation.permissions.join(', '))}</p><Button type="button" disabled={accept.isPending} onClick={() => accept.mutate(invitation.id)} className="rounded-full bg-orange-600 hover:bg-orange-700">{t('buyer.acceptShopStaffInvitation')}</Button></div>)}</section>
}

function ProfileIdentityForm({
  profile,
}: {
  profile: {
    name: string;
    phone: string | null;
    phoneVerified: boolean;
  };
}) {
  const queryClient = useQueryClient();
  const t = useTranslations();
  const localePath = useLocalePath();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [otp, setOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: async () => {
      setMessage(t("buyer.profileUpdated"));
      await queryClient.invalidateQueries({ queryKey: ["buyer-profile"] });
    },
  });
  const requestPhoneMutation = useMutation({
    mutationFn: requestProfilePhoneOtp,
    onSuccess: () => {
      setOtpRequested(true);
      setOtp("");
      setMessage(t("buyer.phoneCodeSent"));
    },
  });
  const verifyPhoneMutation = useMutation({
    mutationFn: verifyProfilePhoneOtp,
    onSuccess: async () => {
      setMessage(t("buyer.phoneLinkedVerified"));
      setOtpRequested(false);
      setOtp("");
      await queryClient.invalidateQueries({ queryKey: ["buyer-profile"] });
    },
  });

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone ?? "");
  }, [profile.name, profile.phone]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    mutation.mutate({
      name,
    });
  }

  function handleRequestPhoneOtp(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    requestPhoneMutation.mutate(phone);
  }

  function handleVerifyPhoneOtp(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    verifyPhoneMutation.mutate({ phone, otp });
  }

  const phoneMutationError = requestPhoneMutation.error ?? verifyPhoneMutation.error;
  const phoneChanged = phone.trim() !== (profile.phone ?? "");

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-col gap-1">
        <h2 className="font-bold text-slate-950">{t("buyer.profileDetails")}</h2>
        <p className="text-sm text-slate-700">{t("buyer.phoneVerificationHelp")}</p>
      </div>
      {message ? <p role="status" className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p> : null}
      {mutation.error ? <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{mutation.error.message}</p> : null}
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label htmlFor="profile-name" className="mb-1.5 block text-sm font-medium text-slate-700">{t("buyer.name")}</label>
          <input
            id="profile-name"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            required
          />
        </div>
        <Button type="submit" disabled={mutation.isPending} className="rounded-full bg-orange-600 hover:bg-orange-700">
          {mutation.isPending ? t("common.saving") : t("common.save")}
        </Button>
      </form>
      <form onSubmit={handleRequestPhoneOtp} className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label htmlFor="profile-phone" className="mb-1.5 block text-sm font-medium text-slate-700">{t("checkout.phone")}</label>
          <input
            id="profile-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              setOtpRequested(false);
              setOtp("");
            }}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            placeholder="+66812345678"
            inputMode="tel"
          />
          <p className="mt-1 text-xs font-medium text-slate-600">{profile.phoneVerified ? t("buyer.phoneVerified") : t("buyer.phoneNotVerified")}</p>
        </div>
        <Button type="submit" disabled={requestPhoneMutation.isPending || !phone.trim() || (!phoneChanged && profile.phoneVerified)} variant="outline" className="rounded-full">
          {requestPhoneMutation.isPending ? t("buyer.sendingPhoneCode") : t("buyer.sendPhoneCode")}
        </Button>
      </form>
      {phoneMutationError ? <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{phoneMutationError.message}</p> : null}
      {otpRequested ? (
        <form onSubmit={handleVerifyPhoneOtp} className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label htmlFor="profile-phone-code" className="mb-1.5 block text-sm font-medium text-slate-700">{t("buyer.phoneCode")}</label>
            <input
              id="profile-phone-code"
              autoComplete="one-time-code"
              value={otp}
              onChange={(event) => setOtp(event.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              placeholder="123456"
              inputMode="numeric"
              required
            />
          </div>
          <Button type="submit" disabled={verifyPhoneMutation.isPending || !otp.trim()} className="rounded-full bg-orange-600 hover:bg-orange-700">
            {verifyPhoneMutation.isPending ? t("buyer.verifying") : t("buyer.verifyAndLink")}
          </Button>
        </form>
      ) : null}
      <div className="mt-3">
        <Button asChild variant="outline" className="rounded-full">
          <Link href={localePath("/change-password")}>{t("buyer.changePassword")}</Link>
        </Button>
      </div>
    </section>
  );
}

function SellerAccountStatusCard({
  application,
  error,
  isLoading,
  onRetry,
  shop,
}: {
  application: {
    id: string;
    status: string;
    rejectionReason?: string | null;
    shopName?: string | null;
    shopSlug?: string | null;
  } | null;
  error: Error | null;
  isLoading: boolean;
  onRetry: () => void;
  shop: { id: string; name: string; slug: string; status: string } | null;
}) {
  const localePath = useLocalePath();
  const t = useTranslations();
  const statusLabel = shop?.status === "ACTIVE"
    ? t("admin.statuses.ACTIVE")
    : application
      ? t(`buyer.sellerApplicationStatuses.${application.status}`)
      : t("buyer.sellerNotStarted");
  const title = shop?.status === "ACTIVE"
    ? t("buyer.sellerAccountActive")
    : application
      ? t("buyer.sellerApplicationStatus")
      : t("buyer.startSelling");
  const description = shop?.status === "ACTIVE"
    ? t("buyer.sellerActiveDescription").replace("{name}", shop.name)
    : application?.status === "SUBMITTED"
      ? t("buyer.sellerSubmittedDescription")
      : application?.status === "REJECTED"
        ? application.rejectionReason ?? t("buyer.sellerRejectedDescription")
        : t("buyer.startSellingDescription");
  const primaryHref = shop?.status === "ACTIVE"
    ? "/seller"
    : application
      ? "/seller/status"
      : "/seller/register";
  const primaryLabel = shop?.status === "ACTIVE"
    ? t("seller.dashboard")
    : application
      ? t("buyer.viewSellerStatus")
      : t("buyer.startSelling");

  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold text-slate-950">{title}</h2>
            <Badge className="rounded-md bg-emerald-700">{statusLabel}</Badge>
          </div>
          {isLoading ? <p className="mt-2 text-sm text-slate-700">{t("buyer.loadingSellerStatus")}</p> : null}
          {error ? (
            <div className="mt-2 space-y-2">
              <p className="text-sm text-red-700">{error.message}</p>
              <Button type="button" size="sm" variant="outline" onClick={onRetry}>{t("state.retry")}</Button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-700">{description}</p>
          )}
          {application?.shopName ? <p className="mt-2 text-xs font-semibold text-slate-700">{application.shopName} / {application.shopSlug}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild className="rounded-full bg-emerald-700 hover:bg-emerald-800">
            <Link href={localePath(primaryHref)}><StoreIcon className="size-4" />{primaryLabel}</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full border-emerald-300 bg-white text-slate-900 hover:bg-emerald-50">
            <Link href={localePath("/seller/chat")}><MessageCircleIcon className="size-4" />{t("buyer.sellerChat")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
