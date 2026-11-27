import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminAccounts,
  categories,
  coupons,
  customers,
  orderItems,
  orders,
  productReviews,
  products,
  storeSettings,
  wishlistItems,
  type ProductColorOption,
  type ProductImageItem,
  type SavedAddress,
} from './schema.ts';
import {
  computeDiscountPercent,
  OrderStatus,
  ProductGender,
  slugifyText,
} from '../lib/commerce.ts';

const INITIAL_CATEGORIES: Array<{
  name: string;
  gender: ProductGender;
  sortOrder: number;
}> = [
  // MEN
  { name: 'T-Shirts', gender: 'MEN', sortOrder: 1 },
  { name: 'Polo T-Shirts', gender: 'MEN', sortOrder: 2 },
  { name: 'Shirts', gender: 'MEN', sortOrder: 3 },
  { name: 'Oversized T-Shirts', gender: 'MEN', sortOrder: 4 },
  { name: 'Baggy Pants', gender: 'MEN', sortOrder: 5 },
  { name: 'Jeans', gender: 'MEN', sortOrder: 6 },
  { name: 'Trousers', gender: 'MEN', sortOrder: 7 },
  { name: 'Shorts', gender: 'MEN', sortOrder: 8 },
  { name: 'Casual Wear', gender: 'MEN', sortOrder: 9 },
  // WOMEN
  { name: 'Tops', gender: 'WOMEN', sortOrder: 10 },
  { name: 'Kurtis', gender: 'WOMEN', sortOrder: 11 },
  { name: 'Dresses', gender: 'WOMEN', sortOrder: 12 },
  { name: 'Western Wear', gender: 'WOMEN', sortOrder: 13 },
  { name: 'Jeans', gender: 'WOMEN', sortOrder: 14 },
  { name: 'Pants', gender: 'WOMEN', sortOrder: 15 },
  { name: 'Ethnic Wear', gender: 'WOMEN', sortOrder: 16 },
  { name: 'Casual Wear', gender: 'WOMEN', sortOrder: 17 },
  // UNISEX
  { name: 'Bags', gender: 'UNISEX', sortOrder: 18 },
  { name: 'Accessories', gender: 'UNISEX', sortOrder: 19 },
  { name: 'Trending Collections', gender: 'UNISEX', sortOrder: 20 },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeededStorefront(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        // 1. Seed Store Settings
        const [{ settingsCount }] = await db
          .select({ settingsCount: count() })
          .from(storeSettings);
        if (Number(settingsCount) === 0) {
          await db.insert(storeSettings).values({
            announcementText:
              'New Drop Live · Extra 10% OFF with code AW10 · Free Delivery above ₹999 · Tenkasi Flagship Open Daily',
            codEnabled: true,
            freeShippingThresholdInr: 999,
            deliveryChargeInr: 79,
            storePhone: '+91 98421 00412',
            whatsappNumber: '919842100412',
            storeHours: 'Mon – Sun: 9:30 AM – 9:30 PM',
          });
        }

        // 2. Seed Coupons
        const [{ couponCount }] = await db
          .select({ couponCount: count() })
          .from(coupons);
        if (Number(couponCount) === 0) {
          await db.insert(coupons).values([
            {
              code: 'AW10',
              discountPercent: 10,
              minOrderInr: 799,
              description: 'Flat 10% OFF on orders above ₹799',
              expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
              isActive: true,
            },
            {
              code: 'TENKASI15',
              discountPercent: 15,
              minOrderInr: 1499,
              description: 'Store Special: 15% OFF on orders above ₹1,499',
              expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
              isActive: true,
            },
          ]);
        }

        // 3. Seed Categories
        const [{ catCount }] = await db
          .select({ catCount: count() })
          .from(categories);
        if (Number(catCount) === 0) {
          await db.insert(categories).values(
            INITIAL_CATEGORIES.map((c) => ({
              name: c.name,
              slug: `${c.gender.toLowerCase()}-${slugifyText(c.name)}`,
              gender: c.gender,
              sortOrder: c.sortOrder,
              isActive: true,
            }))
          );
        }

        // 4. Seed Products
        const [{ prodCount }] = await db
          .select({ prodCount: count() })
          .from(products);
        if (Number(prodCount) === 0) {
          const allCats = await db.select().from(categories);
          const findCatId = (gender: ProductGender, name: string) =>
            allCats.find((c) => c.gender === gender && c.name === name)?.id ??
            null;

          const offerEnd48h = new Date(Date.now() + 48 * 60 * 60 * 1000);
          const offerEnd72h = new Date(Date.now() + 72 * 60 * 60 * 1000);

          const initialProducts = [
            {
              sku: 'AW-M-ZP01',
              name: 'Textured Jacquard Zip Polo — Dusty Rose',
              slug: 'textured-jacquard-zip-polo-dusty-rose',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Polo T-Shirts'),
              category: 'Polo T-Shirts',
              description:
                'Signature half-zip collar polo tailored in a breathable textured jacquard knit with silver ring puller, structured collar, and vented side-slit hem.',
              fabricInfo: '220 GSM Textured Jacquard Polyester-Cotton Blend',
              stitchingDetails:
                'Twin-needle sleeve cuff, reinforced side slits, metal ring zip placket & chest emblem',
              originalPriceInr: 999,
              sellingPriceInr: 699,
              priceCents: 699,
              discountPercent: 30,
              sizes: ['S', 'M', 'L', 'XL', 'XXL'],
              colors: [
                'Dusty Rose',
                'Olive Sage',
                'Jet Black',
                'Ice Blue',
                'Burgundy',
              ],
              colorOptions: [
                {
                  name: 'Dusty Rose',
                  hex: '#D49A9A',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
                },
                {
                  name: 'Olive Sage',
                  hex: '#A7A67E',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0000_20d0ae5b.jpg',
                },
                {
                  name: 'Jet Black',
                  hex: '#18181B',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg',
                },
                {
                  name: 'Ice Blue',
                  hex: '#9BD4E4',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg',
                },
                {
                  name: 'Burgundy',
                  hex: '#632B34',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0004_69725570.jpg',
                },
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
                  label: 'Dusty Rose — Model, Zip Collar & Fabric Detail',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0000_20d0ae5b.jpg',
                  label: 'Olive Sage — Alternate Colourway & Slit Hem',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg',
                  label: 'Jet Black — Textured Weave Close-Up',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg',
                  label: 'Ice Blue — Collar & Chest Badge Detail',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0004_69725570.jpg',
                  label: 'Burgundy Maroon — Jacquard Pattern Detail',
                },
              ],
              stockCount: 34,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: "Today's Offer · 30% OFF",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
            },
            {
              sku: 'AW-M-ZP02',
              name: 'Textured Jacquard Zip Polo — Jet Black',
              slug: 'textured-jacquard-zip-polo-jet-black',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Polo T-Shirts'),
              category: 'Polo T-Shirts',
              description:
                'Monochrome jet-black zip polo crafted in tactile jacquard knit with brushed metallic zipper hardware and tailored athletic drape.',
              fabricInfo: '220 GSM Textured Jacquard Polyester-Cotton Blend',
              stitchingDetails:
                'Reinforced collar stand, clean blind-stitched hem & micro weave texture',
              originalPriceInr: 999,
              sellingPriceInr: 699,
              priceCents: 699,
              discountPercent: 30,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Jet Black', 'Burgundy', 'Olive Sage'],
              colorOptions: [
                {
                  name: 'Jet Black',
                  hex: '#18181B',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg',
                },
                {
                  name: 'Burgundy',
                  hex: '#632B34',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0004_69725570.jpg',
                },
                {
                  name: 'Olive Sage',
                  hex: '#A7A67E',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0000_20d0ae5b.jpg',
                },
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg',
                  label: 'Jet Black — Full Model & Fabric Weave',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0004_69725570.jpg',
                  label: 'Burgundy Variant — Zip & Knit Texture',
                },
              ],
              stockCount: 26,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: false,
              isTodaysOffer: false,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: 'Best Deal',
              offerExpiresAt: offerEnd72h,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg',
            },
            {
              sku: 'AW-M-TS01',
              name: 'Moisture-Wicking 3-Stripe Athletic T-Shirt — Sand',
              slug: 'moisture-wicking-3-stripe-tshirt-sand',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'T-Shirts'),
              category: 'T-Shirts',
              description:
                'Lightweight quick-dry performance crew-neck tee engineered for daily wear, gym sessions, and hot South Indian summers with crisp sleeve stripe detailing.',
              fabricInfo: '175 GSM Premium Polyester Moisture-Wicking Knit',
              stitchingDetails:
                'Double-needle collar rib, flatlock shoulder seams, front & back athletic cut',
              originalPriceInr: 799,
              sellingPriceInr: 549,
              priceCents: 549,
              discountPercent: 31,
              sizes: ['S', 'M', 'L', 'XL', 'XXL'],
              colors: [
                'Sand Khaki',
                'Navy Blue',
                'Mustard Gold',
                'Cobalt Blue',
                'Jet Black',
                'Coral Rose',
              ],
              colorOptions: [
                {
                  name: 'Sand Khaki',
                  hex: '#B8986E',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg',
                },
                {
                  name: 'Navy Blue',
                  hex: '#1E2A44',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg',
                },
                {
                  name: 'Mustard Gold',
                  hex: '#ECA400',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg',
                },
                {
                  name: 'Cobalt Blue',
                  hex: '#0070E0',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg',
                },
                {
                  name: 'Jet Black',
                  hex: '#111113',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg',
                },
                {
                  name: 'Coral Rose',
                  hex: '#D47F77',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0008_f4960d15.jpg',
                },
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg',
                  label: 'Sand Khaki — Front, Back, Sleeve & Fabric Close-Up',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg',
                  label: 'Navy Blue — Front & Back Fit',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg',
                  label: 'Mustard Gold — Moisture-Wicking Texture',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg',
                  label: 'Cobalt Blue — Sleeve Stripe Detail',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg',
                  label: 'Jet Black — Full Model & Back View',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0008_f4960d15.jpg',
                  label: 'Coral Rose — Fabric Swirl Close-Up',
                },
              ],
              stockCount: 45,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: false,
              isSpecialDiscount: true,
              offerLabel: "Today's Offer",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg',
            },
            {
              sku: 'AW-M-TS02',
              name: 'Moisture-Wicking 3-Stripe Athletic Tee — Navy',
              slug: 'moisture-wicking-3-stripe-tee-navy',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Oversized T-Shirts'),
              category: 'Oversized T-Shirts',
              description:
                'Deep midnight navy moisture-wicking athletic silhouette with contrast white sleeve stripes and ultra-soft interlock drape.',
              fabricInfo: '180 GSM Interlock Quick-Dry Polyester',
              stitchingDetails:
                'Contrast twin sleeve print, reinforced crew neck tape, clean back yoke',
              originalPriceInr: 799,
              sellingPriceInr: 549,
              priceCents: 549,
              discountPercent: 31,
              sizes: ['M', 'L', 'XL', 'XXL'],
              colors: ['Navy Blue', 'Cobalt Blue', 'Jet Black'],
              colorOptions: [
                {
                  name: 'Navy Blue',
                  hex: '#1E2A44',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg',
                },
                {
                  name: 'Cobalt Blue',
                  hex: '#0070E0',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg',
                },
                {
                  name: 'Jet Black',
                  hex: '#111113',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg',
                },
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg',
                  label: 'Navy Blue — Full Model, Back & Fabric Close-Up',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg',
                  label: 'Jet Black — Alternate Edition',
                },
              ],
              stockCount: 22,
              isNewArrival: false,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: false,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: 'Best Seller',
              offerExpiresAt: null,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg',
            },
            {
              sku: 'AW-M-JR01',
              name: 'International Matchday Jersey Drop',
              slug: 'international-matchday-jersey-drop',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Casual Wear'),
              category: 'Casual Wear',
              description:
                'Breathable sublimation-printed matchday jerseys available across top national squad editions with embossed crests and ventilated side mesh.',
              fabricInfo: '165 GSM Micro-Mesh Clima-Cool Sports Knit',
              stitchingDetails:
                'Ribbed V/Crew neck trim, embroidered crest patch, raglan athletic sleeves',
              originalPriceInr: 1199,
              sellingPriceInr: 799,
              priceCents: 799,
              discountPercent: 33,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Argentina Sky', 'Brazil Gold', 'Spain Red', 'Germany White'],
              colorOptions: [
                {
                  name: 'Argentina Sky',
                  hex: '#75AADB',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg',
                },
                {
                  name: 'Brazil Gold',
                  hex: '#F2C94C',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg',
                },
                {
                  name: 'Spain Red',
                  hex: '#B91C1C',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg',
                },
                {
                  name: 'Germany White',
                  hex: '#E4E4E7',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg',
                },
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg',
                  label: 'Full National Squad Collection View',
                },
              ],
              stockCount: 19,
              isNewArrival: true,
              isBestSeller: false,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: 'Special Drop · 33% OFF',
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg',
            },
            {
              sku: 'AW-M-ZP03',
              name: 'Textured Jacquard Zip Polo — Ice Sky & Burgundy Duo',
              slug: 'textured-jacquard-zip-polo-ice-sky',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Shirts'),
              category: 'Shirts',
              description:
                'Smart-casual collared zip polo engineered as a breathable alternative to formal button-downs — crisp for office wear and weekend outings.',
              fabricInfo: '220 GSM Breathable Jacquard Knit',
              stitchingDetails:
                'Structured 2-piece collar, silver O-ring zip, side-slit tailored hem',
              originalPriceInr: 999,
              sellingPriceInr: 699,
              priceCents: 699,
              discountPercent: 30,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Ice Blue', 'Burgundy'],
              colorOptions: [
                {
                  name: 'Ice Blue',
                  hex: '#9BD4E4',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg',
                },
                {
                  name: 'Burgundy',
                  hex: '#632B34',
                  imageUrl: '/assets/aistudio/IMG-20261127-WA0004_69725570.jpg',
                },
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg',
                  label: 'Ice Blue — Collar & Fabric Close-Up',
                },
                {
                  url: '/assets/aistudio/IMG-20261127-WA0004_69725570.jpg',
                  label: 'Burgundy — Collar & Textured Pattern',
                },
              ],
              stockCount: 14,
              isNewArrival: false,
              isBestSeller: false,
              isTrending: false,
              isTodaysOffer: false,
              isBestDeal: false,
              isSpecialDiscount: true,
              offerLabel: 'Special Discount',
              offerExpiresAt: null,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg',
            },
            // WOMEN COLLECTIONS (Strictly separated from MEN)
            {
              sku: 'AW-W-DR01',
              name: 'Slate Belted Cotton Poplin Shirt Dress',
              slug: 'slate-belted-cotton-poplin-shirt-dress',
              gender: 'WOMEN',
              categoryId: findCatId('WOMEN', 'Dresses'),
              category: 'Dresses',
              description:
                'Crisp breathable organic cotton poplin midi shirt dress with covered waist belt, structured collar, and effortless A-line drape.',
              fabricInfo: '100% Combed Organic Cotton Poplin',
              stitchingDetails:
                'Concealed tonal button placket, double-stitched cuff & self-fabric belt loops',
              originalPriceInr: 1899,
              sellingPriceInr: 1299,
              priceCents: 1299,
              discountPercent: 32,
              sizes: ['XS', 'S', 'M', 'L', 'XL'],
              colors: ['Slate Blue', 'Obsidian'],
              colorOptions: [
                {
                  name: 'Slate Blue',
                  hex: '#64748B',
                  imageUrl: '/src/assets/images/dress_poplin_shirtdress_slate_1795773133750.jpg',
                },
                {
                  name: 'Obsidian',
                  hex: '#18181B',
                  imageUrl: '/src/assets/images/dress_linen_wrap_obsidian_1795773133663.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/dress_poplin_shirtdress_slate_1795773133750.jpg',
                  label: 'Slate Blue — Studio Front Silhouette',
                },
                {
                  url: '/src/assets/images/dress_linen_wrap_obsidian_1795773133663.jpg',
                  label: 'Obsidian Wrap Edition',
                },
              ],
              stockCount: 16,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: "Today's Offer · 32% OFF",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl:
                '/src/assets/images/dress_poplin_shirtdress_slate_1795773133750.jpg',
            },
            {
              sku: 'AW-W-WW01',
              name: 'Obsidian Tailored Linen Wrap Dress',
              slug: 'obsidian-tailored-linen-wrap-dress',
              gender: 'WOMEN',
              categoryId: findCatId('WOMEN', 'Western Wear'),
              category: 'Western Wear',
              description:
                'Architectural charcoal-black linen-blend wrap dress featuring a sculpted asymmetric neckline and adjustable waist sash.',
              fabricInfo: '65% European Linen · 35% Viscose Blend',
              stitchingDetails:
                'Internal French seams, asymmetric lapel facing & reinforced tie sash',
              originalPriceInr: 1999,
              sellingPriceInr: 1499,
              priceCents: 1499,
              discountPercent: 25,
              sizes: ['XS', 'S', 'M', 'L'],
              colors: ['Obsidian Black', 'Champagne Ivory'],
              colorOptions: [
                {
                  name: 'Obsidian Black',
                  hex: '#18181B',
                  imageUrl: '/src/assets/images/dress_linen_wrap_obsidian_1795773133663.jpg',
                },
                {
                  name: 'Champagne Ivory',
                  hex: '#EAE2D6',
                  imageUrl: '/src/assets/images/dress_silk_slip_ivory_1795773132376.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/dress_linen_wrap_obsidian_1795773133663.jpg',
                  label: 'Obsidian Black — Front Tailored Wrap',
                },
                {
                  url: '/src/assets/images/dress_silk_slip_ivory_1795773132376.jpg',
                  label: 'Champagne Silk Pairing',
                },
              ],
              stockCount: 12,
              isNewArrival: true,
              isBestSeller: false,
              isTrending: true,
              isTodaysOffer: false,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: 'Best Deal',
              offerExpiresAt: offerEnd72h,
              isActive: true,
              imageUrl:
                '/src/assets/images/dress_linen_wrap_obsidian_1795773133663.jpg',
            },
            {
              sku: 'AW-W-ET01',
              name: 'Emerald Pleated Velvet Festive Midi',
              slug: 'emerald-pleated-velvet-festive-midi',
              gender: 'WOMEN',
              categoryId: findCatId('WOMEN', 'Ethnic Wear'),
              category: 'Ethnic Wear',
              description:
                'Rich emerald pleated silk-velvet midi silhouette crafted for festive occasions, evening celebrations, and receptions.',
              fabricInfo: 'Silk-Blend Micro Velvet with Soft Lining',
              stitchingDetails:
                'Contoured bodice darts, accordion knife pleats & concealed back zipper',
              originalPriceInr: 2499,
              sellingPriceInr: 1749,
              priceCents: 1749,
              discountPercent: 30,
              sizes: ['XS', 'S', 'M', 'L', 'XL'],
              colors: ['Emerald Green', 'Dusty Blush'],
              colorOptions: [
                {
                  name: 'Emerald Green',
                  hex: '#065F46',
                  imageUrl: '/src/assets/images/dress_velvet_midi_emerald_1795773133608.jpg',
                },
                {
                  name: 'Dusty Blush',
                  hex: '#C49A9A',
                  imageUrl: '/src/assets/images/dress_organza_gown_blush_1795773134173.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/dress_velvet_midi_emerald_1795773133608.jpg',
                  label: 'Emerald Green — Pleated Midi Silhouette',
                },
                {
                  url: '/src/assets/images/dress_organza_gown_blush_1795773134173.jpg',
                  label: 'Dusty Blush — Tiered Organza Edition',
                },
              ],
              stockCount: 9,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: false,
              isTodaysOffer: true,
              isBestDeal: false,
              isSpecialDiscount: true,
              offerLabel: 'Festive 30% OFF',
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl:
                '/src/assets/images/dress_velvet_midi_emerald_1795773133608.jpg',
            },
            {
              sku: 'AW-W-CW01',
              name: 'Ivory Satin Cowl Slip & Organza Edit',
              slug: 'ivory-satin-cowl-slip-edit',
              gender: 'WOMEN',
              categoryId: findCatId('WOMEN', 'Casual Wear'),
              category: 'Casual Wear',
              description:
                'Fluid bias-cut satin cowl silhouette designed for effortless layering under denim jackets or standalone evening elegance.',
              fabricInfo: '19-Momme Satin Viscose Blend',
              stitchingDetails:
                'Bias-cut French seams with fine adjustable rouleau shoulder straps',
              originalPriceInr: 1599,
              sellingPriceInr: 1199,
              priceCents: 1199,
              discountPercent: 25,
              sizes: ['XS', 'S', 'M', 'L'],
              colors: ['Champagne Ivory', 'Dusty Rose'],
              colorOptions: [
                {
                  name: 'Champagne Ivory',
                  hex: '#EFE7DA',
                  imageUrl: '/src/assets/images/dress_silk_slip_ivory_1795773132376.jpg',
                },
                {
                  name: 'Dusty Rose',
                  hex: '#C49A9A',
                  imageUrl: '/src/assets/images/dress_organza_gown_blush_1795773134173.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/dress_silk_slip_ivory_1795773132376.jpg',
                  label: 'Champagne Ivory — Cowl Drape View',
                },
                {
                  url: '/src/assets/images/dress_organza_gown_blush_1795773134173.jpg',
                  label: 'Dusty Rose — Tiered View',
                },
              ],
              stockCount: 15,
              isNewArrival: false,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: false,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: 'Best Seller',
              offerExpiresAt: null,
              isActive: true,
              imageUrl:
                '/src/assets/images/dress_silk_slip_ivory_1795773132376.jpg',
            },
          ];

          const insertedProds = await db
            .insert(products)
            .values(initialProducts)
            .returning();

          // Seed initial verified-buyer style reviews on hero SKU
          if (insertedProds[0]) {
            await db.insert(productReviews).values([
              {
                productId: insertedProds[0].id,
                authorName: 'Karthik Raj, Tenkasi',
                rating: 5,
                comment:
                  'Picked up the Dusty Rose and Black zip polos at the Kuthukalvalasai store — fabric texture feels super premium at ₹699.',
              },
              {
                productId: insertedProds[0].id,
                authorName: 'Arjun Menon, Madurai',
                rating: 5,
                comment:
                  'Zip collar sits cleanly and the jacquard knit breathes really well. True to size.',
              },
            ]);
          }
        }
      } catch (error) {
        seedPromise = null;
        console.error('Storefront seed failed:', error);
        throw new Error('Failed to initialize storefront catalog.', {
          cause: error,
        });
      }
    })();
  }
  return seedPromise;
}

