import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index';
import {
  adminAccounts,
  banners,
  categories,
  combos,
  coupons,
  customers,
  deliveryRates,
  orderItems,
  orders,
  productReviews,
  products,
  storeSettings,
  wishlistItems,
  type ComboItemSpec,
  type ProductColorOption,
  type ProductImageItem,
  type SavedAddress,
} from './schema';
import {
  calculateStateDeliveryCharge,
  computeDiscountPercent,
  decodePaymentProofField,
  encodePaymentProofField,
  OrderStatus,
  PRIMARY_OWNER_EMAIL,
  ProductGender,
  slugifyText,
  validatePaymentScreenshot,
  validateUpiTransactionRef,
} from '../lib/commerce';

function hydrateOrderProof<T extends { paymentRef: string }>(
  order: T
): T & { paymentScreenshotUrl: string } {
  const decoded = decodePaymentProofField(order.paymentRef);
  return {
    ...order,
    paymentRef: decoded.paymentRef,
    paymentScreenshotUrl: decoded.paymentScreenshotUrl,
  };
}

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
  { name: 'Track Pants', gender: 'MEN', sortOrder: 8 },
  { name: 'Shorts', gender: 'MEN', sortOrder: 9 },
  { name: 'Casual Wear', gender: 'MEN', sortOrder: 10 },
  // UNISEX
  { name: 'Bags', gender: 'UNISEX', sortOrder: 11 },
  { name: 'Accessories', gender: 'UNISEX', sortOrder: 12 },
  { name: 'Trending Collections', gender: 'UNISEX', sortOrder: 13 },
];

