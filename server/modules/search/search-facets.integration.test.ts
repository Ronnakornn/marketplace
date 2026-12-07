import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Prisma, PrismaClient } from '#generated/client/client.ts'
import { numericThresholdFixture, thresholdContext, thresholdDatabase, thresholdProduct } from '#server/test-support/numeric-threshold.fixture.ts'
import { PrismaSearchRepository } from './search.repository.ts'

type Fixture = Awaited<ReturnType<typeof numericThresholdFixture>>

async function keywordFixture(db: PrismaClient): Promise<Fixture> {
  const fixture = await numericThresholdFixture(db)
  await db.product.update({ where: { id: fixture.product.id }, data: { title: 'needle' } })
  return fixture
}

describe.skipIf(!process.env['COMMERCE_TEST_DATABASE_URL'])('keyword search facets on PostgreSQL', () => {
  let db: PrismaClient
  let repository: PrismaSearchRepository
  beforeAll(() => {
    db = thresholdDatabase()
    repository = new PrismaSearchRepository(thresholdContext, db)
  })
  afterAll(async () => { await db?.$disconnect() })

  it('matches translated product fields, category fields and inactive SKUs with active eligible variants', async () => {
    const f = await keywordFixture(db)
    const queries = ['needle', 'หัวข้อ', 'description-th', 'description-en', 'legacy-description', 'category-th', 'category-en', 'hidden-sku']
    await db.product.update({ where: { id: f.product.id }, data: {
      titleTh: 'หัวข้อ', titleEn: 'translated-title', descriptionTh: 'description-th', descriptionEn: 'description-en', description: 'legacy-description',
      deletedAt: new Date(),
    } })
    await db.category.update({ where: { id: f.category.id }, data: { nameTh: 'category-th', nameEn: 'category-en' } })
    await db.productVariant.create({ data: { productId: f.product.id, sku: 'hidden-sku', title: 'Hidden', price: 1n, status: 'INACTIVE' } })
    for (const q of [...queries, 'translated-title']) {
      const result = await repository.findProductFacets({ shopId: f.shop.id, q })
      expect(result.categories).toEqual([{ id: f.category.id, slug: f.category.slug, name: f.category.name, count: 1, active: false }])
      expect(result.price).toEqual({ min: 100n, max: 100n, currency: 'THB' })
    }
  })

  it('preserves wildcard and backslash matching while parameterizing quotes and SQL-looking input', async () => {
    const f = await keywordFixture(db)
    await db.product.update({ where: { id: f.product.id }, data: { status: 'DRAFT' } })
    for (const title of ['100% cotton', '100X cotton', 'red_blue', 'redXblue', "' OR TRUE --"]) {
      const row = await thresholdProduct(db, f, { price: 100n })
      await db.product.update({ where: { id: row.product.id }, data: { title } })
    }
    for (const [q, count] of [['%', 5], ['100%', 2], ['red_blue', 2], ['red\\_blue', 1], ["' OR TRUE --", 1], ['missing', 0]] as const) {
      const result = await repository.findProductFacets({ shopId: f.shop.id, q })
      expect(result.categories.reduce((sum, category) => sum + category.count, 0)).toBe(count)
      expect(result.price).toEqual(count ? { min: 100n, max: 100n, currency: 'THB' } : { min: null, max: null, currency: 'THB' })
    }
  })

  it('combines filterable attributes with AND and preserves case-insensitive ILIKE equality', async () => {
    const f = await keywordFixture(db)
    await db.productAttribute.createMany({ data: [
      { productId: f.product.id, attributeKey: 'color', displayName: 'Color', value: 'Red_Blue', isFilterable: true },
      { productId: f.product.id, attributeKey: 'size', displayName: 'Size', value: 'Large', isFilterable: true },
      { productId: f.product.id, attributeKey: 'hidden', displayName: 'Hidden', value: 'yes', isFilterable: false },
    ] })
    for (const color of ['red_blue', 'RED%', 'red\\_blue']) {
      const result = await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, attributeFilters: [{ key: 'color', value: color }, { key: 'size', value: 'LARGE' }] })
      expect(result.categories[0]?.count).toBe(1)
    }
    for (const attributeFilters of [[{ key: 'color', value: 'red%' }, { key: 'size', value: 'small' }], [{ key: 'hidden', value: 'yes' }]]) {
      expect((await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, attributeFilters })).categories).toEqual([])
    }
  })

  it('requires one active variant to satisfy price and stock but displays the full active variant range', async () => {
    const f = await keywordFixture(db)
    await db.productVariant.update({ where: { id: f.variant.id }, data: { price: 100n } })
    await db.inventory.update({ where: { variantId: f.variant.id }, data: { quantityOnHand: 2, quantityReserved: 2 } })
    await db.productVariant.create({ data: { productId: f.product.id, sku: 'expensive', title: 'Expensive', price: 1000n, inventory: { create: { quantityOnHand: 5 } } } })
    expect((await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, inStock: true, maxPrice: 100 })).categories).toEqual([])
    await db.inventory.update({ where: { variantId: f.variant.id }, data: { quantityReserved: 1 } })
    const result = await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, inStock: true, maxPrice: 100, minPrice: 100 })
    expect(result.categories[0]?.count).toBe(1)
    expect(result.price).toEqual({ min: 100n, max: 1000n, currency: 'THB' })
  })

  it('keeps bigint prices exact and picks currency by cheapest active variant then ID', async () => {
    const f = await keywordFixture(db)
    await db.productVariant.update({ where: { id: f.variant.id }, data: { status: 'INACTIVE' } })
    const low = 9007199254740993n
    const high = 9223372036854775807n
    const [firstId, secondId] = [randomUUID(), randomUUID()].sort()
    await db.productVariant.createMany({ data: [
      { id: firstId, productId: f.product.id, sku: 'first', title: 'First', price: low, currency: 'USD' },
      { id: secondId, productId: f.product.id, sku: 'second', title: 'Second', price: low, currency: 'THB' },
      { productId: f.product.id, sku: 'highest', title: 'Highest', price: high, currency: 'EUR' },
    ] })
    const result = await repository.findProductFacets({ q: 'needle', shopId: f.shop.id })
    expect(result.price).toEqual({ min: low, max: high, currency: 'USD' })
    expect(result.categories[0]?.count).toBe(1)
  })

  it('retains category-slug filters and excludes inactive shops, draft products and missing active variants', async () => {
    const f = await keywordFixture(db)
    const result = await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, categoryId: f.category.slug, brandId: f.brand.id })
    expect(result.categories[0]?.active).toBe(true)
    expect(result.brands[0]?.active).toBe(true)
    expect((await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, categoryId: f.category.id })).categories).toEqual([])
    await db.category.update({ where: { id: f.category.id }, data: { isActive: false, name: 'category-query' } })
    const inactiveCategory = await repository.findProductFacets({ q: 'category-query', shopId: f.shop.id })
    expect(inactiveCategory.categories).toEqual([])
    expect(inactiveCategory.brands[0]?.count).toBe(1)
    expect((await repository.findProductFacets({ q: 'needle', shopId: f.shop.id, categoryId: f.category.slug })).brands).toEqual([])
    await db.product.update({ where: { id: f.product.id }, data: { categoryId: null, brandId: null } })
    expect(await repository.findProductFacets({ q: 'needle', shopId: f.shop.id })).toEqual({ categories: [], brands: [], price: { min: 100n, max: 100n, currency: 'THB' } })
    for (const change of ['variant', 'product', 'shop'] as const) {
      await db.productVariant.update({ where: { id: f.variant.id }, data: { status: change === 'variant' ? 'INACTIVE' : 'ACTIVE' } })
      await db.product.update({ where: { id: f.product.id }, data: { status: change === 'product' ? 'DRAFT' : 'ACTIVE' } })
      await db.shop.update({ where: { id: f.shop.id }, data: { status: change === 'shop' ? 'SUSPENDED' : 'ACTIVE' } })
      expect(await repository.findProductFacets({ q: 'needle', shopId: f.shop.id })).toEqual({ categories: [], brands: [], price: { min: null, max: null, currency: 'THB' } })
    }
  })

  it('applies the top-20 group cutoff before hiding inactive labels', async () => {
    const f = await keywordFixture(db)
    await db.product.update({ where: { id: f.product.id }, data: { status: 'DRAFT' } })
    const groups = []
    for (let index = 0; index < 22; index++) {
      const category = await db.category.create({ data: { name: `Group ${index}`, slug: randomUUID(), isActive: index !== 0 } })
      const brand = await db.brand.create({ data: { name: `Group ${index}`, slug: randomUUID(), isActive: index !== 1 } })
      const products = Array.from({ length: 22 - index }, () => ({ id: randomUUID(), shopId: f.shop.id, categoryId: category.id, brandId: brand.id, title: 'needle', slug: randomUUID(), status: 'ACTIVE' as const }))
      await db.product.createMany({ data: products })
      await db.productVariant.createMany({ data: products.map(p => ({ productId: p.id, sku: p.id, title: 'Standard', price: 100n })) })
      groups.push({ category, brand, count: products.length })
    }
    const result = await repository.findProductFacets({ q: 'needle', shopId: f.shop.id })
    expect(result.categories.map(c => ({ id: c.id, count: c.count }))).toEqual(groups.slice(0, 20).filter(g => g.category.isActive).map(g => ({ id: g.category.id, count: g.count })))
    expect(result.brands.map(b => ({ id: b.id, count: b.count }))).toEqual(groups.slice(0, 20).filter(g => g.brand.isActive).map(g => ({ id: g.brand.id, count: g.count })))
  }, 20000)

  it.each(['both', 'categories', 'brands'] as const)('preserves the existing groupBy order and membership with %s tied across the top-20 cutoff', async (tiedDimension) => {
    const f = await keywordFixture(db)
    await db.product.update({ where: { id: f.product.id }, data: { status: 'DRAFT' } })
    for (let index = 0; index < 25; index++) {
      const category = tiedDimension === 'brands' ? f.category : await db.category.create({ data: { name: `Tie ${index}`, slug: randomUUID() } })
      const brand = tiedDimension === 'categories' ? f.brand : await db.brand.create({ data: { name: `Tie ${index}`, slug: randomUUID() } })
      const row = await thresholdProduct(db, f, { categoryId: category.id, price: 100n })
      await db.product.update({ where: { id: row.product.id }, data: { title: 'needle', brandId: brand.id } })
    }
    const match = { contains: 'needle', mode: 'insensitive' as const }
    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE', shop: { status: 'ACTIVE', id: f.shop.id }, variants: { some: { status: 'ACTIVE' } },
      OR: [
        { title: match }, { titleTh: match }, { titleEn: match },
        { description: match }, { descriptionTh: match }, { descriptionEn: match },
        { category: { name: match } }, { category: { nameTh: match } }, { category: { nameEn: match } },
        { variants: { some: { sku: match } } },
      ],
    }
    const [categories, brands] = await db.$transaction([
      db.product.groupBy({ by: ['categoryId'], where: { ...where, categoryId: { not: null } }, _count: true, orderBy: { _count: { categoryId: 'desc' } }, take: 20 }),
      db.product.groupBy({ by: ['brandId'], where: { ...where, brandId: { not: null } }, _count: true, orderBy: { _count: { brandId: 'desc' } }, take: 20 }),
    ])
    const result = await repository.findProductFacets({ q: 'needle', shopId: f.shop.id })
    expect(result.categories.map(c => c.id)).toEqual(categories.map(c => c.categoryId))
    expect(result.brands.map(b => b.id)).toEqual(brands.map(b => b.brandId))
    expect(result.categories.every(c => c.count === (tiedDimension === 'brands' ? 25 : 1))).toBe(true)
    expect(result.brands.every(b => b.count === (tiedDimension === 'categories' ? 25 : 1))).toBe(true)
  }, 20000)
})