// --- Admin Account Helpers ---

export async function getAdminAccountCount(): Promise<number> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(adminAccounts);
  return Number(total);
}

export async function getAdminByEmail(email: string) {
  const rows = await db
    .select()
    .from(adminAccounts)
    .where(eq(adminAccounts.email, email.toLowerCase().trim()))
    .limit(1);
  return rows[0] ?? null;
}

export async function createFirstAdminAccount(params: {
  email: string;
  passwordHash: string;
  displayName: string;
}) {
  return await db.transaction(async (tx) => {
    const [{ total }] = await tx
      .select({ total: count() })
      .from(adminAccounts);
    if (Number(total) > 0) return null;
    const inserted = await tx
      .insert(adminAccounts)
      .values({
        email: params.email.toLowerCase().trim(),
        passwordHash: params.passwordHash,
        displayName: params.displayName.trim(),
      })
      .returning();
    return inserted[0];
  });
}

// --- Customer Account & Profile Helpers ---

export async function getCustomerByEmail(email: string) {
  const rows = await db
    .select()
    .from(customers)
    .where(eq(customers.email, email.toLowerCase().trim()))
    .limit(1);
  return rows[0] ?? null;
}

export async function getCustomerById(id: number) {
  const rows = await db
    .select()
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function createCustomerAccount(params: {
  email: string;
  fullName: string;
  passwordHash: string;
  verificationTokenHash: string;
  verificationExpiresAt: Date;
}) {
  const inserted = await db
    .insert(customers)
    .values({
      email: params.email.toLowerCase().trim(),
      fullName: params.fullName.trim(),
      passwordHash: params.passwordHash,
      emailVerified: false,
      verificationTokenHash: params.verificationTokenHash,
      verificationExpiresAt: params.verificationExpiresAt,
      role: 'customer',
    })
    .returning();
  return inserted[0];
}

export async function upsertGoogleCustomer(params: {
  firebaseUid: string;
  email: string;
  fullName: string;
}) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const existing = await getCustomerByEmail(normalizedEmail);
  if (existing) {
    const updated = await db
      .update(customers)
      .set({
        firebaseUid: params.firebaseUid,
        emailVerified: true,
        fullName: existing.fullName || params.fullName,
      })
      .where(eq(customers.id, existing.id))
      .returning();
    return updated[0];
  }

  const inserted = await db
    .insert(customers)
    .values({
      email: normalizedEmail,
      fullName: params.fullName.trim() || normalizedEmail.split('@')[0],
      firebaseUid: params.firebaseUid,
      emailVerified: true,
      role: 'customer',
    })
    .returning();
  return inserted[0];
}

