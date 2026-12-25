import assert from 'node:assert/strict';
import {
  buildCatalogFacets,
  evaluateProductAgainstSpecFilters,
  extractProductSpecProfile,
} from '../utils/specFilter';

const sampleProducts = [
  {
    name: 'Samsung Galaxy S24 Ultra',
    brand: 'Samsung',
    category: 'smartphones',
    price: 129999,
    originalPrice: 144999,
    rating: 4.8,
    inStock: true,
    stockCount: 9,
    shortDescription: 'Galaxy AI. 200MP Quad Tele System.',
    features: ['200MP main sensor', 'Snapdragon 8 Gen 3'],
    specifications: {
      Display: '6.8-inch Dynamic AMOLED 2X, 120Hz',
      Processor: 'Snapdragon 8 Gen 3 for Galaxy (4nm)',
      'Rear Camera': '200MP Main + 50MP 5x Periscope + 12MP Ultrawide',
      Battery: '5000 mAh, 45W Fast Charging',
      Protection: 'Titanium Frame & IP68',
    },
    storageVariants: ['256GB', '512GB', '1TB'],
    tags: ['samsung', '5g', 'android-phones'],
  },
  {
    name: 'Realme GT 5 Pro',
    brand: 'Realme',
    category: 'smartphones',
    price: 49999,
    originalPrice: 56999,
    rating: 4.6,
    inStock: true,
    stockCount: 14,
    shortDescription: 'Snapdragon 8 Gen 3. 5400mAh Battery.',
    features: ['5400 mAh battery with 100W flash charging'],
    specifications: {
      Display: '6.78-inch 1.5K AMOLED, 144Hz',
      Processor: 'Qualcomm Snapdragon 8 Gen 3',
      Camera: '50MP Sony LYT-808 + 50MP Periscope + 8MP Ultrawide',
      Battery: '5400 mAh, 100W Wired, 50W Wireless',
    },
    storageVariants: ['256GB', '512GB'],
    tags: ['realme', 'android-phones'],
  },
  {
    name: 'Out of Stock Budget Phone',
    brand: 'Nokia',
    category: 'smartphones',
    price: 12450,
    rating: 4.1,
    inStock: false,
    stockCount: 0,
    shortDescription: 'Budget phone',
    features: [],
    specifications: {
      Camera: '12MP Main',
      Battery: '4000 mAh',
    },
    storageVariants: ['64GB'],
    tags: [],
  },
];

// 1. Price bounds must come ONLY from in-stock items and round to step 100
const facets = buildCatalogFacets(sampleProducts);
assert.equal(facets.priceBounds.step, 100);
assert.equal(facets.priceBounds.minInStock, 49900, 'Lowest in-stock 49999 should floor to 49900');
assert.equal(facets.priceBounds.maxInStock, 130000, 'Highest in-stock 129999 should ceil to 130000');
assert.equal(facets.priceBounds.inStockCount, 2);

// 2. Spec extraction checks
const s24Profile = extractProductSpecProfile(sampleProducts[0]);
assert.equal(s24Profile.cameraMp, 200);
assert.equal(s24Profile.batteryMah, 5000);
assert.equal(s24Profile.chargingWatts, 45);
assert.equal(s24Profile.refreshRateHz, 120);
assert.ok(s24Profile.processorTags.includes('Snapdragon'));
assert.ok(s24Profile.featureTags.includes('Titanium Build'));
assert.ok(s24Profile.featureTags.includes('Water Resistant'));

const realmeProfile = extractProductSpecProfile(sampleProducts[1]);
assert.equal(realmeProfile.cameraMp, 50);
assert.equal(realmeProfile.batteryMah, 5400);
assert.equal(realmeProfile.chargingWatts, 100);
assert.equal(realmeProfile.refreshRateHz, 144);

// 3. Exact filter match vs Similar partial match explanation
const strictFilter = {
  minPrice: 40000,
  maxPrice: 60000,
  minCameraMp: 100,
  minBatteryMah: 5000,
  inStockOnly: true,
};

const s24Eval = evaluateProductAgainstSpecFilters(sampleProducts[0], s24Profile, strictFilter);
assert.equal(s24Eval.matchesAll, false);
assert.ok(s24Eval.matchedCriteria.some((c) => c.includes('Camera: 200MP')));
assert.ok(s24Eval.matchedCriteria.some((c) => c.includes('Battery: 5000 mAh')));
assert.ok(s24Eval.unmatchedCriteria.some((c) => c.includes('Price')));

const realmeEval = evaluateProductAgainstSpecFilters(sampleProducts[1], realmeProfile, strictFilter);
assert.equal(realmeEval.matchesAll, false);
assert.ok(realmeEval.matchedCriteria.some((c) => c.includes('Price:')));
assert.ok(realmeEval.matchedCriteria.some((c) => c.includes('Battery: 5400 mAh')));
assert.ok(realmeEval.unmatchedCriteria.some((c) => c.includes('Camera: 50MP')));

console.log('All specFilter unit assertions passed!');
