import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { StockAdjustment } from '../models/StockAdjustment';
import { expandCategoryAliases } from '../utils/categoryAlias';
import { SEED_BRANDS, SEED_CATEGORIES, SEED_PRODUCTS } from './catalogSeedData';

/**
 * Seeds missing categories, brands, and products from catalogSeedData without overwriting existing records.
 */
export async function seedMissingCatalogProducts(): Promise<{ inserted: number; total: number }> {
  for (const cat of SEED_CATEGORIES) {
    const aliases = expandCategoryAliases(cat.slug);
    const existing = await Category.findOne({ slug: { $in: aliases } });
    if (!existing) {
      await Category.updateOne({ slug: cat.slug }, { $setOnInsert: cat }, { upsert: true });
    }
  }

  for (const brand of SEED_BRANDS) {
    await Brand.updateOne({ slug: brand.slug }, { $setOnInsert: brand }, { upsert: true });
  }

  const [allCategories, allBrands, existingProducts] = await Promise.all([
    Category.find(),
    Brand.find(),
    Product.find().select('slug'),
  ]);

  const catMap = new Map(allCategories.map((c) => [c.slug.toLowerCase(), c]));
  const brandMap = new Map(allBrands.map((b) => [b.name.toLowerCase(), b._id]));
  const existingSlugs = new Set(existingProducts.map((p) => p.slug.toLowerCase()));

  let inserted = 0;
  for (const item of SEED_PRODUCTS) {
    if (existingSlugs.has(item.slug.toLowerCase())) {
      continue;
    }

    const aliases = expandCategoryAliases(item.category);
    const matchedCategory =
      catMap.get(item.category.toLowerCase()) ||
      aliases.map((a) => catMap.get(a.toLowerCase())).find(Boolean);

    const stockCount = item.variants.reduce((sum, v) => sum + v.stockCount, 0);
    const created = await Product.create({
      ...item,
      category: matchedCategory?.slug || item.category,
      categoryId: matchedCategory?._id,
      brandId: brandMap.get(item.brand.toLowerCase()),
      stockCount,
      inStock: stockCount > 0,
    });
    inserted++;

    await StockAdjustment.create({
      productId: created._id,
      productName: created.name,
      change: stockCount,
      reason: 'Restock',
      resultingQuantity: stockCount,
      note: 'Catalog media-to-storefront sync seed',
      actorName: 'System Seed',
    });
  }

  const total = await Product.countDocuments();
  return { inserted, total };
}

/**
 * Seeds categories, brands, and products idempotently when the catalog is empty.
 */
export async function seedCatalogIfEmpty(): Promise<{ seeded: boolean; count: number }> {
  const existingCount = await Product.countDocuments();
  if (existingCount > 0) {
    return { seeded: false, count: existingCount };
  }

  const result = await seedMissingCatalogProducts();
  return { seeded: true, count: result.inserted };
}

if (require.main === module) {
  const syncMissing = process.argv.includes('--missing');
  (async () => {
    await connectDB(env.MONGODB_URI);
    if (syncMissing) {
      const result = await seedMissingCatalogProducts();
      console.log(
        `[Saitronics Seed] Synced ${result.inserted} missing product(s). Total products in catalog: ${result.total}.`
      );
    } else {
      const result = await seedCatalogIfEmpty();
      console.log(
        result.seeded
          ? `[Saitronics Seed] Seeded ${result.count} catalog products.`
          : `[Saitronics Seed] Catalog already contains ${result.count} products; skipped.`
      );
    }
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[Saitronics Seed] Catalog seed failed:', err);
    await disconnectDB();
    process.exit(1);
  });
}