export async function verifyCustomerByTokenHash(tokenHash: string) {
  const rows = await db
    .select()
    .from(customers)
    .where(eq(customers.verificationTokenHash, tokenHash))
    .limit(1);
  const customer = rows[0];
  if (!customer) return { status: 'invalid' as const };
  if (
    customer.verificationExpiresAt &&
    customer.verificationExpiresAt.getTime() < Date.now()
  ) {
    return { status: 'expired' as const };
  }

  const updated = await db
    .update(customers)
    .set({
      emailVerified: true,
      verificationTokenHash: null,
      verificationExpiresAt: null,
    })
    .where(eq(customers.id, customer.id))
    .returning();
  return { status: 'verified' as const, customer: updated[0] };
}

export async function updateCustomerVerificationToken(
  customerId: number,
  tokenHash: string,
  expiresAt: Date
) {
  const updated = await db
    .update(customers)
    .set({
      verificationTokenHash: tokenHash,
      verificationExpiresAt: expiresAt,
    })
    .where(eq(customers.id, customerId))
    .returning();
  return updated[0] ?? null;
}

export async function updateCustomerProfile(
  customerId: number,
  params: {
    fullName?: string;
    phone?: string;
    savedAddresses?: SavedAddress[];
  }
) {
  const updated = await db
    .update(customers)
    .set({
      ...(params.fullName ? { fullName: params.fullName.trim() } : {}),
      ...(params.phone !== undefined ? { phone: params.phone.trim() } : {}),
      ...(params.savedAddresses !== undefined
        ? { savedAddresses: params.savedAddresses }
        : {}),
    })
    .where(eq(customers.id, customerId))
    .returning();
  return updated[0] ?? null;
}

