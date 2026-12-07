import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { encryptKycValue } from "#server/lib/kyc-encryption.ts";
import type { Prisma } from "#generated/client/client.ts";

export function assertUxFixtureDatabase(env: Record<string, string | undefined>) {
  if (env.NODE_ENV === "production") throw new Error("UX fixtures are forbidden in production");
  const url = new URL(env.DATABASE_URL ?? "");
  if (!["postgres:", "postgresql:"].includes(url.protocol)
    || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("UX fixtures require a local PostgreSQL database");
  }
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!database || !env.UX_FIXTURE_DATABASE || database !== env.UX_FIXTURE_DATABASE) {
    throw new Error("UX_FIXTURE_DATABASE must explicitly match the local database name");
  }
  return database;
}

export function uxFixtureId(name: string) {
  const hex = createHash("sha256").update(`marketplace-ux-browser-v1:${name}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const onboardingEmail = "ux.browser.onboarding@example.test";
const onboardingUserId = uxFixtureId("onboarding-user");
const applicationId = uxFixtureId("onboarding-application");
const pendingEmail = "ux.browser.pending@example.test";
const pendingUserId = uxFixtureId("pending-onboarding-user");
const pendingApplicationId = uxFixtureId("pending-onboarding-application");
const ticketId = uxFixtureId("support-ticket");
const contentSlug = "ux-browser-test-guide";

function loadLocalEnvironment() {
  const path = resolve(".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)\s*$/);
    if (!match || process.env[match[1]!] !== undefined) continue;
    process.env[match[1]!] = match[2]!.trim().replace(/^(['"])(.*)\1$/, "$2");
  }
}

async function createOrderFixture(tx: Prisma.TransactionClient, buyerId: string, shopId: string, delivered: boolean, now: Date) {
  const name = delivered ? "delivered" : "pending";
  const orderId = uxFixtureId(`${name}-order`);
  const orderNumber = `UX-BROWSER-${name.toUpperCase()}-V1`;
  const existing = await tx.order.findUnique({ where: { orderNumber } });
  if (existing) {
    if (existing.id !== orderId || existing.userId !== buyerId) throw new Error(`Fixture order collision: ${orderNumber}`);
    return false;
  }
  const variant = await tx.productVariant.findFirstOrThrow({
    where: { product: { shopId, status: "ACTIVE", deletedAt: null }, status: "ACTIVE" },
    include: { product: { include: { shop: true } } }, orderBy: { id: "asc" },
  });
  const cartId = uxFixtureId(`${name}-cart`);
  const checkoutId = uxFixtureId(`${name}-checkout`);
  const itemId = uxFixtureId(`${name}-item`);
  const shopOrderId = uxFixtureId(`${name}-shop-order`);
  const paymentId = uxFixtureId(`${name}-payment`);
  const createdAt = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const totals = { subtotal: variant.price, grandTotal: variant.price, currency: "THB" };
  const status = delivered ? "DELIVERED" : "PENDING_PAYMENT";
  const paymentStatus = delivered ? "SUCCEEDED" : "PENDING";
  await tx.cart.create({ data: { id: cartId, userId: buyerId, status: "CHECKED_OUT", createdAt } });
  await tx.checkout.create({ data: { id: checkoutId, cartId, userId: buyerId, ...totals, status: delivered ? "COMPLETED" : "OPEN", expiresAt, createdAt } });
  await tx.order.create({ data: {
    id: orderId, checkoutId, userId: buyerId, orderNumber, status, paymentStatus, ...totals, createdAt,
    shippingName: "UX Browser Test Buyer", shippingLine1: "TEST DATA ONLY - browser fixture address",
    shippingCity: "Bangkok", shippingRegion: "Bangkok", shippingPostalCode: "10110", shippingCountry: "TH",
  } });
  await tx.payment.create({ data: {
    id: paymentId, orderId, provider: "mock", providerIntentId: `ux-browser-fixture:${name}:v1`,
    status: paymentStatus, amount: variant.price, currency: "THB", createdAt,
    paidAt: delivered ? new Date(now.getTime() - 90 * 60 * 1000) : null,
  } });
  if (delivered) await tx.paymentEvent.create({ data: {
    id: uxFixtureId("delivered-payment-event"), paymentId, providerEventId: "ux-browser-fixture:historical-paid:v1",
    eventType: "payment.paid", payload: { fixture: true, evidence: "Synthetic local UI fixture, no provider transaction", amount: variant.price.toString() },
  } });
  await tx.shopOrder.create({ data: {
    id: shopOrderId, orderId, shopId, status, fulfillmentStatus: delivered ? "DELIVERED" : "PENDING", ...totals, createdAt,
  } });
  await tx.orderItem.create({ data: {
    id: itemId, orderId, shopId, variantId: variant.id, productTitle: `[UX TEST] ${variant.product.title}`,
    productSlug: variant.product.slug, variantTitle: variant.title, variantSku: variant.sku,
    shopName: variant.product.shop.name, shopSlug: variant.product.shop.slug,
    quantity: 1, unitPrice: variant.price, lineTotal: variant.price, currency: "THB", fulfillmentStatus: delivered ? "DELIVERED" : "PENDING",
  } });
  await tx.shopSaleSnapshot.create({ data: {
    shopOrderId, policyVersion: 1, currency: "THB", commissionBase: variant.price, commissionBps: 0, originalCommission: 0n,
    originalShipping: 0n, buyerShipping: 0n, sellerShippingWaiver: 0n, platformShippingSubsidy: 0n,
    taxRatePpm: 0, taxMode: "EXCLUSIVE", taxFundingBasis: "BUYER_AFTER_ALL_DISCOUNTS", taxableShipping: false,
    taxShippingBasis: "SELLER_SHIPPING_AFTER_WAIVER", taxRounding: "LINE_HALF_UP", taxCustodian: "SELLER", taxExclusiveFunding: "BUYER",
    taxPolicyRevision: "ux-browser-fixture-zero-tax", sellerGrossMerchandise: variant.price, sellerGrossShipping: 0n,
    buyerShippingNet: 0n, buyerShippingTax: 0n, platformShippingNet: 0n, platformShippingTax: 0n,
    includedTaxTotal: 0n, addedTaxTotal: 0n, reportedTaxTotal: 0n,
  } });
  await tx.itemSaleSnapshot.create({ data: {
    orderItemId: itemId, shopOrderId, originalQuantity: 1, grossMerchandise: variant.price,
    sellerCouponDiscount: 0n, platformCouponDiscount: 0n, coinDiscount: 0n, buyerMerchandise: variant.price,
    buyerMerchandiseNet: variant.price, buyerMerchandiseTax: 0n, platformCouponNet: 0n, platformCouponTax: 0n,
    coinFundingNet: 0n, coinFundingTax: 0n, originalCashbackEligibleNet: variant.price, originalAffiliateEligibleNet: variant.price,
  } });
  if (delivered) {
    const shipmentId = uxFixtureId("delivered-shipment");
    await tx.shipment.create({ data: {
      id: shipmentId, orderId, shopId, status: "DELIVERED", carrier: "UX TEST carrier", trackingNumber: "UX-TEST-DELIVERED-V1",
      shippedAt: new Date(now.getTime() - 60 * 60 * 1000), deliveredAt: new Date(now.getTime() - 30 * 60 * 1000), createdAt,
    } });
    await tx.shipmentItem.create({ data: { id: uxFixtureId("delivered-shipment-item"), shipmentId, orderItemId: itemId, quantity: 1 } });
  }
  return true;
}

async function main() {
  loadLocalEnvironment();
  const database = assertUxFixtureDatabase(process.env);
  const { prisma } = await import("#server/lib/prisma.ts");
  try {
    const [buyer, seller, admin] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { email: "buyer.demo@example.com" } }),
      prisma.user.findUniqueOrThrow({ where: { email: "seller-fashion@example.com" } }),
      prisma.user.findUniqueOrThrow({ where: { email: "admin@example.com" } }),
    ]);
    const shop = await prisma.shop.findFirstOrThrow({ where: { ownerId: seller.id, status: "ACTIVE" }, orderBy: { id: "asc" } });
    const password = await hashPassword("DemoPass123!");
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const created: string[] = [];
      const existingUser = await tx.user.findUnique({ where: { email: onboardingEmail } });
      if (existingUser && existingUser.id !== onboardingUserId) throw new Error("Onboarding fixture email collision");
      if (!existingUser) {
        await tx.user.create({ data: { id: onboardingUserId, name: "UX Test Onboarding", email: onboardingEmail, role: "USER", status: "ACTIVE", emailVerified: true } });
        await tx.account.create({ data: { id: uxFixtureId("onboarding-credential"), userId: onboardingUserId, providerId: "credential", issuer: "local:credential", accountId: onboardingUserId, password } });
        created.push("onboarding-user");
      }
      if (!await tx.sellerApplication.findUnique({ where: { id: applicationId } })) {
        await tx.sellerApplication.create({ data: {
          id: applicationId, userId: onboardingUserId, status: "DRAFT", businessType: "INDIVIDUAL",
          shopName: "UX Test Shop - ไม่ใช่ร้านค้าจริง", shopSlug: "ux-browser-onboarding-test", shopContactEmail: onboardingEmail, shopContactPhone: "0000000000",
          legalName: "TEST ONLY - Synthetic Applicant", contactEmail: onboardingEmail, contactPhone: "0000000000",
          nationalIdEncrypted: encryptKycValue("TEST-NOT-A-REAL-ID"), nationalIdLast4: "TEST",
          bankName: "TEST ONLY - No bank", bankAccountName: "Synthetic UX Fixture", bankAccountNumberEncrypted: encryptKycValue("TEST-NOT-A-BANK-ACCOUNT")!, bankAccountNumberLast4: "TEST",
          pickupName: "TEST ONLY", pickupPhone: "0000000000", pickupLine1: "TEST DATA ONLY - no real pickup", pickupCity: "กรุงเทพมหานคร", pickupRegion: "กรุงเทพมหานคร", pickupPostalCode: "10110", pickupCountry: "TH",
        } });
        created.push("onboarding-application");
      }
      const existingPendingUser = await tx.user.findUnique({ where: { email: pendingEmail } });
      if (existingPendingUser && existingPendingUser.id !== pendingUserId) throw new Error("Pending onboarding fixture email collision");
      if (!existingPendingUser) {
        await tx.user.create({ data: { id: pendingUserId, name: "UX Test Pending Applicant", email: pendingEmail, role: "USER", status: "ACTIVE", emailVerified: true } });
        await tx.account.create({ data: { id: uxFixtureId("pending-onboarding-credential"), userId: pendingUserId, providerId: "credential", issuer: "local:credential", accountId: pendingUserId, password } });
        created.push("pending-onboarding-user");
      }
      if (!await tx.sellerApplication.findUnique({ where: { id: pendingApplicationId } })) {
        await tx.sellerApplication.create({ data: {
          id: pendingApplicationId, userId: pendingUserId, status: "SUBMITTED", submittedAt: now, businessType: "INDIVIDUAL",
          shopName: "UX Test Pending Shop - ไม่ใช่ร้านค้าจริง", shopSlug: "ux-browser-pending-test", shopContactEmail: pendingEmail, shopContactPhone: "0000000000",
          legalName: "TEST ONLY - Synthetic Pending Applicant", contactEmail: pendingEmail, contactPhone: "0000000000",
          nationalIdEncrypted: encryptKycValue("TEST-NOT-A-REAL-PENDING-ID"), nationalIdLast4: "TEST",
          bankName: "TEST ONLY - No bank", bankAccountName: "Synthetic Pending UX Fixture", bankAccountNumberEncrypted: encryptKycValue("TEST-NOT-A-PENDING-BANK-ACCOUNT")!, bankAccountNumberLast4: "TEST",
          pickupName: "TEST ONLY", pickupPhone: "0000000000", pickupLine1: "TEST DATA ONLY - no real pickup", pickupCity: "กรุงเทพมหานคร", pickupRegion: "กรุงเทพมหานคร", pickupPostalCode: "10110", pickupCountry: "TH",
        } });
        created.push("pending-onboarding-application");
      }
      if (!await tx.supportTicket.findUnique({ where: { id: ticketId } })) {
        await tx.supportTicket.create({ data: {
          id: ticketId, userId: buyer.id, shopId: shop.id, subject: "[UX TEST] ตรวจสอบการจัดส่งและรายละเอียดคำสั่งซื้อ / Delivery support preview",
          status: "PENDING_ADMIN", priority: "NORMAL", category: "delivery",
          messages: { create: [
            { id: uxFixtureId("support-buyer-message"), senderId: buyer.id, senderType: "BUYER", body: "ข้อมูลทดสอบ UX เท่านั้น กรุณาตรวจสอบรายละเอียดการจัดส่งและการตัดบรรทัดข้อความยาวบนหน้าจอมือถือ\n\nReference: UX-BROWSER-" + "LONGREFERENCE".repeat(12), createdAt: new Date(now.getTime() - 3 * 60 * 1000) },
            { id: uxFixtureId("support-seller-message"), senderId: seller.id, senderType: "SELLER", body: "ข้อมูลตัวอย่างจากร้านค้า / This is a local test reply. No real shipment or customer request is involved.", createdAt: new Date(now.getTime() - 2 * 60 * 1000) },
            { id: uxFixtureId("support-admin-message"), senderId: admin.id, senderType: "ADMIN", body: "ทีมช่วยเหลือกำลังตรวจสอบข้อมูลตัวอย่าง สามารถอ่านข้อความย้อนหลังและรายละเอียดร้านค้าได้จากหน้านี้", createdAt: new Date(now.getTime() - 60 * 1000) },
            { id: uxFixtureId("support-internal-message"), senderId: admin.id, senderType: "ADMIN", body: "UX_INTERNAL_ADMIN_ONLY_V1 - synthetic internal note; buyer and seller must not see this marker.", isInternal: true, createdAt: now },
          ] },
        } });
        created.push("support-ticket");
      }
      for (const locale of ["th", "en"]) {
        const existingContent = await tx.contentPage.findUnique({ where: { slug_locale: { slug: contentSlug, locale } } });
        if (existingContent) {
          if (existingContent.id !== uxFixtureId(`content-${locale}`)) throw new Error("Content fixture slug collision");
          continue;
        }
        const title = locale === "th" ? "คู่มือทดสอบประสบการณ์ใช้งาน" : "UX browser test guide";
        const body = locale === "th"
          ? "# คู่มือทดสอบ UX\n\nหน้านี้เป็นข้อมูลตัวอย่างสำหรับตรวจหน้าจอเท่านั้น ไม่ใช่นโยบายร้านค้าจริง\n\n## ขั้นตอนที่อ่านง่าย\n\n1. ตรวจข้อมูลคำสั่งซื้อ\n2. ติดต่อร้านค้าเมื่อมีข้อสงสัย\n3. ติดตามคำตอบในหน้าช่วยเหลือ\n\n**ข้อความสำคัญ** ควรอ่านง่ายทั้งบนมือถือและเดสก์ท็อป\n\n[กลับไปเลือกสินค้า](/th/search)\n\nรหัสอ้างอิง: " + "UXCONTENTLONGREFERENCE".repeat(10)
          : "# UX test guide\n\nSynthetic content for browser verification only. This is not a real shop policy.\n\n## Clear steps\n\n1. Review your order\n2. Contact the shop\n3. Follow the support reply\n\n**Important information** should remain readable on mobile and desktop.\n\n[Browse products](/en/search)\n\nReference: " + "UXCONTENTLONGREFERENCE".repeat(10);
        await tx.contentPage.create({ data: { id: uxFixtureId(`content-${locale}`), slug: contentSlug, locale, title, publishedTitle: title, draftBody: body, publishedBody: body, publishedAt: now, updatedById: admin.id } });
        created.push(`content-${locale}`);
      }
      if (await createOrderFixture(tx, buyer.id, shop.id, false, now)) created.push("pending-order");
      if (await createOrderFixture(tx, buyer.id, shop.id, true, now)) created.push("delivered-order");
      return created;
    }, { timeout: 30000 });
    const manifest = {
      fixtureVersion: 1, database, created: result,
      support: { ticketId, buyerEmail: buyer.email, sellerEmail: seller.email, shopId: shop.id, internalMarker: "UX_INTERNAL_ADMIN_ONLY_V1" },
      content: { slug: contentSlug, locales: ["th", "en"] },
      onboarding: { email: onboardingEmail, userId: onboardingUserId, applicationId, status: "DRAFT", synthetic: true, documents: [] },
      pendingOnboarding: { email: pendingEmail, userId: pendingUserId, applicationId: pendingApplicationId, status: "SUBMITTED", synthetic: true, documents: [], note: "Direct local display fixture only; no real identity review, legal agreement or application submission was performed." },
      payment: { id: uxFixtureId("pending-payment"), orderId: uxFixtureId("pending-order"), buyerEmail: buyer.email, provider: "mock", readOnlyPreview: true },
      returnOrder: { id: uxFixtureId("delivered-order"), itemId: uxFixtureId("delivered-item"), buyerEmail: buyer.email, readOnlyPreview: true },
      note: "Additive local UI fixtures. No inventory, wallet, provider transaction or existing business record was modified. Do not execute financial transitions on these visual fixtures.",
    };
    mkdirSync(resolve(".audit/remaining-eleven"), { recursive: true });
    writeFileSync(resolve(".audit/remaining-eleven/fixtures.json"), JSON.stringify(manifest, null, 2));
    process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
  } finally { await prisma.$disconnect(); }
}

if (import.meta.main) await main();
