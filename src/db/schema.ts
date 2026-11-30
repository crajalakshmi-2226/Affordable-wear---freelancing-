import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface ProductColorOption {
  name: string;
  hex: string;
  imageUrl?: string;
}

export interface ProductImageItem {
  url: string;
  label: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  fullName?: string;
  recipientName?: string;
  phone: string;
  addressLine: string;
  city: string;
  district?: string;
  state?: string;
  postalCode: string;
}

export interface ComboItemSpec {
  productId?: number | null;
  name: string;
  individualPriceInr: number;
}

// Isolated shop owner administrator accounts — never accessible to customer sessions
export const adminAccounts = pgTable('admin_accounts', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').default('ADMIN').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Customer accounts — shopping-only role with profile & saved addresses
export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone').default('').notNull(),
  savedAddresses: jsonb('saved_addresses')
    .$type<SavedAddress[]>()
    .default([])
    .notNull(),
  passwordHash: text('password_hash'),
  firebaseUid: text('firebase_uid').unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  verificationTokenHash: text('verification_token_hash'),
  verificationExpiresAt: timestamp('verification_expires_at'),
  role: text('role').default('customer').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Owner-managed dynamic categories & subcategories (MEN / UNISEX)
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  gender: text('gender').notNull(), // 'MEN' | 'UNISEX'
  parentId: integer('parent_id'),
  imageUrl: text('image_url').default('').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Dynamic fashion products catalog
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  gender: text('gender').notNull(), // 'MEN' | 'UNISEX'
  categoryId: integer('category_id').references(() => categories.id, {
    onDelete: 'set null',
  }),
  category: text('category').notNull(),
  description: text('description').notNull(),
  fabricInfo: text('fabric_info').default('').notNull(),
  stitchingDetails: text('stitching_details').default('').notNull(),
  priceCents: integer('price_cents').notNull(),
  sellingPriceInr: integer('selling_price_inr').notNull(),
  originalPriceInr: integer('original_price_inr').notNull(),
  discountPercent: integer('discount_percent').default(0).notNull(),
  sizes: jsonb('sizes').$type<string[]>().notNull(),
  colors: jsonb('colors').$type<string[]>().notNull(),
  colorOptions: jsonb('color_options')
    .$type<ProductColorOption[]>()
    .default([])
    .notNull(),
  images: jsonb('images').$type<ProductImageItem[]>().default([]).notNull(),
  stockCount: integer('stock_count').default(0).notNull(),
  isNewArrival: boolean('is_new_arrival').default(true).notNull(),
  isBestSeller: boolean('is_best_seller').default(false).notNull(),
  isTrending: boolean('is_trending').default(false).notNull(),
  isTodaysOffer: boolean('is_todays_offer').default(false).notNull(),
  isBestDeal: boolean('is_best_deal').default(false).notNull(),
  isSpecialDiscount: boolean('is_special_discount').default(false).notNull(),
  offerLabel: text('offer_label').default('').notNull(),
  offerExpiresAt: timestamp('offer_expires_at'),
  isActive: boolean('is_active').default(true).notNull(),
  imageUrl: text('image_url').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Owner-managed Combo Offers (Bundled multi-item packs)
export const combos = pgTable('combos', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  imageUrl: text('image_url').notNull(),
  items: jsonb('items').$type<ComboItemSpec[]>().default([]).notNull(),
  individualTotalInr: integer('individual_total_inr').notNull(),
  comboPriceInr: integer('combo_price_inr').notNull(),
  savingsInr: integer('savings_inr').default(0).notNull(),
  discountPercent: integer('discount_percent').default(0).notNull(),
  sizes: jsonb('sizes').$type<string[]>().default([]).notNull(),
  colors: jsonb('colors').$type<string[]>().default([]).notNull(),
  stockCount: integer('stock_count').default(10).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// State-based flat delivery charge matrix (Tamil Nadu = ₹49, Other states = ₹80)
export const deliveryRates = pgTable('delivery_rates', {
  id: serial('id').primaryKey(),
  stateName: text('state_name').notNull().unique(),
  chargeInr: integer('charge_inr').notNull(),
  isDefaultOther: boolean('is_default_other').default(false).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Website promotional & hero banners managed from Admin Dashboard
export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').default('').notNull(),
  badgeText: text('badge_text').default('').notNull(),
  ctaLabel: text('cta_label').default('Shop Now').notNull(),
  ctaRoute: text('cta_route').default('/collections').notNull(),
  imageUrl: text('image_url').notNull(),
  placement: text('placement').default('HERO').notNull(), // 'HERO' | 'PROMO'
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Verified customer product reviews
export const productReviews = pgTable('product_reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  authorName: text('author_name').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Owner-managed discount coupons
export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  discountPercent: integer('discount_percent').notNull(),
  minOrderInr: integer('min_order_inr').default(0).notNull(),
  description: text('description').default('').notNull(),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Dynamic promotional banner, UPI payment merchant details & physical store configuration
export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  announcementText: text('announcement_text').notNull(),
  codEnabled: boolean('cod_enabled').default(false).notNull(),
  freeShippingThresholdInr: integer('free_shipping_threshold_inr')
    .default(999999)
    .notNull(),
  deliveryChargeInr: integer('delivery_charge_inr').default(80).notNull(),
  storePhone: text('store_phone').default('+91 63694 53634').notNull(),
  whatsappNumber: text('whatsapp_number').default('916369453634').notNull(),
  businessEmail: text('business_email').default('awtenkasi@gmail.com').notNull(),
  instagramUrl: text('instagram_url')
    .default('https://www.instagram.com/affordable_wear.s/')
    .notNull(),
  storeAddress: text('store_address')
    .default('Affordable Wears, 4/36, South St, Kuthukalvalasai, Tenkasi, Tamil Nadu 627803')
    .notNull(),
  upiId: text('upi_id').default('awtenkasi@okicici').notNull(),
  upiPayeeName: text('upi_payee_name').default('Affordable Wear').notNull(),
  storeHours: text('store_hours')
    .default('Mon – Sun: 9:30 AM – 9:30 PM')
    .notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Customer wishlist
export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('wishlist_customer_product_idx').on(
      table.customerId,
      table.productId
    ),
  ]
);

// Online customer orders (UPI ONLY) + Offline Tenkasi store sales
export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  channel: text('channel').default('ONLINE').notNull(), // 'ONLINE' | 'OFFLINE'
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  customerEmail: text('customer_email').notNull(),
  customerName: text('customer_name').notNull(),
  shippingAddress: text('shipping_address').notNull(),
  shippingCity: text('shipping_city').notNull(),
  shippingDistrict: text('shipping_district').default('').notNull(),
  shippingState: text('shipping_state').default('Tamil Nadu').notNull(),
  shippingPostalCode: text('shipping_postal_code').notNull(),
  phone: text('phone').notNull(),
  paymentMethod: text('payment_method').default('UPI').notNull(),
  paymentStatus: text('payment_status').default('Payment Confirmed').notNull(),
  paymentRef: text('payment_ref').default('').notNull(),
  couponCode: text('coupon_code').default('').notNull(),
  status: text('status').default('Order Placed').notNull(),
  returnReason: text('return_reason').default('').notNull(),
  subtotalCents: integer('subtotal_cents').notNull(),
  discountTotalCents: integer('discount_total_cents').default(0).notNull(),
  couponDiscountInr: integer('coupon_discount_inr').default(0).notNull(),
  deliveryChargeInr: integer('delivery_charge_inr').default(49).notNull(),
  totalCents: integer('total_cents').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id').references(() => products.id, {
    onDelete: 'set null',
  }),
  comboId: integer('combo_id').references(() => combos.id, {
    onDelete: 'set null',
  }),
  productName: text('product_name').notNull(),
  productImageUrl: text('product_image_url').notNull(),
  selectedSize: text('selected_size').notNull(),
  selectedColor: text('selected_color').notNull(),
  quantity: integer('quantity').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  discountPercent: integer('discount_percent').default(0).notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  categoryRef: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  reviews: many(productReviews),
  wishlistItems: many(wishlistItems),
  orderItems: many(orderItems),
}));

export const productReviewsRelations = relations(productReviews, ({ one }) => ({
  product: one(products, {
    fields: [productReviews.productId],
    references: [products.id],
  }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
  wishlistItems: many(wishlistItems),
}));

export const wishlistItemsRelations = relations(wishlistItems, ({ one }) => ({
  customer: one(customers, {
    fields: [wishlistItems.customerId],
    references: [customers.id],
  }),
  product: one(products, {
    fields: [wishlistItems.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
  combo: one(combos, {
    fields: [orderItems.comboId],
    references: [combos.id],
  }),
}));