// --- Dynamic Categories CRUD ---

export async function listCategories(activeOnly = true) {
  await ensureSeededStorefront();
  const rows = activeOnly
    ? await db
        .select()
        .from(categories)
        .where(eq(categories.isActive, true))
        .orderBy(asc(categories.sortOrder), asc(categories.id))
    : await db
        .select()
        .from(categories)
        .orderBy(asc(categories.sortOrder), asc(categories.id));
  return rows;
}

export async function createCategory(params: {
  name: string;
  gender: ProductGender;
  sortOrder?: number;
}) {
  const slug = `${params.gender.toLowerCase()}-${slugifyText(params.name)}-${Date.now()
    .toString(36)
    .slice(-3)}`;
  const inserted = await db
    .insert(categories)
    .values({
      name: params.name.trim(),
      slug,
      gender: params.gender,
      sortOrder: params.sortOrder ?? 50,
      isActive: true,
    })
    .returning();
  return inserted[0];
}

export async function updateCategory(
  id: number,
  params: Partial<{
    name: string;
    gender: ProductGender;
    sortOrder: number;
    isActive: boolean;
  }>
) {
  const existing = await db
    .select()
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);
  if (!existing[0]) return null;

  const updated = await db
    .update(categories)
    .set({
      ...(params.name !== undefined ? { name: params.name.trim() } : {}),
      ...(params.gender !== undefined ? { gender: params.gender } : {}),
      ...(params.sortOrder !== undefined
        ? { sortOrder: params.sortOrder }
        : {}),
      ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
    })
    .where(eq(categories.id, id))
    .returning();

  // Keep product category labels synced when category is renamed
  if (params.name && params.name.trim() !== existing[0].name) {
    await db
      .update(products)
      .set({ category: params.name.trim(), updatedAt: new Date() })
      .where(eq(products.categoryId, id));
  }

  return updated[0];
}

