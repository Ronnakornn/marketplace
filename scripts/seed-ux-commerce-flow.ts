import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { assertUxFixtureDatabase, uxFixtureId } from "./seed-ux-browser-fixtures";
import { getPaymentProviderConfigFromEnv } from "#server/modules/payment/payment.config";

const id = (name: string) => uxFixtureId(`commerce-flow-v1:${name}`);
const buyerEmail = "ux.commerce.buyer@example.test";
const productSlug = "ux-commerce-flow-test-shirt";
const serialize = (value: unknown) => JSON.stringify(value, (_key, item) => typeof item === "bigint" ? item.toString() : item, 2);

async function main() {
  const database = assertUxFixtureDatabase(process.env);
  const paymentConfig = getPaymentProviderConfigFromEnv();
  if (paymentConfig.provider !== "mock" || !paymentConfig.mockEnabled) throw new Error("Commerce UX fixtures require enabled mock payments");
  const { prisma } = await import("#server/lib/prisma.ts");
  const output = resolve(".audit/commerce-flow");
  mkdirSync(output, { recursive: true });
  try {
    const shop = await prisma.shop.findFirstOrThrow({ where: { slug: "urban-thread-co", status: "ACTIVE", owner: { email: "seller-fashion@example.com" } } });
    const admins = await prisma.user.findMany({ where: { email: { in: ["admin@example.com", "uat-admin@example.test", "uat-finance@example.test"] }, role: "ADMIN", status: "ACTIVE" }, select: { id: true, email: true, role: true } });
    const created: string[] = [];
    if (process.argv.includes("--seed")) {
      const password = await hashPassword("DemoPass123!");
      await prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({ where: { email: buyerEmail } });
        if (existing && existing.id !== id("buyer")) throw new Error("Buyer fixture email collision");
        if (!existing) {
          await tx.user.create({ data: { id: id("buyer"), email: buyerEmail, name: "UX Commerce Test Buyer", role: "USER", status: "ACTIVE", emailVerified: true, accounts: { create: { id: id("account"), providerId: "credential", accountId: id("buyer"), password, issuer: "local:credential" } } } });
          created.push("buyer");
        }
        if (!await tx.address.findUnique({ where: { id: id("address") } })) {
          await tx.address.create({ data: { id: id("address"), userId: id("buyer"), recipientName: "UX TEST ONLY", phone: "0800000000", line1: "TEST ONLY 1 - no real delivery", city: "วัฒนา", region: "กรุงเทพมหานคร", postalCode: "10110", country: "TH", isDefault: true } });
          created.push("address");
        }
        if (!await tx.product.findUnique({ where: { id: id("product") } })) {
          const category = await tx.category.findFirstOrThrow({ where: { slug: "fashion", isActive: true } });
          await tx.product.create({ data: {
            id: id("product"), shopId: shop.id, sellerProfileId: shop.sellerProfileId, categoryId: category.id,
            title: "[UX TEST] เสื้อทดสอบวงจรคำสั่งซื้อ", titleTh: "[UX TEST] เสื้อทดสอบวงจรคำสั่งซื้อ", titleEn: "[UX TEST] Commerce flow shirt", slug: productSlug,
            description: "Synthetic local test product. No real goods or shipment.", status: "ACTIVE",
            images: { create: { id: id("image"), url: "/uat/products/100-2.webp", altText: "Local commerce test sample", isPrimary: true } },
            variants: { create: { id: id("variant"), sku: "UX-COMMERCE-FLOW-V1", title: "ขนาดมาตรฐาน", titleTh: "ขนาดมาตรฐาน", titleEn: "Standard size", price: 10000n, currency: "THB", status: "ACTIVE", inventory: { create: { id: id("inventory"), quantityOnHand: 10, quantityReserved: 0 } } } },
          } });
          created.push("product-with-inventory");
        }
      });
    }
    const manifest = { database, provider: paymentConfig.provider, mockEnabled: paymentConfig.mockEnabled, created, buyer: { id: id("buyer"), email: buyerEmail, addressId: id("address") }, seller: { email: "seller-fashion@example.com", shopId: shop.id }, admins, product: { id: id("product"), slug: productSlug, variantId: id("variant"), unitPrice: "10000", initialStock: 10 }, note: "Only additive prerequisites. Orders, payment, shipping, return and refund must go through normal application flows. No production or real provider money." };
    writeFileSync(resolve(output, "manifest.json"), serialize(manifest));
    const labelIndex = process.argv.indexOf("--snapshot");
    if (labelIndex >= 0) {
      const label = process.argv[labelIndex + 1];
      if (!label || !/^[a-z0-9-]+$/.test(label)) throw new Error("Snapshot label must contain lowercase letters, digits or hyphens");
      const orders = await prisma.order.findMany({ where: { userId: id("buyer") }, orderBy: { createdAt: "asc" }, include: {
        checkout: true, items: { include: { saleSnapshot: true } }, shopOrders: { include: { saleSnapshot: true } },
        inventoryReservations: true, payments: { include: { events: true } }, shipments: { include: { items: true } },
        returnRequests: { include: { items: true } }, refunds: { include: { itemAllocations: true, shopAllocations: true } }, walletEntries: true,
      } });
      const inventory = await prisma.inventory.findUnique({ where: { variantId: id("variant") }, include: { movements: true, reservations: true } });
      writeFileSync(resolve(output, `${label}.json`), serialize({ capturedAt: new Date(), inventory, orders }));
    }
    process.stdout.write(serialize(manifest) + "\n");
  } finally { await prisma.$disconnect(); }
}

if (import.meta.main) await main();