let schemaPromise: Promise<void> | null = null;
let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        const check = await db.execute(sql`
          SELECT
            to_regclass('public.admin_accounts') AS admin_tbl,
            to_regclass('public.customers') AS cust_tbl,
            to_regclass('public.categories') AS cat_tbl,
            to_regclass('public.products') AS prod_tbl,
            to_regclass('public.combos') AS combo_tbl,
            to_regclass('public.delivery_rates') AS rate_tbl,
            to_regclass('public.banners') AS banner_tbl,
            to_regclass('public.product_reviews') AS rev_tbl,
            to_regclass('public.coupons') AS coupon_tbl,
            to_regclass('public.store_settings') AS settings_tbl,
            to_regclass('public.wishlist_items') AS wish_tbl,
            to_regclass('public.orders') AS order_tbl,
            to_regclass('public.order_items') AS order_item_tbl
        `);
        const row = (check.rows?.[0] ?? {}) as Record<string, unknown>;
        const allExist = Object.values(row).every((val) => val !== null);
        if (allExist) return;

        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS admin_accounts (
            id serial PRIMARY KEY,
            email text NOT NULL UNIQUE,
            password_hash text NOT NULL,
            display_name text NOT NULL,
            role text NOT NULL DEFAULT 'ADMIN',
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS customers (
            id serial PRIMARY KEY,
            email text NOT NULL UNIQUE,
            full_name text NOT NULL,
            phone text NOT NULL DEFAULT '',
            saved_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
            password_hash text,
            firebase_uid text UNIQUE,
            email_verified boolean NOT NULL DEFAULT false,
            verification_token_hash text,
            verification_expires_at timestamp,
            role text NOT NULL DEFAULT 'customer',
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS categories (
            id serial PRIMARY KEY,
            name text NOT NULL,
            slug text NOT NULL UNIQUE,
            gender text NOT NULL,
            parent_id integer,
            image_url text NOT NULL DEFAULT '',
            sort_order integer NOT NULL DEFAULT 0,
            is_active boolean NOT NULL DEFAULT true,
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS products (
            id serial PRIMARY KEY,
            sku text NOT NULL UNIQUE,
            name text NOT NULL,
            slug text NOT NULL UNIQUE,
            gender text NOT NULL,
            category_id integer REFERENCES categories(id) ON DELETE SET NULL,
            category text NOT NULL,
            description text NOT NULL,
            fabric_info text NOT NULL DEFAULT '',
            stitching_details text NOT NULL DEFAULT '',
            price_cents integer NOT NULL,
            selling_price_inr integer NOT NULL,
            original_price_inr integer NOT NULL,
            discount_percent integer NOT NULL DEFAULT 0,
            sizes jsonb NOT NULL,
            colors jsonb NOT NULL,
            color_options jsonb NOT NULL DEFAULT '[]'::jsonb,
            images jsonb NOT NULL DEFAULT '[]'::jsonb,
            stock_count integer NOT NULL DEFAULT 0,
            is_new_arrival boolean NOT NULL DEFAULT true,
            is_best_seller boolean NOT NULL DEFAULT false,
            is_trending boolean NOT NULL DEFAULT false,
            is_todays_offer boolean NOT NULL DEFAULT false,
            is_best_deal boolean NOT NULL DEFAULT false,
            is_special_discount boolean NOT NULL DEFAULT false,
            offer_label text NOT NULL DEFAULT '',
            offer_expires_at timestamp,
            is_active boolean NOT NULL DEFAULT true,
            image_url text NOT NULL,
            created_at timestamp NOT NULL DEFAULT now(),
            updated_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS combos (
            id serial PRIMARY KEY,
            name text NOT NULL,
            slug text NOT NULL UNIQUE,
            description text NOT NULL,
            image_url text NOT NULL,
            items jsonb NOT NULL DEFAULT '[]'::jsonb,
            individual_total_inr integer NOT NULL,
            combo_price_inr integer NOT NULL,
            savings_inr integer NOT NULL DEFAULT 0,
            discount_percent integer NOT NULL DEFAULT 0,
            sizes jsonb NOT NULL DEFAULT '[]'::jsonb,
            colors jsonb NOT NULL DEFAULT '[]'::jsonb,
            stock_count integer NOT NULL DEFAULT 10,
            is_active boolean NOT NULL DEFAULT true,
            created_at timestamp NOT NULL DEFAULT now(),
            updated_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS delivery_rates (
            id serial PRIMARY KEY,
            state_name text NOT NULL UNIQUE,
            charge_inr integer NOT NULL,
            is_default_other boolean NOT NULL DEFAULT false,
            is_active boolean NOT NULL DEFAULT true,
            updated_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS banners (
            id serial PRIMARY KEY,
            title text NOT NULL,
            subtitle text NOT NULL DEFAULT '',
            badge_text text NOT NULL DEFAULT '',
            cta_label text NOT NULL DEFAULT 'Shop Now',
            cta_route text NOT NULL DEFAULT '/collections',
            image_url text NOT NULL,
            placement text NOT NULL DEFAULT 'HERO',
            sort_order integer NOT NULL DEFAULT 0,
            is_active boolean NOT NULL DEFAULT true,
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS product_reviews (
            id serial PRIMARY KEY,
            product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            customer_id integer REFERENCES customers(id) ON DELETE SET NULL,
            author_name text NOT NULL,
            rating integer NOT NULL,
            comment text NOT NULL,
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS coupons (
            id serial PRIMARY KEY,
            code text NOT NULL UNIQUE,
            discount_percent integer NOT NULL,
            min_order_inr integer NOT NULL DEFAULT 0,
            description text NOT NULL DEFAULT '',
            expires_at timestamp,
            is_active boolean NOT NULL DEFAULT true,
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS store_settings (
            id serial PRIMARY KEY,
            announcement_text text NOT NULL,
            cod_enabled boolean NOT NULL DEFAULT false,
            free_shipping_threshold_inr integer NOT NULL DEFAULT 999999,
            delivery_charge_inr integer NOT NULL DEFAULT 80,
            store_phone text NOT NULL DEFAULT '+91 63694 53634',
            whatsapp_number text NOT NULL DEFAULT '916369453634',
            business_email text NOT NULL DEFAULT 'awtenkasi@gmail.com',
            instagram_url text NOT NULL DEFAULT 'https://www.instagram.com/affordable_wear.s/',
            store_address text NOT NULL DEFAULT 'Affordable Wears, 4/36, South St, Kuthukalvalasai, Tenkasi, Tamil Nadu 627803',
            upi_id text NOT NULL DEFAULT 'awtenkasi@okicici',
            upi_payee_name text NOT NULL DEFAULT 'Affordable Wear',
            store_hours text NOT NULL DEFAULT 'Mon – Sun: 9:30 AM – 9:30 PM',
            updated_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS wishlist_items (
            id serial PRIMARY KEY,
            customer_id integer NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            created_at timestamp NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX IF NOT EXISTS wishlist_customer_product_idx
            ON wishlist_items (customer_id, product_id);
          CREATE TABLE IF NOT EXISTS orders (
            id serial PRIMARY KEY,
            order_number text NOT NULL UNIQUE,
            channel text NOT NULL DEFAULT 'ONLINE',
            customer_id integer REFERENCES customers(id) ON DELETE SET NULL,
            customer_email text NOT NULL,
            customer_name text NOT NULL,
            shipping_address text NOT NULL,
            shipping_city text NOT NULL,
            shipping_district text NOT NULL DEFAULT '',
            shipping_state text NOT NULL DEFAULT 'Tamil Nadu',
            shipping_postal_code text NOT NULL,
            phone text NOT NULL,
            payment_method text NOT NULL DEFAULT 'UPI',
            payment_status text NOT NULL DEFAULT 'Payment Confirmed',
            payment_ref text NOT NULL DEFAULT '',
            coupon_code text NOT NULL DEFAULT '',
            status text NOT NULL DEFAULT 'Order Placed',
            return_reason text NOT NULL DEFAULT '',
            subtotal_cents integer NOT NULL,
            discount_total_cents integer NOT NULL DEFAULT 0,
            coupon_discount_inr integer NOT NULL DEFAULT 0,
            delivery_charge_inr integer NOT NULL DEFAULT 49,
            total_cents integer NOT NULL,
            created_at timestamp NOT NULL DEFAULT now(),
            updated_at timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS order_items (
            id serial PRIMARY KEY,
            order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            product_id integer REFERENCES products(id) ON DELETE SET NULL,
            combo_id integer REFERENCES combos(id) ON DELETE SET NULL,
            product_name text NOT NULL,
            product_image_url text NOT NULL,
            selected_size text NOT NULL,
            selected_color text NOT NULL,
            quantity integer NOT NULL,
            unit_price_cents integer NOT NULL,
            discount_percent integer NOT NULL DEFAULT 0,
            line_total_cents integer NOT NULL
          );
        `);
      } catch (error) {
        schemaPromise = null;
        throw error;
      }
    })();
  }
  return schemaPromise;
}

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
              'Everyday Value Live · Shirts from ₹199 · T-Shirts from ₹99 · Tracks from ₹159 · Shorts from ₹99 · TN Delivery ₹49 · UPI Payments',
            codEnabled: false,
            freeShippingThresholdInr: 999999,
            deliveryChargeInr: 80,
            storePhone: '+91 63694 53634',
            whatsappNumber: '916369453634',
            businessEmail: 'awtenkasi@gmail.com',
            instagramUrl: 'https://www.instagram.com/affordable_wear.s/',
            storeAddress:
              'Affordable Wears, 4/36, South St, Kuthukalvalasai, Tenkasi, Tamil Nadu 627803',
            upiId: 'awtenkasi@okicici',
            upiPayeeName: 'Affordable Wear',
            storeHours: 'Mon – Sun: 9:30 AM – 9:30 PM',
          });
        } else {
          const [existing] = await db.select().from(storeSettings).limit(1);
          const cleanAnnouncement =
            existing?.announcementText &&
            /aw10|extra 10% off code/i.test(existing.announcementText)
              ? 'Everyday Value Live · Shirts from ₹199 · T-Shirts from ₹99 · Tracks from ₹159 · Shorts from ₹99 · TN Delivery ₹49 · UPI Payments'
              : existing?.announcementText;
          await db.update(storeSettings).set({
            codEnabled: false,
            ...(cleanAnnouncement
              ? { announcementText: cleanAnnouncement }
              : {}),
          });
        }

        // 1B. Seed State Delivery Rates (Tamil Nadu ₹49, Other States ₹80)
        const [{ rateCount }] = await db
          .select({ rateCount: count() })
          .from(deliveryRates);
        if (Number(rateCount) === 0) {
          await db.insert(deliveryRates).values([
            {
              stateName: 'Tamil Nadu',
              chargeInr: 49,
              isDefaultOther: false,
              isActive: true,
            },
            {
              stateName: 'Other States (India)',
              chargeInr: 80,
              isDefaultOther: true,
              isActive: true,
            },
            {
              stateName: 'Kerala',
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true,
            },
            {
              stateName: 'Karnataka',
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true,
            },
            {
              stateName: 'Andhra Pradesh',
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true,
            },
            {
              stateName: 'Telangana',
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true,
            },
            {
              stateName: 'Maharashtra',
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true,
            },
            {
              stateName: 'Delhi',
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true,
            },
          ]);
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
            {
              sku: 'AW-M-SH199',
              name: 'Everyday Striped Cotton Casual Shirt',
              slug: 'everyday-striped-cotton-casual-shirt-199',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Shirts'),
              category: 'Shirts',
              description:
                'Crisp daily-wear striped cotton shirt with tailored button-down collar and breathable weave at Affordable Wears doorbuster pricing.',
              fabricInfo: '100% Breathable Combed Cotton',
              stitchingDetails:
                'Button-down collar stand, rounded hem & single chest placket',
              originalPriceInr: 499,
              sellingPriceInr: 199,
              priceCents: 199,
              discountPercent: 60,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Sky Stripe'],
              colorOptions: [
                {
                  name: 'Sky Stripe',
                  hex: '#7DD3FC',
                  imageUrl: '/src/assets/images/mens_casual_shirt_1795778834494.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/mens_casual_shirt_1795778834494.jpg',
                  label: 'Sky Stripe — Slim Fit Front View',
                },
              ],
              stockCount: 40,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: 'Starting ₹199',
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/src/assets/images/mens_casual_shirt_1795778834494.jpg',
            },
            {
              sku: 'AW-M-TS99',
              name: 'Daily Essential Quick-Dry T-Shirt',
              slug: 'daily-essential-quick-dry-tshirt-99',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'T-Shirts'),
              category: 'T-Shirts',
              description:
                'Ultra-lightweight everyday athletic crew-neck t-shirt with moisture-wicking comfort, priced directly at ₹99.',
              fabricInfo: '160 GSM Breathable Dry-Fit Knit',
              stitchingDetails: 'Crew neck rib collar & double-stitched sleeves',
              originalPriceInr: 299,
              sellingPriceInr: 99,
              priceCents: 99,
              discountPercent: 67,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Mustard Gold', 'Cobalt Blue', 'Jet Black'],
              colorOptions: [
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
              ],
              images: [
                {
                  url: '/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg',
                  label: 'Mustard Gold — Front & Sleeve View',
                },
              ],
              stockCount: 60,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: 'Budget Pick · ₹99',
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg',
            },
            {
              sku: 'AW-M-TR159',
              name: 'Charcoal Tapered Everyday Track Pants',
              slug: 'charcoal-tapered-track-pants-159',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Track Pants'),
              category: 'Track Pants',
              description:
                'Stretchable tapered men track pants with adjustable drawstring waist and deep utility side pockets for daily comfort and workouts.',
              fabricInfo: '240 GSM Cotton-Poly Loopknit Fleece',
              stitchingDetails: 'Ribbed ankle cuffs, reinforced drawstring waistband & side piping',
              originalPriceInr: 499,
              sellingPriceInr: 159,
              priceCents: 159,
              discountPercent: 68,
              sizes: ['S', 'M', 'L', 'XL', 'XXL'],
              colors: ['Charcoal Black'],
              colorOptions: [
                {
                  name: 'Charcoal Black',
                  hex: '#1F2937',
                  imageUrl: '/src/assets/images/mens_track_pants_1795778834923.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/mens_track_pants_1795778834923.jpg',
                  label: 'Charcoal Black — Tapered Fit View',
                },
              ],
              stockCount: 50,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: 'Starting ₹159',
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/src/assets/images/mens_track_pants_1795778834923.jpg',
            },
            {
              sku: 'AW-M-SR99',
              name: 'Navy Cotton-Poly Casual Shorts',
              slug: 'navy-cotton-poly-casual-shorts-99',
              gender: 'MEN',
              categoryId: findCatId('MEN', 'Shorts'),
              category: 'Shorts',
              description:
                'Breathable knee-length casual lounge and gym shorts with contrast drawstring cord and twin side pockets.',
              fabricInfo: '210 GSM Soft Cotton-Poly Terry',
              stitchingDetails: 'Elasticated drawcord waist, bar-tacked side pockets',
              originalPriceInr: 299,
              sellingPriceInr: 99,
              priceCents: 99,
              discountPercent: 67,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Midnight Navy'],
              colorOptions: [
                {
                  name: 'Midnight Navy',
                  hex: '#1E293B',
                  imageUrl: '/src/assets/images/mens_cotton_shorts_1795778834839.jpg',
                },
              ],
              images: [
                {
                  url: '/src/assets/images/mens_cotton_shorts_1795778834839.jpg',
                  label: 'Midnight Navy — Everyday Shorts View',
                },
              ],
              stockCount: 55,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: 'Starting ₹99',
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: '/src/assets/images/mens_cotton_shorts_1795778834839.jpg',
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

        // 5. Seed Initial Combo Offers
        const [{ comboCount }] = await db
          .select({ comboCount: count() })
          .from(combos);
        if (Number(comboCount) === 0) {
          await db.insert(combos).values([
            {
              name: 'Weekend Zip Polo + Track Pants Combo',
              slug: 'weekend-zip-polo-track-pants-combo',
              description:
                'Pair our bestselling Textured Jacquard Zip Polo with Charcoal Tapered Track Pants at exclusive bundle pricing.',
              imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
              items: [
                { name: 'Textured Jacquard Zip Polo', individualPriceInr: 699 },
                { name: 'Charcoal Tapered Track Pants', individualPriceInr: 159 },
              ],
              individualTotalInr: 858,
              comboPriceInr: 749,
              savingsInr: 109,
              discountPercent: 13,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Dusty Rose + Charcoal', 'Jet Black + Charcoal'],
              stockCount: 20,
              isActive: true,
            },
            {
              name: 'Everyday 3-Piece Starter Pack (Shirt + Tee + Shorts)',
              slug: 'everyday-3-piece-starter-pack',
              description:
                'Complete daily wardrobe bundle featuring our ₹199 Everyday Casual Shirt, ₹99 Quick-Dry T-Shirt, and ₹99 Cotton-Poly Shorts.',
              imageUrl: '/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg',
              items: [
                { name: 'Everyday Striped Cotton Shirt', individualPriceInr: 199 },
                { name: 'Daily Quick-Dry T-Shirt', individualPriceInr: 99 },
                { name: 'Navy Casual Shorts', individualPriceInr: 99 },
              ],
              individualTotalInr: 397,
              comboPriceInr: 349,
              savingsInr: 48,
              discountPercent: 12,
              sizes: ['S', 'M', 'L', 'XL'],
              colors: ['Sky + Sand + Navy', 'Sky + Black + Navy'],
              stockCount: 30,
              isActive: true,
            },
          ]);
        }

        // 6. Seed Initial Website Banners
        const [{ bannerCount }] = await db
          .select({ bannerCount: count() })
          .from(banners);
        if (Number(bannerCount) === 0) {
          await db.insert(banners).values([
            {
              title: 'Quality Fashion. Affordable Prices.',
              subtitle:
                'Architectural zip polos, athletic tees, crisp shirts, track pants & combo drops direct from our Tenkasi flagship store.',
              badgeText: 'Tenkasi Flagship & Online Store',
              ctaLabel: 'Shop Men Collections',
              ctaRoute: '/men',
              imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
              placement: 'HERO',
              sortOrder: 1,
              isActive: true,
            },
            {
              title: 'Bundle & Save With Combo Packs',
              subtitle:
                'Curated shirt, polo, tee & track combos with instant bundle savings — flat ₹49 Tamil Nadu delivery.',
              badgeText: 'Limited Combo Offer',
              ctaLabel: 'Explore Combos',
              ctaRoute: '/combos',
              imageUrl: '/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg',
              placement: 'PROMO',
              sortOrder: 2,
              isActive: true,
            },
          ]);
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

// --- Admin Account & DB Health Helpers ---

export async function checkDatabaseHealth(): Promise<boolean> {
  await db.execute(sql`SELECT 1`);
  return true;
}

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

export async function getAdminById(id: number) {
  const rows = await db
    .select({
      id: adminAccounts.id,
      email: adminAccounts.email,
      displayName: adminAccounts.displayName,
      role: adminAccounts.role,
    })
    .from(adminAccounts)
    .where(eq(adminAccounts.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getPrimaryAdminAccount() {
  const ownerRows = await db
    .select({
      id: adminAccounts.id,
      email: adminAccounts.email,
      displayName: adminAccounts.displayName,
      role: adminAccounts.role,
    })
    .from(adminAccounts)
    .where(eq(adminAccounts.email, PRIMARY_OWNER_EMAIL))
    .limit(1);
  if (ownerRows[0]) return ownerRows[0];

  const rows = await db
    .select({
      id: adminAccounts.id,
      email: adminAccounts.email,
      displayName: adminAccounts.displayName,
      role: adminAccounts.role,
    })
    .from(adminAccounts)
    .orderBy(asc(adminAccounts.id))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertOwnerAdminAccount(params: {
  email: string;
  passwordHash: string;
  displayName: string;
}) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const rows = await db
    .insert(adminAccounts)
    .values({
      email: normalizedEmail,
      passwordHash: params.passwordHash,
      displayName: params.displayName.trim() || 'Affordable Wear Owner',
      role: 'ADMIN',
    })
    .onConflictDoUpdate({
      target: adminAccounts.email,
      set: {
        passwordHash: params.passwordHash,
        displayName: params.displayName.trim() || 'Affordable Wear Owner',
        role: 'ADMIN',
      },
    })
    .returning({
      id: adminAccounts.id,
      email: adminAccounts.email,
      displayName: adminAccounts.displayName,
      role: adminAccounts.role,
    });
  return rows[0];
}

export async function ensureProvisionedOwnerAdmin(params: {
  ownerEmails: string[];
  passwordHash: string | null;
}): Promise<void> {
  if (!params.passwordHash) return;
  const uniqueEmails = Array.from(
    new Set(
      params.ownerEmails
        .map((e) => e.toLowerCase().trim())
        .filter((e) => e.includes('@'))
    )
  );
  for (const email of uniqueEmails) {
    await upsertOwnerAdminAccount({
      email,
      passwordHash: params.passwordHash,
      displayName: 'Affordable Wear Owner',
    });
  }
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
        role: 'ADMIN',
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
  const byUidRows = await db
    .select()
    .from(customers)
    .where(eq(customers.firebaseUid, params.firebaseUid))
    .limit(1);
  const existing = byUidRows[0] ?? (await getCustomerByEmail(normalizedEmail));
  if (existing) {
    const updated = await db
      .update(customers)
      .set({
        firebaseUid: params.firebaseUid,
        email: normalizedEmail,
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
  parentId?: number | null;
  imageUrl?: string;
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
      parentId: params.parentId ?? null,
      imageUrl: params.imageUrl?.trim() || '',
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
    parentId: number | null;
    imageUrl: string;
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
      ...(params.parentId !== undefined ? { parentId: params.parentId } : {}),
      ...(params.imageUrl !== undefined
        ? { imageUrl: params.imageUrl.trim() }
        : {}),
      ...(params.sortOrder !== undefined
        ? { sortOrder: params.sortOrder }
        : {}),
      ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
    })
    .where(eq(categories.id, id))
    .returning();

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
  customerId: number | null;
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

export async function adjustProductStock(id: number, stockCount: number) {
  const safeStock = Math.max(0, Math.round(stockCount));
  const updated = await db
    .update(products)
    .set({ stockCount: safeStock, updatedAt: new Date() })
    .where(eq(products.id, id))
    .returning();
  return updated[0] ?? null;
}

// --- Combos CRUD ---

export async function listCombos(activeOnly = true) {
  await ensureSeededStorefront();
  return activeOnly
    ? await db
        .select()
        .from(combos)
        .where(eq(combos.isActive, true))
        .orderBy(desc(combos.createdAt), desc(combos.id))
    : await db.select().from(combos).orderBy(desc(combos.createdAt), desc(combos.id));
}

export async function createCombo(params: {
  name: string;
  description: string;
  imageUrl: string;
  items: ComboItemSpec[];
  comboPriceInr: number;
  sizes: string[];
  colors: string[];
  stockCount: number;
  isActive?: boolean;
}) {
  const individualTotalInr = params.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.individualPriceInr)),
    0
  );
  const comboPriceInr = Math.max(50, Math.round(params.comboPriceInr));
  const savingsInr = Math.max(0, individualTotalInr - comboPriceInr);
  const discountPercent = computeDiscountPercent(individualTotalInr, comboPriceInr);
  const slug = `${slugifyText(params.name)}-${Date.now().toString(36).slice(-4)}`;

  const inserted = await db
    .insert(combos)
    .values({
      name: params.name.trim(),
      slug,
      description: params.description.trim(),
      imageUrl: params.imageUrl.trim(),
      items: params.items,
      individualTotalInr,
      comboPriceInr,
      savingsInr,
      discountPercent,
      sizes: params.sizes,
      colors: params.colors,
      stockCount: Math.max(0, Math.round(params.stockCount)),
      isActive: params.isActive ?? true,
    })
    .returning();
  return inserted[0];
}

export async function updateCombo(
  id: number,
  params: Partial<{
    name: string;
    description: string;
    imageUrl: string;
    items: ComboItemSpec[];
    comboPriceInr: number;
    sizes: string[];
    colors: string[];
    stockCount: number;
    isActive: boolean;
  }>
) {
  const rows = await db.select().from(combos).where(eq(combos.id, id)).limit(1);
  if (!rows[0]) return null;
  const existing = rows[0];
  const nextItems = params.items ?? existing.items;
  const individualTotalInr = nextItems.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.individualPriceInr)),
    0
  );
  const comboPriceInr = Math.max(
    50,
    Math.round(params.comboPriceInr ?? existing.comboPriceInr)
  );
  const savingsInr = Math.max(0, individualTotalInr - comboPriceInr);
  const discountPercent = computeDiscountPercent(individualTotalInr, comboPriceInr);

  const updated = await db
    .update(combos)
    .set({
      ...(params.name !== undefined ? { name: params.name.trim() } : {}),
      ...(params.description !== undefined
        ? { description: params.description.trim() }
        : {}),
      ...(params.imageUrl !== undefined
        ? { imageUrl: params.imageUrl.trim() }
        : {}),
      items: nextItems,
      individualTotalInr,
      comboPriceInr,
      savingsInr,
      discountPercent,
      ...(params.sizes !== undefined ? { sizes: params.sizes } : {}),
      ...(params.colors !== undefined ? { colors: params.colors } : {}),
      ...(params.stockCount !== undefined
        ? { stockCount: Math.max(0, Math.round(params.stockCount)) }
        : {}),
      ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(combos.id, id))
    .returning();
  return updated[0] ?? null;
}

export async function deleteCombo(id: number) {
  const deleted = await db
    .delete(combos)
    .where(eq(combos.id, id))
    .returning();
  return deleted[0] ?? null;
}

// --- Delivery Rates CRUD ---

export async function listDeliveryRates(activeOnly = false) {
  await ensureSeededStorefront();
  return activeOnly
    ? await db
        .select()
        .from(deliveryRates)
        .where(eq(deliveryRates.isActive, true))
        .orderBy(asc(deliveryRates.chargeInr), asc(deliveryRates.stateName))
    : await db
        .select()
        .from(deliveryRates)
        .orderBy(asc(deliveryRates.chargeInr), asc(deliveryRates.stateName));
}

export async function upsertDeliveryRate(params: {
  stateName: string;
  chargeInr: number;
  isDefaultOther?: boolean;
  isActive?: boolean;
}) {
  const stateName = params.stateName.trim();
  const chargeInr = Math.max(0, Math.round(params.chargeInr));
  const existing = await db
    .select()
    .from(deliveryRates)
    .where(eq(deliveryRates.stateName, stateName))
    .limit(1);
  if (existing[0]) {
    const updated = await db
      .update(deliveryRates)
      .set({
        chargeInr,
        isDefaultOther: params.isDefaultOther ?? existing[0].isDefaultOther,
        isActive: params.isActive ?? existing[0].isActive,
        updatedAt: new Date(),
      })
      .where(eq(deliveryRates.id, existing[0].id))
      .returning();
    return updated[0];
  }
  const inserted = await db
    .insert(deliveryRates)
    .values({
      stateName,
      chargeInr,
      isDefaultOther: Boolean(params.isDefaultOther),
      isActive: params.isActive ?? true,
    })
    .returning();
  return inserted[0];
}

export async function updateDeliveryRateById(
  id: number,
  params: Partial<{ chargeInr: number; isActive: boolean; stateName: string }>
) {
  const updated = await db
    .update(deliveryRates)
    .set({
      ...(params.stateName !== undefined
        ? { stateName: params.stateName.trim() }
        : {}),
      ...(params.chargeInr !== undefined
        ? { chargeInr: Math.max(0, Math.round(params.chargeInr)) }
        : {}),
      ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(deliveryRates.id, id))
    .returning();
  return updated[0] ?? null;
}

export async function deleteDeliveryRate(id: number) {
  const deleted = await db
    .delete(deliveryRates)
    .where(eq(deliveryRates.id, id))
    .returning();
  return deleted[0] ?? null;
}

// --- Website Banners CRUD ---

export async function listBanners(activeOnly = true) {
  await ensureSeededStorefront();
  return activeOnly
    ? await db
        .select()
        .from(banners)
        .where(eq(banners.isActive, true))
        .orderBy(asc(banners.sortOrder), asc(banners.id))
    : await db
        .select()
        .from(banners)
        .orderBy(asc(banners.sortOrder), asc(banners.id));
}

export async function createBanner(params: {
  title: string;
  subtitle?: string;
  badgeText?: string;
  ctaLabel?: string;
  ctaRoute?: string;
  imageUrl: string;
  placement?: 'HERO' | 'PROMO';
  sortOrder?: number;
}) {
  const inserted = await db
    .insert(banners)
    .values({
      title: params.title.trim(),
      subtitle: params.subtitle?.trim() || '',
      badgeText: params.badgeText?.trim() || '',
      ctaLabel: params.ctaLabel?.trim() || 'Shop Now',
      ctaRoute: params.ctaRoute?.trim() || '/collections',
      imageUrl: params.imageUrl.trim(),
      placement: params.placement === 'PROMO' ? 'PROMO' : 'HERO',
      sortOrder: params.sortOrder ?? 10,
      isActive: true,
    })
    .returning();
  return inserted[0];
}

export async function updateBanner(
  id: number,
  params: Partial<{
    title: string;
    subtitle: string;
    badgeText: string;
    ctaLabel: string;
    ctaRoute: string;
    imageUrl: string;
    placement: 'HERO' | 'PROMO';
    sortOrder: number;
    isActive: boolean;
  }>
) {
  const updated = await db
    .update(banners)
    .set({
      ...(params.title !== undefined ? { title: params.title.trim() } : {}),
      ...(params.subtitle !== undefined
        ? { subtitle: params.subtitle.trim() }
        : {}),
      ...(params.badgeText !== undefined
        ? { badgeText: params.badgeText.trim() }
        : {}),
      ...(params.ctaLabel !== undefined
        ? { ctaLabel: params.ctaLabel.trim() }
        : {}),
      ...(params.ctaRoute !== undefined
        ? { ctaRoute: params.ctaRoute.trim() }
        : {}),
      ...(params.imageUrl !== undefined
        ? { imageUrl: params.imageUrl.trim() }
        : {}),
      ...(params.placement !== undefined
        ? { placement: params.placement }
        : {}),
      ...(params.sortOrder !== undefined
        ? { sortOrder: params.sortOrder }
        : {}),
      ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
    })
    .where(eq(banners.id, id))
    .returning();
  return updated[0] ?? null;
}

export async function deleteBanner(id: number) {
  const deleted = await db
    .delete(banners)
    .where(eq(banners.id, id))
    .returning();
  return deleted[0] ?? null;
}

// --- Admin Customers Summary ---

export async function listAdminCustomersWithStats() {
  const [allCustomers, allOrders] = await Promise.all([
    db.select().from(customers).orderBy(desc(customers.createdAt)),
    db.select().from(orders),
  ]);

  const statsMap = new Map<number, { count: number; totalSpent: number }>();
  for (const ord of allOrders) {
    if (!ord.customerId || ord.status === 'Cancelled') continue;
    const prev = statsMap.get(ord.customerId) ?? { count: 0, totalSpent: 0 };
    prev.count += 1;
    prev.totalSpent += ord.totalCents;
    statsMap.set(ord.customerId, prev);
  }

  return allCustomers.map((c) => {
    const stats = statsMap.get(c.id) ?? { count: 0, totalSpent: 0 };
    return {
      id: c.id,
      email: c.email,
      fullName: c.fullName,
      phone: c.phone,
      emailVerified: c.emailVerified,
      ordersCount: stats.count,
      totalSpentInr: stats.totalSpent,
      createdAt: c.createdAt.toISOString(),
    };
  });
}

// --- Coupons & Store Settings ---

export async function getStoreSettings() {
  await ensureSeededStorefront();
  const rows = await db.select().from(storeSettings).limit(1);
  return rows[0];
}

export async function updateStoreSettings(params: {
  announcementText?: string;
  storePhone?: string;
  whatsappNumber?: string;
  businessEmail?: string;
  instagramUrl?: string;
  storeAddress?: string;
  upiId?: string;
  upiPayeeName?: string;
  storeHours?: string;
}) {
  const current = await getStoreSettings();
  const updated = await db
    .update(storeSettings)
    .set({
      ...params,
      codEnabled: false,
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

// --- Orders (UPI-ONLY Online Checkout + Offline Tenkasi Store POS) ---

export async function calculateOrderQuote(params: {
  shippingState: string;
  couponCode?: string;
  items: Array<{
    itemType?: 'PRODUCT' | 'COMBO';
    productId?: number | null;
    comboId?: number | null;
    selectedSize: string;
    selectedColor: string;
    quantity: number;
  }>;
}) {
  const rates = await listDeliveryRates(true);
  const prodIds = Array.from(
    new Set(
      params.items
        .filter((i) => (i.itemType ?? 'PRODUCT') === 'PRODUCT' && i.productId)
        .map((i) => Number(i.productId))
    )
  );
  const comboIds = Array.from(
    new Set(
      params.items
        .filter((i) => i.itemType === 'COMBO' && i.comboId)
        .map((i) => Number(i.comboId))
    )
  );

  const [dbProducts, dbCombos] = await Promise.all([
    prodIds.length > 0
      ? db
          .select()
          .from(products)
          .where(and(inArray(products.id, prodIds), eq(products.isActive, true)))
      : Promise.resolve([]),
    comboIds.length > 0
      ? db
          .select()
          .from(combos)
          .where(and(inArray(combos.id, comboIds), eq(combos.isActive, true)))
      : Promise.resolve([]),
  ]);

  const productMap = new Map(dbProducts.map((p) => [p.id, p]));
  const comboMap = new Map(dbCombos.map((c) => [c.id, c]));

  let mrpTotalInr = 0;
  let sellingSubtotalInr = 0;

  for (const item of params.items) {
    if (item.itemType === 'COMBO' && item.comboId) {
      const combo = comboMap.get(item.comboId);
      if (!combo) {
        throw new Error('ORDER_VALIDATION:Selected combo pack is unavailable.');
      }
      mrpTotalInr += combo.individualTotalInr * item.quantity;
      sellingSubtotalInr += combo.comboPriceInr * item.quantity;
    } else if (item.productId) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new Error('ORDER_VALIDATION:Selected product is unavailable.');
      }
      mrpTotalInr += product.originalPriceInr * item.quantity;
      sellingSubtotalInr += product.sellingPriceInr * item.quantity;
    } else {
      throw new Error('ORDER_VALIDATION:Invalid cart item.');
    }
  }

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
  const deliveryChargeInr = calculateStateDeliveryCharge(
    params.shippingState,
    rates
  );
  const totalInr = afterCoupon + deliveryChargeInr;

  return {
    mrpTotalInr,
    sellingSubtotalInr,
    couponDiscountInr,
    appliedCoupon,
    deliveryChargeInr,
    totalInr,
    productSavingsInr: Math.max(0, mrpTotalInr - sellingSubtotalInr),
  };
}

export async function createCustomerOrder(params: {
  customerId: number | null;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingDistrict: string;
  shippingState: string;
  shippingPostalCode: string;
  phone: string;
  paymentMethod: 'UPI';
  paymentRef: string;
  paymentScreenshotUrl: string;
  expectedTotalInr?: number;
  couponCode?: string;
  items: Array<{
    itemType?: 'PRODUCT' | 'COMBO';
    productId?: number | null;
    comboId?: number | null;
    selectedSize: string;
    selectedColor: string;
    quantity: number;
  }>;
}) {
  if (params.paymentMethod !== 'UPI') {
    throw new Error(
      'ORDER_VALIDATION:Only verified UPI payments are accepted for online orders.'
    );
  }

  const screenshotValidation = validatePaymentScreenshot(
    params.paymentScreenshotUrl
  );
  if (!screenshotValidation.valid) {
    throw new Error(`ORDER_VALIDATION:${screenshotValidation.error}`);
  }

  const trimmedRef = params.paymentRef ? params.paymentRef.trim() : '';
  let resolvedPaymentRef = 'SCREENSHOT-ATTACHED';
  if (trimmedRef) {
    const utrValidation = validateUpiTransactionRef(trimmedRef);
    if (!utrValidation.valid) {
      throw new Error(`ORDER_VALIDATION:${utrValidation.error}`);
    }
    resolvedPaymentRef = utrValidation.normalized;
  }

  const activeRates = await listDeliveryRates(true);

  return await db.transaction(async (tx) => {
    const prodIds = Array.from(
      new Set(
        params.items
          .filter((i) => (i.itemType ?? 'PRODUCT') === 'PRODUCT' && i.productId)
          .map((i) => Number(i.productId))
      )
    );
    const comboIds = Array.from(
      new Set(
        params.items
          .filter((i) => i.itemType === 'COMBO' && i.comboId)
          .map((i) => Number(i.comboId))
      )
    );

    const [dbProducts, dbCombos] = await Promise.all([
      prodIds.length > 0
        ? tx
            .select()
            .from(products)
            .where(and(inArray(products.id, prodIds), eq(products.isActive, true)))
        : Promise.resolve([]),
      comboIds.length > 0
        ? tx
            .select()
            .from(combos)
            .where(and(inArray(combos.id, comboIds), eq(combos.isActive, true)))
        : Promise.resolve([]),
    ]);

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    const comboMap = new Map(dbCombos.map((c) => [c.id, c]));

    const qtyByProduct = new Map<number, number>();
    const qtyByCombo = new Map<number, number>();
    for (const item of params.items) {
      if (item.itemType === 'COMBO' && item.comboId) {
        qtyByCombo.set(
          item.comboId,
          (qtyByCombo.get(item.comboId) ?? 0) + item.quantity
        );
      } else if (item.productId) {
        qtyByProduct.set(
          item.productId,
          (qtyByProduct.get(item.productId) ?? 0) + item.quantity
        );
      }
    }

    let mrpTotalInr = 0;
    let sellingSubtotalInr = 0;
    const preparedItems: Array<{
      productId: number | null;
      comboId: number | null;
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
      if (reqItem.itemType === 'COMBO' && reqItem.comboId) {
        const combo = comboMap.get(reqItem.comboId);
        if (!combo) {
          throw new Error('ORDER_VALIDATION:Selected combo pack is unavailable.');
        }
        const needed = qtyByCombo.get(combo.id) ?? 0;
        if (combo.stockCount < needed) {
          throw new Error(
            combo.stockCount === 0
              ? `ORDER_VALIDATION:${combo.name} is Out of Stock.`
              : `ORDER_VALIDATION:Only ${combo.stockCount} left in stock for ${combo.name}.`
          );
        }

        mrpTotalInr += combo.individualTotalInr * reqItem.quantity;
        const lineTotal = combo.comboPriceInr * reqItem.quantity;
        sellingSubtotalInr += lineTotal;

        preparedItems.push({
          productId: null,
          comboId: combo.id,
          productName: `[COMBO] ${combo.name}`,
          productImageUrl: combo.imageUrl,
          selectedSize: reqItem.selectedSize,
          selectedColor: reqItem.selectedColor,
          quantity: reqItem.quantity,
          unitPriceCents: combo.comboPriceInr,
          discountPercent: combo.discountPercent,
          lineTotalCents: lineTotal,
        });
      } else if (reqItem.productId) {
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
          comboId: null,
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
    }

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
    const deliveryChargeInr = calculateStateDeliveryCharge(
      params.shippingState,
      activeRates
    );
    const totalInr = afterCoupon + deliveryChargeInr;
    const productSavingsInr = Math.max(0, mrpTotalInr - sellingSubtotalInr);

    if (
      params.expectedTotalInr !== undefined &&
      Math.round(params.expectedTotalInr) !== totalInr
    ) {
      throw new Error(
        `ORDER_VALIDATION:UPI payment amount mismatch. Expected ₹${totalInr} including ₹${deliveryChargeInr} delivery for ${params.shippingState}.`
      );
    }

    // Atomic inventory deduction for products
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

    // Atomic inventory deduction for combos
    for (const [cmbId, qty] of qtyByCombo.entries()) {
      const updated = await tx
        .update(combos)
        .set({
          stockCount: sql`${combos.stockCount} - ${qty}`,
          updatedAt: new Date(),
        })
        .where(and(eq(combos.id, cmbId), sql`${combos.stockCount} >= ${qty}`))
        .returning();
      if (updated.length === 0) {
        throw new Error(
          'ORDER_VALIDATION:Combo stock changed during checkout. Please review your cart.'
        );
      }
    }

    const orderNumber = `AW-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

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
        shippingDistrict: params.shippingDistrict,
        shippingState: params.shippingState,
        shippingPostalCode: params.shippingPostalCode,
        phone: params.phone,
        paymentMethod: 'UPI',
        paymentStatus: 'Payment Confirmed',
        paymentRef: encodePaymentProofField(
          resolvedPaymentRef,
          screenshotValidation.normalized
        ),
        couponCode: appliedCoupon,
        status: 'Order Placed',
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

    return hydrateOrderProof({ ...createdOrder, items: insertedItems });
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
        shippingAddress: '4/36, South St, Kuthukalvalasai (In-Store Purchase)',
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
  return customerOrders.map((o) =>
    hydrateOrderProof({ ...o, items: map.get(o.id) ?? [] })
  );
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
  return hydrateOrderProof({ ...rows[0], items });
}

export async function findOrderForTracking(orderCode: string) {
  const normalized = orderCode.trim().toUpperCase();
  if (!normalized) return null;
  const rows = await db
    .select()
    .from(orders)
    .where(sql`upper(${orders.orderNumber}) = ${normalized}`)
    .limit(1);
  if (!rows[0]) return null;
  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, rows[0].id));
  return hydrateOrderProof({ ...rows[0], items });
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
  return hydrateOrderProof({ ...updated[0], items: order.items });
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
  return allOrders.map((o) =>
    hydrateOrderProof({ ...o, items: map.get(o.id) ?? [] })
  );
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
  return hydrateOrderProof({ ...updated[0], items });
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