export async function deleteCategory(id: number) {
  const deleted = await db
    .delete(categories)
    .where(eq(categories.id, id))
    .returning();
  return deleted[0] ?? null;
}

// --- Products & Reviews ---

export async function listPublicProducts() {
  await ensureSeededStorefront();
  return await db
    .select()
    .from(products)
    .where(eq(products.isActive, true))
    .orderBy(desc(products.createdAt), desc(products.id));
}

export async function listAllAdminProducts() {
  await ensureSeededStorefront();
  return await db
    .select()
    .from(products)
    .orderBy(desc(products.createdAt), desc(products.id));
}

export async function getProductById(id: number) {
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getProductReviews(productId: number) {
  return await db
    .select()
    .from(productReviews)
    .where(eq(productReviews.productId, productId))
    .orderBy(desc(productReviews.createdAt));
}

export async function addProductReview(params: {
  productId: number;
  customerId: number;
  authorName: string;
  rating: number;
  comment: string;
}) {
  const inserted = await db
    .insert(productReviews)
    .values({
      productId: params.productId,
      customerId: params.customerId,
      authorName: params.authorName.trim(),
      rating: Math.min(5, Math.max(1, Math.round(params.rating))),
      comment: params.comment.trim(),
    })
    .returning();
  return inserted[0];
}

export async function createAdminProduct(data: {
  sku: string;
  name: string;
  gender: ProductGender;
  categoryId: number | null;
  category: string;
  description: string;
  fabricInfo: string;
  stitchingDetails: string;
  originalPriceInr: number;
  sellingPriceInr: number;
  discountPercent: number;
  sizes: string[];
  colors: string[];
  colorOptions: ProductColorOption[];
  images: ProductImageItem[];
  stockCount: number;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isTodaysOffer: boolean;
  isBestDeal: boolean;
  isSpecialDiscount: boolean;
  offerLabel: string;
  offerExpiresAt: Date | null;
  isActive: boolean;
  imageUrl: string;
}) {
  const slug = `${slugifyText(data.name)}-${Date.now().toString(36).slice(-4)}`;
  const inserted = await db
    .insert(products)
    .values({
      ...data,
      slug,
      priceCents: data.sellingPriceInr,
    })
    .returning();
  return inserted[0];
}

export async function updateAdminProduct(
  id: number,
  data: Partial<{
    sku: string;
    name: string;
    gender: ProductGender;
    categoryId: number | null;
    category: string;
    description: string;
    fabricInfo: string;
    stitchingDetails: string;
    originalPriceInr: number;
    sellingPriceInr: number;
    discountPercent: number;
    sizes: string[];
    colors: string[];
    colorOptions: ProductColorOption[];
    images: ProductImageItem[];
    stockCount: number;
    isNewArrival: boolean;
    isBestSeller: boolean;
    isTrending: boolean;
    isTodaysOffer: boolean;
    isBestDeal: boolean;
    isSpecialDiscount: boolean;
    offerLabel: string;
    offerExpiresAt: Date | null;
    isActive: boolean;
    imageUrl: string;
  }>
) {
  const updatePayload: Record<string, unknown> = {
    ...data,
    updatedAt: new Date(),
  };
  if (data.sellingPriceInr !== undefined) {
    updatePayload.priceCents = data.sellingPriceInr;
  }
  const updated = await db
    .update(products)
    .set(updatePayload)
    .where(eq(products.id, id))
    .returning();
  return updated[0] ?? null;
}

export async function deleteAdminProduct(id: number) {
  const deleted = await db
    .delete(products)
    .where(eq(products.id, id))
    .returning();
  return deleted[0] ?? null;
}

// --- Coupons & Store Settings ---

export async function getStoreSettings() {
  await ensureSeededStorefront();
  const rows = await db.select().from(storeSettings).limit(1);
  return rows[0];
}

export async function updateStoreSettings(params: {
  announcementText?: string;
  codEnabled?: boolean;
  freeShippingThresholdInr?: number;
  deliveryChargeInr?: number;
  storePhone?: string;
  whatsappNumber?: string;
  storeHours?: string;
}) {
  const current = await getStoreSettings();
  const updated = await db
    .update(storeSettings)
    .set({
      ...params,
      updatedAt: new Date(),
    })
    .where(eq(storeSettings.id, current.id))
    .returning();
  return updated[0];
}

export async function listCoupons(activeOnly = true) {
  await ensureSeededStorefront();
  return activeOnly
    ? await db
        .select()
        .from(coupons)
        .where(eq(coupons.isActive, true))
        .orderBy(desc(coupons.createdAt))
    : await db.select().from(coupons).orderBy(desc(coupons.createdAt));
}

export async function validateCouponByCode(
  code: string,
  orderSubtotalInr: number
) {
  const normalized = code.trim().toUpperCase();
  const rows = await db
    .select()
    .from(coupons)
    .where(eq(coupons.code, normalized))
    .limit(1);
  const coupon = rows[0];
  if (!coupon || !coupon.isActive) {
    return { valid: false as const, error: 'Coupon code is invalid or inactive.' };
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    return { valid: false as const, error: 'This coupon has expired.' };
  }
  if (orderSubtotalInr < coupon.minOrderInr) {
    return {
      valid: false as const,
      error: `Minimum order of ₹${coupon.minOrderInr} required for ${coupon.code}.`,
    };
  }
  return { valid: true as const, coupon };
}

export async function createCoupon(params: {
  code: string;
  discountPercent: number;
  minOrderInr: number;
  description: string;
  expiresAt: Date | null;
}) {
  const inserted = await db
    .insert(coupons)
    .values({
      code: params.code.trim().toUpperCase(),
      discountPercent: Math.min(80, Math.max(1, Math.round(params.discountPercent))),
      minOrderInr: Math.max(0, Math.round(params.minOrderInr)),
      description: params.description.trim(),
      expiresAt: params.expiresAt,
      isActive: true,
    })
    .returning();
  return inserted[0];
}

export async function toggleCouponStatus(id: number, isActive: boolean) {
  const updated = await db
    .update(coupons)
    .set({ isActive })
    .where(eq(coupons.id, id))
    .returning();
  return updated[0] ?? null;
}

export async function deleteCoupon(id: number) {
  const deleted = await db
    .delete(coupons)
    .where(eq(coupons.id, id))
    .returning();
  return deleted[0] ?? null;
}

// --- Customer Wishlist ---

export async function getCustomerWishlist(customerId: number) {
  const rows = await db
    .select({ product: products })
    .from(wishlistItems)
    .innerJoin(products, eq(wishlistItems.productId, products.id))
    .where(
      and(
        eq(wishlistItems.customerId, customerId),
        eq(products.isActive, true)
      )
    )
    .orderBy(desc(wishlistItems.createdAt));
  return rows.map((r) => r.product);
}

export async function addCustomerWishlistItem(
  customerId: number,
  productId: number
) {
  const existing = await db
    .select()
    .from(wishlistItems)
    .where(
      and(
        eq(wishlistItems.customerId, customerId),
        eq(wishlistItems.productId, productId)
      )
    )
    .limit(1);
  if (existing.length > 0) return existing[0];
  const inserted = await db
    .insert(wishlistItems)
    .values({ customerId, productId })
    .returning();
  return inserted[0];
}

export async function removeCustomerWishlistItem(
  customerId: number,
  productId: number
) {
  await db
    .delete(wishlistItems)
    .where(
      and(
        eq(wishlistItems.customerId, customerId),
        eq(wishlistItems.productId, productId)
      )
    );
}

// --- Orders (Online Checkout + Offline Tenkasi Store POS) ---

export async function createCustomerOrder(params: {
  customerId: number;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  phone: string;
  paymentMethod: 'UPI' | 'RAZORPAY' | 'COD';
  paymentRef?: string;
  couponCode?: string;
  items: Array<{
    productId: number;
    selectedSize: string;
    selectedColor: string;
    quantity: number;
  }>;
}) {
  const settings = await getStoreSettings();
  if (params.paymentMethod === 'COD' && !settings.codEnabled) {
    throw new Error(
      'ORDER_VALIDATION:Cash on Delivery is currently disabled by the store.'
    );
  }

  return await db.transaction(async (tx) => {
    const productIds = Array.from(new Set(params.items.map((i) => i.productId)));
    const dbProducts = await tx
      .select()
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.isActive, true)));
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const qtyByProduct = new Map<number, number>();
    for (const item of params.items) {
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.quantity
      );
    }

    let mrpTotalInr = 0;
    let sellingSubtotalInr = 0;
    const preparedItems: Array<{
      productId: number;
      productName: string;
      productImageUrl: string;
      selectedSize: string;
      selectedColor: string;
      quantity: number;
      unitPriceCents: number;
      discountPercent: number;
      lineTotalCents: number;
    }> = [];

    for (const reqItem of params.items) {
      const product = productMap.get(reqItem.productId);
      if (!product) {
        throw new Error('ORDER_VALIDATION:Selected product is unavailable.');
      }
      if (!product.sizes.includes(reqItem.selectedSize)) {
        throw new Error(
          `ORDER_VALIDATION:Size ${reqItem.selectedSize} is unavailable for ${product.name}.`
        );
      }
      if (!product.colors.includes(reqItem.selectedColor)) {
        throw new Error(
          `ORDER_VALIDATION:Colour ${reqItem.selectedColor} is unavailable for ${product.name}.`
        );
      }
      const needed = qtyByProduct.get(product.id) ?? 0;
      if (product.stockCount < needed) {
        throw new Error(
          product.stockCount === 0
            ? `ORDER_VALIDATION:${product.name} is Out of Stock.`
            : `ORDER_VALIDATION:Only ${product.stockCount} left in stock for ${product.name}.`
        );
      }

      mrpTotalInr += product.originalPriceInr * reqItem.quantity;
      const lineTotal = product.sellingPriceInr * reqItem.quantity;
      sellingSubtotalInr += lineTotal;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        productImageUrl: product.imageUrl,
        selectedSize: reqItem.selectedSize,
        selectedColor: reqItem.selectedColor,
        quantity: reqItem.quantity,
        unitPriceCents: product.sellingPriceInr,
        discountPercent: computeDiscountPercent(
          product.originalPriceInr,
          product.sellingPriceInr
        ),
        lineTotalCents: lineTotal,
      });
    }

    // Apply coupon if provided
    let couponDiscountInr = 0;
    let appliedCoupon = '';
    if (params.couponCode && params.couponCode.trim()) {
      const validation = await validateCouponByCode(
        params.couponCode,
        sellingSubtotalInr
      );
      if (!validation.valid) {
        throw new Error(`ORDER_VALIDATION:${validation.error}`);
      }
      appliedCoupon = validation.coupon.code;
      couponDiscountInr = Math.round(
        (sellingSubtotalInr * validation.coupon.discountPercent) / 100
      );
    }

    const afterCoupon = Math.max(0, sellingSubtotalInr - couponDiscountInr);
    const deliveryChargeInr =
      afterCoupon >= settings.freeShippingThresholdInr
        ? 0
        : settings.deliveryChargeInr;
    const totalInr = afterCoupon + deliveryChargeInr;
    const productSavingsInr = Math.max(0, mrpTotalInr - sellingSubtotalInr);

    // Atomic inventory deduction
    for (const [prodId, qty] of qtyByProduct.entries()) {
      const updated = await tx
        .update(products)
        .set({
          stockCount: sql`${products.stockCount} - ${qty}`,
          updatedAt: new Date(),
        })
        .where(
          and(eq(products.id, prodId), sql`${products.stockCount} >= ${qty}`)
        )
        .returning();
      if (updated.length === 0) {
        throw new Error(
          'ORDER_VALIDATION:Stock changed during checkout. Please review your cart.'
        );
      }
    }

    const orderNumber = `AW-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const paymentStatus =
      params.paymentMethod === 'COD'
        ? 'Pending (COD)'
        : params.paymentRef
          ? 'Paid'
          : 'Awaiting Confirmation';

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        orderNumber,
        channel: 'ONLINE',
        customerId: params.customerId,
        customerEmail: params.customerEmail,
        customerName: params.customerName,
        shippingAddress: params.shippingAddress,
        shippingCity: params.shippingCity,
        shippingPostalCode: params.shippingPostalCode,
        phone: params.phone,
        paymentMethod: params.paymentMethod,
        paymentStatus,
        paymentRef: params.paymentRef?.trim() || '',
        couponCode: appliedCoupon,
        status: params.paymentMethod === 'COD' ? 'Pending' : 'Confirmed',
        subtotalCents: mrpTotalInr,
        discountTotalCents: productSavingsInr,
        couponDiscountInr,
        deliveryChargeInr,
        totalCents: totalInr,
      })
      .returning();

    const insertedItems = await tx
      .insert(orderItems)
      .values(
        preparedItems.map((item) => ({
          ...item,
          orderId: createdOrder.id,
        }))
      )
      .returning();

    return { ...createdOrder, items: insertedItems };
  });
}

export async function recordOfflineStoreSale(params: {
  customerName: string;
  phone: string;
  paymentMethod: 'STORE_CASH' | 'STORE_UPI';
  items: Array<{
    productId: number;
    selectedSize: string;
    selectedColor: string;
    quantity: number;
  }>;
}) {
  return await db.transaction(async (tx) => {
    const productIds = Array.from(new Set(params.items.map((i) => i.productId)));
    const dbProducts = await tx
      .select()
      .from(products)
      .where(inArray(products.id, productIds));
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    let mrpTotalInr = 0;
    let totalInr = 0;
    const preparedItems: Array<{
      productId: number;
      productName: string;
      productImageUrl: string;
      selectedSize: string;
      selectedColor: string;
      quantity: number;
      unitPriceCents: number;
      discountPercent: number;
      lineTotalCents: number;
    }> = [];

    for (const item of params.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new Error('ORDER_VALIDATION:Product not found.');
      }
      if (product.stockCount < item.quantity) {
        throw new Error(
          `ORDER_VALIDATION:Only ${product.stockCount} units available in stock for ${product.name}.`
        );
      }

      const updated = await tx
        .update(products)
        .set({
          stockCount: sql`${products.stockCount} - ${item.quantity}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(products.id, product.id),
            sql`${products.stockCount} >= ${item.quantity}`
          )
        )
        .returning();

      if (updated.length === 0) {
        throw new Error('ORDER_VALIDATION:Insufficient stock.');
      }

      mrpTotalInr += product.originalPriceInr * item.quantity;
      const lineTotal = product.sellingPriceInr * item.quantity;
      totalInr += lineTotal;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        productImageUrl: product.imageUrl,
        selectedSize: item.selectedSize,
        selectedColor: item.selectedColor,
        quantity: item.quantity,
        unitPriceCents: product.sellingPriceInr,
        discountPercent: product.discountPercent,
        lineTotalCents: lineTotal,
      });
    }

    const orderNumber = `AW-POS-${Math.floor(100000 + Math.random() * 900000)}`;
    const [created] = await tx
      .insert(orders)
      .values({
        orderNumber,
        channel: 'OFFLINE',
        customerId: null,
        customerEmail: 'walkin@affordablewear.in',
        customerName: params.customerName.trim() || 'Walk-In Customer',
        shippingAddress: 'Kuthukalvalasai IT Mukku (In-Store Purchase)',
        shippingCity: 'Tenkasi',
        shippingPostalCode: '627803',
        phone: params.phone.trim() || 'Store Counter',
        paymentMethod: params.paymentMethod,
        paymentStatus: 'Paid',
        paymentRef: 'Tenkasi Store POS',
        couponCode: '',
        status: 'Delivered',
        subtotalCents: mrpTotalInr,
        discountTotalCents: Math.max(0, mrpTotalInr - totalInr),
        couponDiscountInr: 0,
        deliveryChargeInr: 0,
        totalCents: totalInr,
      })
      .returning();

    const insertedItems = await tx
      .insert(orderItems)
      .values(preparedItems.map((it) => ({ ...it, orderId: created.id })))
      .returning();

    return { ...created, items: insertedItems };
  });
}

export async function getCustomerOrders(customerId: number) {
  const customerOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.createdAt), desc(orders.id));

  if (customerOrders.length === 0) return [];
  const orderIds = customerOrders.map((o) => o.id);
  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));

  const map = new Map<number, typeof items>();
  for (const item of items) {
    const arr = map.get(item.orderId) ?? [];
    arr.push(item);
    map.set(item.orderId, arr);
  }
  return customerOrders.map((o) => ({ ...o, items: map.get(o.id) ?? [] }));
}

export async function getCustomerOrderById(
  customerId: number,
  orderId: number
) {
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.customerId, customerId)))
    .limit(1);
  if (!rows[0]) return null;
  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
  return { ...rows[0], items };
}

export async function requestCustomerReturnOrExchange(params: {
  customerId: number;
  orderId: number;
  type: 'Return Requested' | 'Exchange Requested';
  reason: string;
}) {
  const order = await getCustomerOrderById(params.customerId, params.orderId);
  if (!order) return null;
  if (order.status === 'Cancelled' || order.status === 'Returned') {
    throw new Error('ORDER_VALIDATION:This order cannot be modified.');
  }

  const updated = await db
    .update(orders)
    .set({
      status: params.type,
      returnReason: params.reason.trim(),
      updatedAt: new Date(),
    })
    .where(and(eq(orders.id, params.orderId), eq(orders.customerId, params.customerId)))
    .returning();
  return { ...updated[0], items: order.items };
}

export async function listAllAdminOrders() {
  const allOrders = await db
    .select()
    .from(orders)
    .orderBy(desc(orders.createdAt), desc(orders.id));
  if (allOrders.length === 0) return [];
  const orderIds = allOrders.map((o) => o.id);
  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));
  const map = new Map<number, typeof items>();
  for (const item of items) {
    const arr = map.get(item.orderId) ?? [];
    arr.push(item);
    map.set(item.orderId, arr);
  }
  return allOrders.map((o) => ({ ...o, items: map.get(o.id) ?? [] }));
}

export async function updateOrderStatusByAdmin(
  orderId: number,
  status: OrderStatus
) {
  const updated = await db
    .update(orders)
    .set({
      status,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, orderId))
    .returning();
  if (!updated[0]) return null;
  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
  return { ...updated[0], items };
}

export async function getAdminAnalytics() {
  const [allOrders, allItems, allProducts] = await Promise.all([
    db.select().from(orders),
    db.select().from(orderItems),
    db.select().from(products),
  ]);

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const activeOrders = allOrders.filter((o) => o.status !== 'Cancelled');
  const totalRevenueInr = activeOrders.reduce(
    (sum, o) => sum + o.totalCents,
    0
  );
  const dailySalesInr = activeOrders
    .filter((o) => new Date(o.createdAt) >= startOfDay)
    .reduce((sum, o) => sum + o.totalCents, 0);
  const monthlySalesInr = activeOrders
    .filter((o) => new Date(o.createdAt) >= startOfMonth)
    .reduce((sum, o) => sum + o.totalCents, 0);

  const cancelledIds = new Set(
    allOrders.filter((o) => o.status === 'Cancelled').map((o) => o.id)
  );
  const salesByProduct = new Map<
    string,
    { productName: string; unitsSold: number; revenueInr: number }
  >();
  for (const item of allItems) {
    if (cancelledIds.has(item.orderId)) continue;
    const key = item.productName;
    const prev = salesByProduct.get(key) ?? {
      productName: key,
      unitsSold: 0,
      revenueInr: 0,
    };
    prev.unitsSold += item.quantity;
    prev.revenueInr += item.lineTotalCents;
    salesByProduct.set(key, prev);
  }

  const bestSellingProducts = Array.from(salesByProduct.values())
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 5);

  const lowStockProducts = allProducts
    .filter((p) => p.stockCount <= 5)
    .sort((a, b) => a.stockCount - b.stockCount)
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      gender: p.gender,
      stockCount: p.stockCount,
    }));

  return {
    totalOrders: allOrders.length,
    onlineOrdersCount: allOrders.filter((o) => o.channel === 'ONLINE').length,
    offlineOrdersCount: allOrders.filter((o) => o.channel === 'OFFLINE').length,
    totalRevenueInr,
    dailySalesInr,
    monthlySalesInr,
    bestSellingProducts,
    lowStockProducts,
  };
}
