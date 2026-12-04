var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/serverApp.ts
import "dotenv/config";
import crypto2 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
import express from "express";

// src/lib/authCrypto.ts
import crypto from "node:crypto";
var EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");
function getSigningSecret() {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const stableSeed = process.env.DATABASE_URL?.trim() || process.env.ADMIN_PASSWORD?.trim() || process.env.FIREBASE_PROJECT_ID?.trim() || "";
  if (stableSeed) {
    return crypto.createHmac("sha256", "affordable-wear-session-key-v1").update(stableSeed).digest("hex");
  }
  return EPHEMERAL_FALLBACK_SECRET;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(keyHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function timingSafeStringEqual(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
function normalizeEnvEmail(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw.trim().replace(/^["']+|["']+$/g, "").trim().toLowerCase();
}
function isAuthorizedOwnerEmail(candidateEmail, authorizedEmail) {
  const candidate = normalizeEnvEmail(candidateEmail);
  const authorized = normalizeEnvEmail(authorizedEmail);
  if (!candidate || !authorized) return false;
  return timingSafeStringEqual(candidate, authorized);
}
function createEmailVerificationToken() {
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1e3);
  return { rawToken, tokenHash, expiresAt };
}
function hashVerificationToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}
var ROLE_DOMAIN_PREFIX = {
  admin: "mv_admin_v1",
  customer: "mv_customer_v1"
};
function signSessionToken(claims, ttlSeconds = 60 * 60 * 12) {
  const fullClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1e3) + ttlSeconds
  };
  const prefix = ROLE_DOMAIN_PREFIX[fullClaims.role];
  const encodedPayload = Buffer.from(JSON.stringify(fullClaims), "utf8").toString(
    "base64url"
  );
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(`${prefix}.${encodedPayload}`).digest("base64url");
  return `${prefix}.${encodedPayload}.${sig}`;
}
function verifySessionToken(token, expectedRole) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [prefix, encodedPayload, sig] = parts;
  const expectedPrefix = ROLE_DOMAIN_PREFIX[expectedRole];
  if (prefix !== expectedPrefix || !encodedPayload || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", getSigningSecret()).update(`${prefix}.${encodedPayload}`).digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
    if (decoded.role !== expectedRole) return null;
    if (typeof decoded.exp !== "number" || decoded.exp < Math.floor(Date.now() / 1e3)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

// src/lib/firebase-admin.ts
import fs from "node:fs";
import path from "node:path";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
function resolveFirebaseProjectId() {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), "firebase-applet-config.json"),
      "utf8"
    );
    const parsed = JSON.parse(raw);
    if (parsed?.projectId) return parsed.projectId;
  } catch {
  }
  return "affordable-wear";
}
var adminApp = getApps().length ? getApp() : initializeApp({
  projectId: resolveFirebaseProjectId()
});
var adminAuth = getAuth(adminApp);

// src/lib/commerce.ts
var PRIMARY_ORDER_STATUSES = [
  "Order Placed",
  "Payment Confirmed",
  "Processing",
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
  "Return Requested",
  "Exchange Requested",
  "Returned"
];
var ORDER_STATUSES = [
  ...PRIMARY_ORDER_STATUSES,
  "Pending",
  "Confirmed",
  "Packed"
];
var GENDERS = ["MEN", "UNISEX"];
var PRIMARY_OWNER_EMAIL = "awtenkasi@gmail.com";
var OFFICIAL_UPI_SCANNER_URL = "/assets/aistudio/IMG-20261202-WA0001_37dcdf59.jpg";
var OFFICIAL_UPI_PAYEE_NAME = "DHANASEKARAN";
function isAllowedCorsOrigin(origin, allowedOriginsEnv = "", appUrlEnv = "") {
  const trimmed = origin.trim();
  if (!trimmed || trimmed === "*") return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }
  if (parsed.origin !== trimmed) {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") {
    return true;
  }
  if (parsed.protocol === "https:" && (host.endsWith(".vercel.app") || host.endsWith(".run.app"))) {
    return true;
  }
  const extraOrigins = [];
  if (appUrlEnv.trim()) {
    try {
      extraOrigins.push(new URL(appUrlEnv.trim()).origin);
    } catch {
    }
  }
  if (allowedOriginsEnv.trim()) {
    for (const candidate of allowedOriginsEnv.split(",")) {
      const cleaned = candidate.trim();
      if (!cleaned || cleaned === "*") continue;
      try {
        extraOrigins.push(new URL(cleaned).origin);
      } catch {
      }
    }
  }
  return extraOrigins.includes(parsed.origin);
}
function computeDiscountPercent(originalPriceInr, sellingPriceInr) {
  if (originalPriceInr <= 0 || sellingPriceInr >= originalPriceInr) {
    return 0;
  }
  return Math.round(
    (originalPriceInr - sellingPriceInr) / originalPriceInr * 100
  );
}
function calculateStateDeliveryCharge(stateName, configuredRates = []) {
  const normalized = stateName.trim().toLowerCase();
  if (!normalized) {
    return 49;
  }
  const activeRates = configuredRates.filter((r) => r.isActive);
  const exactMatch = activeRates.find(
    (r) => r.stateName.trim().toLowerCase() === normalized
  );
  if (exactMatch) {
    return Math.max(0, Math.round(exactMatch.chargeInr));
  }
  if (normalized === "tamil nadu" || normalized === "tn") {
    return 49;
  }
  const defaultOther = activeRates.find((r) => r.isDefaultOther);
  if (defaultOther) {
    return Math.max(0, Math.round(defaultOther.chargeInr));
  }
  return 80;
}
function validateUpiTransactionRef(ref) {
  const cleaned = ref.trim().toUpperCase().replace(/[\s:-]+/g, "");
  if (!cleaned) {
    return {
      valid: false,
      normalized: cleaned,
      error: "Enter your 12-digit UPI UTR / Transaction Reference ID."
    };
  }
  if (!/^[A-Z0-9]{10,35}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error: "UPI UTR / Transaction Reference must be 10 to 35 alphanumeric characters (for example a 12-digit UTR number)."
    };
  }
  return { valid: true, normalized: cleaned };
}
function slugifyText(text2) {
  return text2.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "item";
}
function isValidImageUrl(url) {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(
    trimmed
  ) && trimmed.length <= 45e5) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function validatePaymentScreenshot(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) {
    return {
      valid: false,
      normalized: "",
      error: "Please attach your UPI payment screenshot before confirming your order."
    };
  }
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]{20,}$/i.test(
    trimmed
  )) {
    if (trimmed.length > 45e5) {
      return {
        valid: false,
        normalized: "",
        error: "Payment screenshot file is too large. Please upload an image under 3 MB."
      };
    }
    return { valid: true, normalized: trimmed };
  }
  if ((trimmed.startsWith("/uploads/") || trimmed.startsWith("/assets/")) && !trimmed.includes("..") && !/[<>"'\s]/.test(trimmed)) {
    return { valid: true, normalized: trimmed };
  }
  return {
    valid: false,
    normalized: "",
    error: "Invalid payment screenshot format. Please attach a valid PNG, JPG, or WebP payment screenshot."
  };
}
function validateEmailFormat(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
function validatePasswordStrength(password) {
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include both letters and numbers.";
  }
  return null;
}
function isValidOrderStatus(status) {
  return ORDER_STATUSES.includes(status);
}
function normalizeOrderTrackingCode(input) {
  const cleaned = input.trim().replace(/^#+/, "").toUpperCase().replace(/\s+/g, "");
  if (!cleaned) {
    return {
      valid: false,
      normalized: "",
      error: "Enter your Order ID (for example AW-2026-123456)."
    };
  }
  if (!/^[A-Z0-9-]{4,40}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error: "Order ID should only include letters, numbers, and hyphens (e.g. AW-2026-123456)."
    };
  }
  return { valid: true, normalized: cleaned };
}
function isValidGender(gender) {
  return GENDERS.includes(gender);
}
function validateProductPayload(input) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 2 || name.length > 150) {
    return { valid: false, error: "Product name must be 2 to 150 characters." };
  }
  const genderRaw = typeof input.gender === "string" ? input.gender.trim().toUpperCase() : "";
  if (!isValidGender(genderRaw)) {
    return { valid: false, error: "Select MEN or UNISEX." };
  }
  const category = typeof input.category === "string" ? input.category.trim() : "";
  if (!category) {
    return { valid: false, error: "Category is required." };
  }
  const categoryId = input.categoryId !== null && input.categoryId !== void 0 && Number.isInteger(Number(input.categoryId)) ? Number(input.categoryId) : null;
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length < 8) {
    return {
      valid: false,
      error: "Product description must be at least 8 characters."
    };
  }
  const originalPriceInr = Math.round(Number(input.originalPriceInr));
  const sellingPriceInr = Math.round(Number(input.sellingPriceInr));
  if (!Number.isFinite(originalPriceInr) || originalPriceInr < 50) {
    return { valid: false, error: "Original price must be at least \u20B950." };
  }
  if (!Number.isFinite(sellingPriceInr) || sellingPriceInr < 50 || sellingPriceInr > originalPriceInr) {
    return {
      valid: false,
      error: "Selling price must be between \u20B950 and the Original MRP."
    };
  }
  const discountPercent = computeDiscountPercent(
    originalPriceInr,
    sellingPriceInr
  );
  const sizes = Array.isArray(input.sizes) ? input.sizes.map((s) => typeof s === "string" ? s.trim() : "").filter(Boolean) : [];
  if (sizes.length === 0) {
    return { valid: false, error: "Select at least one size." };
  }
  const colorOptions = Array.isArray(input.colorOptions) ? input.colorOptions.filter((c) => c && typeof c.name === "string" && c.name.trim()).map((c) => ({
    name: String(c.name).trim(),
    hex: typeof c.hex === "string" && c.hex.trim() ? c.hex.trim() : "#18181B",
    imageUrl: typeof c.imageUrl === "string" && isValidImageUrl(c.imageUrl) ? c.imageUrl.trim() : void 0
  })) : [];
  const colorsFromArray = Array.isArray(input.colors) ? input.colors.map((c) => typeof c === "string" ? c.trim() : "").filter(Boolean) : [];
  const colors = Array.from(
    /* @__PURE__ */ new Set([
      ...colorsFromArray,
      ...colorOptions.map((c) => c.name)
    ])
  );
  if (colors.length === 0) {
    return { valid: false, error: "Specify at least one colour." };
  }
  const images = Array.isArray(input.images) ? input.images.filter(
    (img) => img && typeof img.url === "string" && isValidImageUrl(img.url)
  ).map((img, i) => ({
    url: String(img.url).trim(),
    label: typeof img.label === "string" && img.label.trim() ? img.label.trim() : `View ${i + 1}`
  })) : [];
  const primaryUrl = typeof input.imageUrl === "string" && isValidImageUrl(input.imageUrl) ? input.imageUrl.trim() : images[0]?.url || "";
  if (!primaryUrl) {
    return {
      valid: false,
      error: "Upload or select at least one valid product image."
    };
  }
  if (images.length === 0) {
    images.push({ url: primaryUrl, label: "Front Model View" });
  }
  const stockCount = Number(input.stockCount);
  if (!Number.isInteger(stockCount) || stockCount < 0) {
    return {
      valid: false,
      error: "Stock count must be a non-negative whole number."
    };
  }
  let offerExpiresAt = null;
  if (input.offerExpiresAt) {
    const parsed = new Date(String(input.offerExpiresAt));
    if (!Number.isNaN(parsed.getTime())) {
      offerExpiresAt = parsed;
    }
  }
  const skuRaw = typeof input.sku === "string" && input.sku.trim() ? input.sku.trim().toUpperCase() : `AW-${genderRaw.charAt(0)}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  return {
    valid: true,
    data: {
      sku: skuRaw,
      name,
      gender: genderRaw,
      categoryId,
      category,
      description,
      fabricInfo: typeof input.fabricInfo === "string" ? input.fabricInfo.trim() : "",
      stitchingDetails: typeof input.stitchingDetails === "string" ? input.stitchingDetails.trim() : "",
      originalPriceInr,
      sellingPriceInr,
      discountPercent,
      sizes: Array.from(new Set(sizes)),
      colors,
      colorOptions: colorOptions.length > 0 ? colorOptions : colors.map((c) => ({ name: c, hex: "#18181B" })),
      images,
      stockCount,
      isNewArrival: Boolean(input.isNewArrival),
      isBestSeller: Boolean(input.isBestSeller),
      isTrending: Boolean(input.isTrending),
      isTodaysOffer: Boolean(input.isTodaysOffer),
      isBestDeal: Boolean(input.isBestDeal),
      isSpecialDiscount: Boolean(input.isSpecialDiscount),
      offerLabel: typeof input.offerLabel === "string" ? input.offerLabel.trim() : "",
      offerExpiresAt,
      isActive: input.isActive === void 0 ? true : Boolean(input.isActive),
      imageUrl: primaryUrl
    }
  };
}

// src/db/repository.ts
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  adminAccounts: () => adminAccounts,
  banners: () => banners,
  categories: () => categories,
  categoriesRelations: () => categoriesRelations,
  combos: () => combos,
  coupons: () => coupons,
  customers: () => customers,
  customersRelations: () => customersRelations,
  deliveryRates: () => deliveryRates,
  orderItems: () => orderItems,
  orderItemsRelations: () => orderItemsRelations,
  orders: () => orders,
  ordersRelations: () => ordersRelations,
  productReviews: () => productReviews,
  productReviewsRelations: () => productReviewsRelations,
  products: () => products,
  productsRelations: () => productsRelations,
  storeSettings: () => storeSettings,
  wishlistItems: () => wishlistItems,
  wishlistItemsRelations: () => wishlistItemsRelations
});
import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var adminAccounts = pgTable("admin_accounts", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").default("ADMIN").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  phone: text("phone").default("").notNull(),
  savedAddresses: jsonb("saved_addresses").$type().default([]).notNull(),
  passwordHash: text("password_hash"),
  firebaseUid: text("firebase_uid").unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  verificationTokenHash: text("verification_token_hash"),
  verificationExpiresAt: timestamp("verification_expires_at"),
  role: text("role").default("customer").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  gender: text("gender").notNull(),
  // 'MEN' | 'UNISEX'
  parentId: integer("parent_id"),
  imageUrl: text("image_url").default("").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var products = pgTable("products", {
  id: serial("id").primaryKey(),
  sku: text("sku").notNull().unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  gender: text("gender").notNull(),
  // 'MEN' | 'UNISEX'
  categoryId: integer("category_id").references(() => categories.id, {
    onDelete: "set null"
  }),
  category: text("category").notNull(),
  description: text("description").notNull(),
  fabricInfo: text("fabric_info").default("").notNull(),
  stitchingDetails: text("stitching_details").default("").notNull(),
  priceCents: integer("price_cents").notNull(),
  sellingPriceInr: integer("selling_price_inr").notNull(),
  originalPriceInr: integer("original_price_inr").notNull(),
  discountPercent: integer("discount_percent").default(0).notNull(),
  sizes: jsonb("sizes").$type().notNull(),
  colors: jsonb("colors").$type().notNull(),
  colorOptions: jsonb("color_options").$type().default([]).notNull(),
  images: jsonb("images").$type().default([]).notNull(),
  stockCount: integer("stock_count").default(0).notNull(),
  isNewArrival: boolean("is_new_arrival").default(true).notNull(),
  isBestSeller: boolean("is_best_seller").default(false).notNull(),
  isTrending: boolean("is_trending").default(false).notNull(),
  isTodaysOffer: boolean("is_todays_offer").default(false).notNull(),
  isBestDeal: boolean("is_best_deal").default(false).notNull(),
  isSpecialDiscount: boolean("is_special_discount").default(false).notNull(),
  offerLabel: text("offer_label").default("").notNull(),
  offerExpiresAt: timestamp("offer_expires_at"),
  isActive: boolean("is_active").default(true).notNull(),
  imageUrl: text("image_url").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var combos = pgTable("combos", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull(),
  imageUrl: text("image_url").notNull(),
  items: jsonb("items").$type().default([]).notNull(),
  individualTotalInr: integer("individual_total_inr").notNull(),
  comboPriceInr: integer("combo_price_inr").notNull(),
  savingsInr: integer("savings_inr").default(0).notNull(),
  discountPercent: integer("discount_percent").default(0).notNull(),
  sizes: jsonb("sizes").$type().default([]).notNull(),
  colors: jsonb("colors").$type().default([]).notNull(),
  stockCount: integer("stock_count").default(10).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var deliveryRates = pgTable("delivery_rates", {
  id: serial("id").primaryKey(),
  stateName: text("state_name").notNull().unique(),
  chargeInr: integer("charge_inr").notNull(),
  isDefaultOther: boolean("is_default_other").default(false).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var banners = pgTable("banners", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  subtitle: text("subtitle").default("").notNull(),
  badgeText: text("badge_text").default("").notNull(),
  ctaLabel: text("cta_label").default("Shop Now").notNull(),
  ctaRoute: text("cta_route").default("/collections").notNull(),
  imageUrl: text("image_url").notNull(),
  placement: text("placement").default("HERO").notNull(),
  // 'HERO' | 'PROMO'
  sortOrder: integer("sort_order").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var productReviews = pgTable("product_reviews", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
  customerId: integer("customer_id").references(() => customers.id, {
    onDelete: "set null"
  }),
  authorName: text("author_name").notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var coupons = pgTable("coupons", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  discountPercent: integer("discount_percent").notNull(),
  minOrderInr: integer("min_order_inr").default(0).notNull(),
  description: text("description").default("").notNull(),
  expiresAt: timestamp("expires_at"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var storeSettings = pgTable("store_settings", {
  id: serial("id").primaryKey(),
  announcementText: text("announcement_text").notNull(),
  codEnabled: boolean("cod_enabled").default(false).notNull(),
  freeShippingThresholdInr: integer("free_shipping_threshold_inr").default(999999).notNull(),
  deliveryChargeInr: integer("delivery_charge_inr").default(80).notNull(),
  storePhone: text("store_phone").default("+91 63694 53634").notNull(),
  whatsappNumber: text("whatsapp_number").default("916369453634").notNull(),
  businessEmail: text("business_email").default("awtenkasi@gmail.com").notNull(),
  instagramUrl: text("instagram_url").default("https://www.instagram.com/affordable_wear.s/").notNull(),
  storeAddress: text("store_address").default("Affordable Wears, 4/36, South St, Kuthukalvalasai, Tenkasi, Tamil Nadu 627803").notNull(),
  upiId: text("upi_id").default("awtenkasi@okicici").notNull(),
  upiPayeeName: text("upi_payee_name").default("Affordable Wear").notNull(),
  storeHours: text("store_hours").default("Mon \u2013 Sun: 9:30 AM \u2013 9:30 PM").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var wishlistItems = pgTable(
  "wishlist_items",
  {
    id: serial("id").primaryKey(),
    customerId: integer("customer_id").references(() => customers.id, { onDelete: "cascade" }).notNull(),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("wishlist_customer_product_idx").on(
      table.customerId,
      table.productId
    )
  ]
);
var orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: text("order_number").notNull().unique(),
  channel: text("channel").default("ONLINE").notNull(),
  // 'ONLINE' | 'OFFLINE'
  customerId: integer("customer_id").references(() => customers.id, {
    onDelete: "set null"
  }),
  customerEmail: text("customer_email").notNull(),
  customerName: text("customer_name").notNull(),
  shippingAddress: text("shipping_address").notNull(),
  shippingCity: text("shipping_city").notNull(),
  shippingDistrict: text("shipping_district").default("").notNull(),
  shippingState: text("shipping_state").default("Tamil Nadu").notNull(),
  shippingPostalCode: text("shipping_postal_code").notNull(),
  phone: text("phone").notNull(),
  paymentMethod: text("payment_method").default("UPI").notNull(),
  paymentStatus: text("payment_status").default("Payment Confirmed").notNull(),
  paymentRef: text("payment_ref").default("").notNull(),
  paymentScreenshotUrl: text("payment_screenshot_url").default("").notNull(),
  couponCode: text("coupon_code").default("").notNull(),
  status: text("status").default("Order Placed").notNull(),
  returnReason: text("return_reason").default("").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  discountTotalCents: integer("discount_total_cents").default(0).notNull(),
  couponDiscountInr: integer("coupon_discount_inr").default(0).notNull(),
  deliveryChargeInr: integer("delivery_charge_inr").default(49).notNull(),
  totalCents: integer("total_cents").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
  productId: integer("product_id").references(() => products.id, {
    onDelete: "set null"
  }),
  comboId: integer("combo_id").references(() => combos.id, {
    onDelete: "set null"
  }),
  productName: text("product_name").notNull(),
  productImageUrl: text("product_image_url").notNull(),
  selectedSize: text("selected_size").notNull(),
  selectedColor: text("selected_color").notNull(),
  quantity: integer("quantity").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
  discountPercent: integer("discount_percent").default(0).notNull(),
  lineTotalCents: integer("line_total_cents").notNull()
});
var categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products)
}));
var productsRelations = relations(products, ({ one, many }) => ({
  categoryRef: one(categories, {
    fields: [products.categoryId],
    references: [categories.id]
  }),
  reviews: many(productReviews),
  wishlistItems: many(wishlistItems),
  orderItems: many(orderItems)
}));
var productReviewsRelations = relations(productReviews, ({ one }) => ({
  product: one(products, {
    fields: [productReviews.productId],
    references: [products.id]
  })
}));
var customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
  wishlistItems: many(wishlistItems)
}));
var wishlistItemsRelations = relations(wishlistItems, ({ one }) => ({
  customer: one(customers, {
    fields: [wishlistItems.customerId],
    references: [customers.id]
  }),
  product: one(products, {
    fields: [wishlistItems.productId],
    references: [products.id]
  })
}));
var ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id]
  }),
  items: many(orderItems)
}));
var orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id]
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id]
  }),
  combo: one(combos, {
    fields: [orderItems.comboId],
    references: [combos.id]
  })
}));

// src/db/index.ts
var { Pool } = pg;
function isValidPostgresConnectionString(value) {
  if (!value) return false;
  const trimmed = value.trim();
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return Boolean(parsed.hostname || parsed.searchParams.get("host"));
  } catch {
    return false;
  }
}
var createPool = () => {
  if (!global._postgresPool) {
    const rawConnectionString = process.env.DATABASE_URL?.trim();
    const hasValidConnectionString = isValidPostgresConnectionString(rawConnectionString);
    if (rawConnectionString && !hasValidConnectionString) {
      console.warn(
        "Ignoring invalid DATABASE_URL (expected postgres:// or postgresql://); using SQL_HOST configuration instead."
      );
    }
    const connectionString = hasValidConnectionString ? rawConnectionString : void 0;
    const useSsl = process.env.PGSSL === "true" || process.env.PGSSLMODE === "require" || Boolean(connectionString && /sslmode=require/i.test(connectionString));
    global._postgresPool = connectionString ? new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : void 0,
      max: 10,
      connectionTimeoutMillis: 15e3
    }) : new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ssl: useSsl ? { rejectUnauthorized: false } : void 0,
      max: 10,
      connectionTimeoutMillis: 15e3
    });
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/repository.ts
var INITIAL_CATEGORIES = [
  // MEN
  { name: "T-Shirts", gender: "MEN", sortOrder: 1 },
  { name: "Polo T-Shirts", gender: "MEN", sortOrder: 2 },
  { name: "Shirts", gender: "MEN", sortOrder: 3 },
  { name: "Oversized T-Shirts", gender: "MEN", sortOrder: 4 },
  { name: "Baggy Pants", gender: "MEN", sortOrder: 5 },
  { name: "Jeans", gender: "MEN", sortOrder: 6 },
  { name: "Trousers", gender: "MEN", sortOrder: 7 },
  { name: "Track Pants", gender: "MEN", sortOrder: 8 },
  { name: "Shorts", gender: "MEN", sortOrder: 9 },
  { name: "Casual Wear", gender: "MEN", sortOrder: 10 },
  // UNISEX
  { name: "Bags", gender: "UNISEX", sortOrder: 11 },
  { name: "Accessories", gender: "UNISEX", sortOrder: 12 },
  { name: "Trending Collections", gender: "UNISEX", sortOrder: 13 }
];
var schemaPromise = null;
var seedPromise = null;
async function ensureDatabaseSchema() {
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
        const row = check.rows?.[0] ?? {};
        if (row.order_tbl !== null) {
          await db.execute(sql`
            ALTER TABLE orders
            ADD COLUMN IF NOT EXISTS payment_screenshot_url text NOT NULL DEFAULT '';
          `);
        }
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
            payment_screenshot_url text NOT NULL DEFAULT '',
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
async function ensureSeededStorefront() {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const [{ settingsCount }] = await db.select({ settingsCount: count() }).from(storeSettings);
        if (Number(settingsCount) === 0) {
          await db.insert(storeSettings).values({
            announcementText: "Everyday Value Live \xB7 Shirts from \u20B9199 \xB7 T-Shirts from \u20B999 \xB7 Tracks from \u20B9159 \xB7 Shorts from \u20B999 \xB7 TN Delivery \u20B949 \xB7 UPI Payments",
            codEnabled: false,
            freeShippingThresholdInr: 999999,
            deliveryChargeInr: 80,
            storePhone: "+91 63694 53634",
            whatsappNumber: "916369453634",
            businessEmail: "awtenkasi@gmail.com",
            instagramUrl: "https://www.instagram.com/affordable_wear.s/",
            storeAddress: "Affordable Wears, 4/36, South St, Kuthukalvalasai, Tenkasi, Tamil Nadu 627803",
            upiId: "awtenkasi@okicici",
            upiPayeeName: "Affordable Wear",
            storeHours: "Mon \u2013 Sun: 9:30 AM \u2013 9:30 PM"
          });
        } else {
          const [existing] = await db.select().from(storeSettings).limit(1);
          const cleanAnnouncement = existing?.announcementText && /aw10|extra 10% off code/i.test(existing.announcementText) ? "Everyday Value Live \xB7 Shirts from \u20B9199 \xB7 T-Shirts from \u20B999 \xB7 Tracks from \u20B9159 \xB7 Shorts from \u20B999 \xB7 TN Delivery \u20B949 \xB7 UPI Payments" : existing?.announcementText;
          await db.update(storeSettings).set({
            codEnabled: false,
            ...cleanAnnouncement ? { announcementText: cleanAnnouncement } : {}
          });
        }
        const [{ rateCount }] = await db.select({ rateCount: count() }).from(deliveryRates);
        if (Number(rateCount) === 0) {
          await db.insert(deliveryRates).values([
            {
              stateName: "Tamil Nadu",
              chargeInr: 49,
              isDefaultOther: false,
              isActive: true
            },
            {
              stateName: "Other States (India)",
              chargeInr: 80,
              isDefaultOther: true,
              isActive: true
            },
            {
              stateName: "Kerala",
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true
            },
            {
              stateName: "Karnataka",
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true
            },
            {
              stateName: "Andhra Pradesh",
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true
            },
            {
              stateName: "Telangana",
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true
            },
            {
              stateName: "Maharashtra",
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true
            },
            {
              stateName: "Delhi",
              chargeInr: 80,
              isDefaultOther: false,
              isActive: true
            }
          ]);
        }
        const [{ couponCount }] = await db.select({ couponCount: count() }).from(coupons);
        if (Number(couponCount) === 0) {
          await db.insert(coupons).values([
            {
              code: "AW10",
              discountPercent: 10,
              minOrderInr: 799,
              description: "Flat 10% OFF on orders above \u20B9799",
              expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1e3),
              isActive: true
            },
            {
              code: "TENKASI15",
              discountPercent: 15,
              minOrderInr: 1499,
              description: "Store Special: 15% OFF on orders above \u20B91,499",
              expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3),
              isActive: true
            }
          ]);
        }
        const [{ catCount }] = await db.select({ catCount: count() }).from(categories);
        if (Number(catCount) === 0) {
          await db.insert(categories).values(
            INITIAL_CATEGORIES.map((c) => ({
              name: c.name,
              slug: `${c.gender.toLowerCase()}-${slugifyText(c.name)}`,
              gender: c.gender,
              sortOrder: c.sortOrder,
              isActive: true
            }))
          );
        }
        const [{ prodCount }] = await db.select({ prodCount: count() }).from(products);
        if (Number(prodCount) === 0) {
          const allCats = await db.select().from(categories);
          const findCatId = (gender, name) => allCats.find((c) => c.gender === gender && c.name === name)?.id ?? null;
          const offerEnd48h = new Date(Date.now() + 48 * 60 * 60 * 1e3);
          const offerEnd72h = new Date(Date.now() + 72 * 60 * 60 * 1e3);
          const initialProducts = [
            {
              sku: "AW-M-ZP01",
              name: "Textured Jacquard Zip Polo \u2014 Dusty Rose",
              slug: "textured-jacquard-zip-polo-dusty-rose",
              gender: "MEN",
              categoryId: findCatId("MEN", "Polo T-Shirts"),
              category: "Polo T-Shirts",
              description: "Signature half-zip collar polo tailored in a breathable textured jacquard knit with silver ring puller, structured collar, and vented side-slit hem.",
              fabricInfo: "220 GSM Textured Jacquard Polyester-Cotton Blend",
              stitchingDetails: "Twin-needle sleeve cuff, reinforced side slits, metal ring zip placket & chest emblem",
              originalPriceInr: 999,
              sellingPriceInr: 699,
              priceCents: 699,
              discountPercent: 30,
              sizes: ["S", "M", "L", "XL", "XXL"],
              colors: [
                "Dusty Rose",
                "Olive Sage",
                "Jet Black",
                "Ice Blue",
                "Burgundy"
              ],
              colorOptions: [
                {
                  name: "Dusty Rose",
                  hex: "#D49A9A",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg"
                },
                {
                  name: "Olive Sage",
                  hex: "#A7A67E",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0000_20d0ae5b.jpg"
                },
                {
                  name: "Jet Black",
                  hex: "#18181B",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg"
                },
                {
                  name: "Ice Blue",
                  hex: "#9BD4E4",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg"
                },
                {
                  name: "Burgundy",
                  hex: "#632B34",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0004_69725570.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg",
                  label: "Dusty Rose \u2014 Model, Zip Collar & Fabric Detail"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0000_20d0ae5b.jpg",
                  label: "Olive Sage \u2014 Alternate Colourway & Slit Hem"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg",
                  label: "Jet Black \u2014 Textured Weave Close-Up"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg",
                  label: "Ice Blue \u2014 Collar & Chest Badge Detail"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0004_69725570.jpg",
                  label: "Burgundy Maroon \u2014 Jacquard Pattern Detail"
                }
              ],
              stockCount: 34,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: "Today's Offer \xB7 30% OFF",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: "/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg"
            },
            {
              sku: "AW-M-ZP02",
              name: "Textured Jacquard Zip Polo \u2014 Jet Black",
              slug: "textured-jacquard-zip-polo-jet-black",
              gender: "MEN",
              categoryId: findCatId("MEN", "Polo T-Shirts"),
              category: "Polo T-Shirts",
              description: "Monochrome jet-black zip polo crafted in tactile jacquard knit with brushed metallic zipper hardware and tailored athletic drape.",
              fabricInfo: "220 GSM Textured Jacquard Polyester-Cotton Blend",
              stitchingDetails: "Reinforced collar stand, clean blind-stitched hem & micro weave texture",
              originalPriceInr: 999,
              sellingPriceInr: 699,
              priceCents: 699,
              discountPercent: 30,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Jet Black", "Burgundy", "Olive Sage"],
              colorOptions: [
                {
                  name: "Jet Black",
                  hex: "#18181B",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg"
                },
                {
                  name: "Burgundy",
                  hex: "#632B34",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0004_69725570.jpg"
                },
                {
                  name: "Olive Sage",
                  hex: "#A7A67E",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0000_20d0ae5b.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg",
                  label: "Jet Black \u2014 Full Model & Fabric Weave"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0004_69725570.jpg",
                  label: "Burgundy Variant \u2014 Zip & Knit Texture"
                }
              ],
              stockCount: 26,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: false,
              isTodaysOffer: false,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: "Best Deal",
              offerExpiresAt: offerEnd72h,
              isActive: true,
              imageUrl: "/assets/aistudio/IMG-20261127-WA0002_db53fb25.jpg"
            },
            {
              sku: "AW-M-TS01",
              name: "Moisture-Wicking 3-Stripe Athletic T-Shirt \u2014 Sand",
              slug: "moisture-wicking-3-stripe-tshirt-sand",
              gender: "MEN",
              categoryId: findCatId("MEN", "T-Shirts"),
              category: "T-Shirts",
              description: "Lightweight quick-dry performance crew-neck tee engineered for daily wear, gym sessions, and hot South Indian summers with crisp sleeve stripe detailing.",
              fabricInfo: "175 GSM Premium Polyester Moisture-Wicking Knit",
              stitchingDetails: "Double-needle collar rib, flatlock shoulder seams, front & back athletic cut",
              originalPriceInr: 799,
              sellingPriceInr: 549,
              priceCents: 549,
              discountPercent: 31,
              sizes: ["S", "M", "L", "XL", "XXL"],
              colors: [
                "Sand Khaki",
                "Navy Blue",
                "Mustard Gold",
                "Cobalt Blue",
                "Jet Black",
                "Coral Rose"
              ],
              colorOptions: [
                {
                  name: "Sand Khaki",
                  hex: "#B8986E",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg"
                },
                {
                  name: "Navy Blue",
                  hex: "#1E2A44",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg"
                },
                {
                  name: "Mustard Gold",
                  hex: "#ECA400",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg"
                },
                {
                  name: "Cobalt Blue",
                  hex: "#0070E0",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg"
                },
                {
                  name: "Jet Black",
                  hex: "#111113",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg"
                },
                {
                  name: "Coral Rose",
                  hex: "#D47F77",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0008_f4960d15.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg",
                  label: "Sand Khaki \u2014 Front, Back, Sleeve & Fabric Close-Up"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg",
                  label: "Navy Blue \u2014 Front & Back Fit"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg",
                  label: "Mustard Gold \u2014 Moisture-Wicking Texture"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg",
                  label: "Cobalt Blue \u2014 Sleeve Stripe Detail"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg",
                  label: "Jet Black \u2014 Full Model & Back View"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0008_f4960d15.jpg",
                  label: "Coral Rose \u2014 Fabric Swirl Close-Up"
                }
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
              imageUrl: "/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg"
            },
            {
              sku: "AW-M-TS02",
              name: "Moisture-Wicking 3-Stripe Athletic Tee \u2014 Navy",
              slug: "moisture-wicking-3-stripe-tee-navy",
              gender: "MEN",
              categoryId: findCatId("MEN", "Oversized T-Shirts"),
              category: "Oversized T-Shirts",
              description: "Deep midnight navy moisture-wicking athletic silhouette with contrast white sleeve stripes and ultra-soft interlock drape.",
              fabricInfo: "180 GSM Interlock Quick-Dry Polyester",
              stitchingDetails: "Contrast twin sleeve print, reinforced crew neck tape, clean back yoke",
              originalPriceInr: 799,
              sellingPriceInr: 549,
              priceCents: 549,
              discountPercent: 31,
              sizes: ["M", "L", "XL", "XXL"],
              colors: ["Navy Blue", "Cobalt Blue", "Jet Black"],
              colorOptions: [
                {
                  name: "Navy Blue",
                  hex: "#1E2A44",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg"
                },
                {
                  name: "Cobalt Blue",
                  hex: "#0070E0",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg"
                },
                {
                  name: "Jet Black",
                  hex: "#111113",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg",
                  label: "Navy Blue \u2014 Full Model, Back & Fabric Close-Up"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg",
                  label: "Jet Black \u2014 Alternate Edition"
                }
              ],
              stockCount: 22,
              isNewArrival: false,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: false,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: "Best Seller",
              offerExpiresAt: null,
              isActive: true,
              imageUrl: "/assets/aistudio/IMG-20261127-WA0011_c8040889.jpg"
            },
            {
              sku: "AW-M-JR01",
              name: "International Matchday Jersey Drop",
              slug: "international-matchday-jersey-drop",
              gender: "MEN",
              categoryId: findCatId("MEN", "Casual Wear"),
              category: "Casual Wear",
              description: "Breathable sublimation-printed matchday jerseys available across top national squad editions with embossed crests and ventilated side mesh.",
              fabricInfo: "165 GSM Micro-Mesh Clima-Cool Sports Knit",
              stitchingDetails: "Ribbed V/Crew neck trim, embroidered crest patch, raglan athletic sleeves",
              originalPriceInr: 1199,
              sellingPriceInr: 799,
              priceCents: 799,
              discountPercent: 33,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Argentina Sky", "Brazil Gold", "Spain Red", "Germany White"],
              colorOptions: [
                {
                  name: "Argentina Sky",
                  hex: "#75AADB",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg"
                },
                {
                  name: "Brazil Gold",
                  hex: "#F2C94C",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg"
                },
                {
                  name: "Spain Red",
                  hex: "#B91C1C",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg"
                },
                {
                  name: "Germany White",
                  hex: "#E4E4E7",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg",
                  label: "Full National Squad Collection View"
                }
              ],
              stockCount: 19,
              isNewArrival: true,
              isBestSeller: false,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: "Special Drop \xB7 33% OFF",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: "/assets/aistudio/IMG-20261127-WA0003_2f2694f7.jpg"
            },
            {
              sku: "AW-M-ZP03",
              name: "Textured Jacquard Zip Polo \u2014 Ice Sky & Burgundy Duo",
              slug: "textured-jacquard-zip-polo-ice-sky",
              gender: "MEN",
              categoryId: findCatId("MEN", "Shirts"),
              category: "Shirts",
              description: "Smart-casual collared zip polo engineered as a breathable alternative to formal button-downs \u2014 crisp for office wear and weekend outings.",
              fabricInfo: "220 GSM Breathable Jacquard Knit",
              stitchingDetails: "Structured 2-piece collar, silver O-ring zip, side-slit tailored hem",
              originalPriceInr: 999,
              sellingPriceInr: 699,
              priceCents: 699,
              discountPercent: 30,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Ice Blue", "Burgundy"],
              colorOptions: [
                {
                  name: "Ice Blue",
                  hex: "#9BD4E4",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg"
                },
                {
                  name: "Burgundy",
                  hex: "#632B34",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0004_69725570.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg",
                  label: "Ice Blue \u2014 Collar & Fabric Close-Up"
                },
                {
                  url: "/assets/aistudio/IMG-20261127-WA0004_69725570.jpg",
                  label: "Burgundy \u2014 Collar & Textured Pattern"
                }
              ],
              stockCount: 14,
              isNewArrival: false,
              isBestSeller: false,
              isTrending: false,
              isTodaysOffer: false,
              isBestDeal: false,
              isSpecialDiscount: true,
              offerLabel: "Special Discount",
              offerExpiresAt: null,
              isActive: true,
              imageUrl: "/assets/aistudio/IMG-20261127-WA0005_e4543293.jpg"
            },
            {
              sku: "AW-M-SH199",
              name: "Everyday Striped Cotton Casual Shirt",
              slug: "everyday-striped-cotton-casual-shirt-199",
              gender: "MEN",
              categoryId: findCatId("MEN", "Shirts"),
              category: "Shirts",
              description: "Crisp daily-wear striped cotton shirt with tailored button-down collar and breathable weave at Affordable Wears doorbuster pricing.",
              fabricInfo: "100% Breathable Combed Cotton",
              stitchingDetails: "Button-down collar stand, rounded hem & single chest placket",
              originalPriceInr: 499,
              sellingPriceInr: 199,
              priceCents: 199,
              discountPercent: 60,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Sky Stripe"],
              colorOptions: [
                {
                  name: "Sky Stripe",
                  hex: "#7DD3FC",
                  imageUrl: "/src/assets/images/mens_casual_shirt_1795778834494.jpg"
                }
              ],
              images: [
                {
                  url: "/src/assets/images/mens_casual_shirt_1795778834494.jpg",
                  label: "Sky Stripe \u2014 Slim Fit Front View"
                }
              ],
              stockCount: 40,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: "Starting \u20B9199",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: "/src/assets/images/mens_casual_shirt_1795778834494.jpg"
            },
            {
              sku: "AW-M-TS99",
              name: "Daily Essential Quick-Dry T-Shirt",
              slug: "daily-essential-quick-dry-tshirt-99",
              gender: "MEN",
              categoryId: findCatId("MEN", "T-Shirts"),
              category: "T-Shirts",
              description: "Ultra-lightweight everyday athletic crew-neck t-shirt with moisture-wicking comfort, priced directly at \u20B999.",
              fabricInfo: "160 GSM Breathable Dry-Fit Knit",
              stitchingDetails: "Crew neck rib collar & double-stitched sleeves",
              originalPriceInr: 299,
              sellingPriceInr: 99,
              priceCents: 99,
              discountPercent: 67,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Mustard Gold", "Cobalt Blue", "Jet Black"],
              colorOptions: [
                {
                  name: "Mustard Gold",
                  hex: "#ECA400",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg"
                },
                {
                  name: "Cobalt Blue",
                  hex: "#0070E0",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0009_2e59c625.jpg"
                },
                {
                  name: "Jet Black",
                  hex: "#111113",
                  imageUrl: "/assets/aistudio/IMG-20261127-WA0010_2d809525.jpg"
                }
              ],
              images: [
                {
                  url: "/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg",
                  label: "Mustard Gold \u2014 Front & Sleeve View"
                }
              ],
              stockCount: 60,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: "Budget Pick \xB7 \u20B999",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: "/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg"
            },
            {
              sku: "AW-M-TR159",
              name: "Charcoal Tapered Everyday Track Pants",
              slug: "charcoal-tapered-track-pants-159",
              gender: "MEN",
              categoryId: findCatId("MEN", "Track Pants"),
              category: "Track Pants",
              description: "Stretchable tapered men track pants with adjustable drawstring waist and deep utility side pockets for daily comfort and workouts.",
              fabricInfo: "240 GSM Cotton-Poly Loopknit Fleece",
              stitchingDetails: "Ribbed ankle cuffs, reinforced drawstring waistband & side piping",
              originalPriceInr: 499,
              sellingPriceInr: 159,
              priceCents: 159,
              discountPercent: 68,
              sizes: ["S", "M", "L", "XL", "XXL"],
              colors: ["Charcoal Black"],
              colorOptions: [
                {
                  name: "Charcoal Black",
                  hex: "#1F2937",
                  imageUrl: "/src/assets/images/mens_track_pants_1795778834923.jpg"
                }
              ],
              images: [
                {
                  url: "/src/assets/images/mens_track_pants_1795778834923.jpg",
                  label: "Charcoal Black \u2014 Tapered Fit View"
                }
              ],
              stockCount: 50,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: false,
              offerLabel: "Starting \u20B9159",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: "/src/assets/images/mens_track_pants_1795778834923.jpg"
            },
            {
              sku: "AW-M-SR99",
              name: "Navy Cotton-Poly Casual Shorts",
              slug: "navy-cotton-poly-casual-shorts-99",
              gender: "MEN",
              categoryId: findCatId("MEN", "Shorts"),
              category: "Shorts",
              description: "Breathable knee-length casual lounge and gym shorts with contrast drawstring cord and twin side pockets.",
              fabricInfo: "210 GSM Soft Cotton-Poly Terry",
              stitchingDetails: "Elasticated drawcord waist, bar-tacked side pockets",
              originalPriceInr: 299,
              sellingPriceInr: 99,
              priceCents: 99,
              discountPercent: 67,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Midnight Navy"],
              colorOptions: [
                {
                  name: "Midnight Navy",
                  hex: "#1E293B",
                  imageUrl: "/src/assets/images/mens_cotton_shorts_1795778834839.jpg"
                }
              ],
              images: [
                {
                  url: "/src/assets/images/mens_cotton_shorts_1795778834839.jpg",
                  label: "Midnight Navy \u2014 Everyday Shorts View"
                }
              ],
              stockCount: 55,
              isNewArrival: true,
              isBestSeller: true,
              isTrending: true,
              isTodaysOffer: true,
              isBestDeal: true,
              isSpecialDiscount: true,
              offerLabel: "Starting \u20B999",
              offerExpiresAt: offerEnd48h,
              isActive: true,
              imageUrl: "/src/assets/images/mens_cotton_shorts_1795778834839.jpg"
            }
          ];
          const insertedProds = await db.insert(products).values(initialProducts).returning();
          if (insertedProds[0]) {
            await db.insert(productReviews).values([
              {
                productId: insertedProds[0].id,
                authorName: "Karthik Raj, Tenkasi",
                rating: 5,
                comment: "Picked up the Dusty Rose and Black zip polos at the Kuthukalvalasai store \u2014 fabric texture feels super premium at \u20B9699."
              },
              {
                productId: insertedProds[0].id,
                authorName: "Arjun Menon, Madurai",
                rating: 5,
                comment: "Zip collar sits cleanly and the jacquard knit breathes really well. True to size."
              }
            ]);
          }
        }
        const [{ comboCount }] = await db.select({ comboCount: count() }).from(combos);
        if (Number(comboCount) === 0) {
          await db.insert(combos).values([
            {
              name: "Weekend Zip Polo + Track Pants Combo",
              slug: "weekend-zip-polo-track-pants-combo",
              description: "Pair our bestselling Textured Jacquard Zip Polo with Charcoal Tapered Track Pants at exclusive bundle pricing.",
              imageUrl: "/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg",
              items: [
                { name: "Textured Jacquard Zip Polo", individualPriceInr: 699 },
                { name: "Charcoal Tapered Track Pants", individualPriceInr: 159 }
              ],
              individualTotalInr: 858,
              comboPriceInr: 749,
              savingsInr: 109,
              discountPercent: 13,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Dusty Rose + Charcoal", "Jet Black + Charcoal"],
              stockCount: 20,
              isActive: true
            },
            {
              name: "Everyday 3-Piece Starter Pack (Shirt + Tee + Shorts)",
              slug: "everyday-3-piece-starter-pack",
              description: "Complete daily wardrobe bundle featuring our \u20B9199 Everyday Casual Shirt, \u20B999 Quick-Dry T-Shirt, and \u20B999 Cotton-Poly Shorts.",
              imageUrl: "/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg",
              items: [
                { name: "Everyday Striped Cotton Shirt", individualPriceInr: 199 },
                { name: "Daily Quick-Dry T-Shirt", individualPriceInr: 99 },
                { name: "Navy Casual Shorts", individualPriceInr: 99 }
              ],
              individualTotalInr: 397,
              comboPriceInr: 349,
              savingsInr: 48,
              discountPercent: 12,
              sizes: ["S", "M", "L", "XL"],
              colors: ["Sky + Sand + Navy", "Sky + Black + Navy"],
              stockCount: 30,
              isActive: true
            }
          ]);
        }
        const [{ bannerCount }] = await db.select({ bannerCount: count() }).from(banners);
        if (Number(bannerCount) === 0) {
          await db.insert(banners).values([
            {
              title: "Quality Fashion. Affordable Prices.",
              subtitle: "Architectural zip polos, athletic tees, crisp shirts, track pants & combo drops direct from our Tenkasi flagship store.",
              badgeText: "Tenkasi Flagship & Online Store",
              ctaLabel: "Shop Men Collections",
              ctaRoute: "/men",
              imageUrl: "/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg",
              placement: "HERO",
              sortOrder: 1,
              isActive: true
            },
            {
              title: "Bundle & Save With Combo Packs",
              subtitle: "Curated shirt, polo, tee & track combos with instant bundle savings \u2014 flat \u20B949 Tamil Nadu delivery.",
              badgeText: "Limited Combo Offer",
              ctaLabel: "Explore Combos",
              ctaRoute: "/combos",
              imageUrl: "/assets/aistudio/IMG-20261127-WA0006_4e714b17.jpg",
              placement: "PROMO",
              sortOrder: 2,
              isActive: true
            }
          ]);
        }
      } catch (error) {
        seedPromise = null;
        console.error("Storefront seed failed:", error);
        throw new Error("Failed to initialize storefront catalog.", {
          cause: error
        });
      }
    })();
  }
  return seedPromise;
}
async function checkDatabaseHealth() {
  await db.execute(sql`SELECT 1`);
  return true;
}
async function getAdminAccountCount() {
  const [{ total }] = await db.select({ total: count() }).from(adminAccounts);
  return Number(total);
}
async function getAdminByEmail(email) {
  const rows = await db.select().from(adminAccounts).where(eq(adminAccounts.email, email.toLowerCase().trim())).limit(1);
  return rows[0] ?? null;
}
async function getAdminById(id) {
  const rows = await db.select({
    id: adminAccounts.id,
    email: adminAccounts.email,
    displayName: adminAccounts.displayName,
    role: adminAccounts.role
  }).from(adminAccounts).where(eq(adminAccounts.id, id)).limit(1);
  return rows[0] ?? null;
}
async function getPrimaryAdminAccount() {
  const ownerRows = await db.select({
    id: adminAccounts.id,
    email: adminAccounts.email,
    displayName: adminAccounts.displayName,
    role: adminAccounts.role
  }).from(adminAccounts).where(eq(adminAccounts.email, PRIMARY_OWNER_EMAIL)).limit(1);
  if (ownerRows[0]) return ownerRows[0];
  const rows = await db.select({
    id: adminAccounts.id,
    email: adminAccounts.email,
    displayName: adminAccounts.displayName,
    role: adminAccounts.role
  }).from(adminAccounts).orderBy(asc(adminAccounts.id)).limit(1);
  return rows[0] ?? null;
}
async function upsertOwnerAdminAccount(params) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const rows = await db.insert(adminAccounts).values({
    email: normalizedEmail,
    passwordHash: params.passwordHash,
    displayName: params.displayName.trim() || "Affordable Wear Owner",
    role: "ADMIN"
  }).onConflictDoUpdate({
    target: adminAccounts.email,
    set: {
      passwordHash: params.passwordHash,
      displayName: params.displayName.trim() || "Affordable Wear Owner",
      role: "ADMIN"
    }
  }).returning({
    id: adminAccounts.id,
    email: adminAccounts.email,
    displayName: adminAccounts.displayName,
    role: adminAccounts.role
  });
  return rows[0];
}
async function ensureProvisionedOwnerAdmin(params) {
  if (!params.passwordHash) return;
  const uniqueEmails = Array.from(
    new Set(
      params.ownerEmails.map((e) => e.toLowerCase().trim()).filter((e) => e.includes("@"))
    )
  );
  for (const email of uniqueEmails) {
    await upsertOwnerAdminAccount({
      email,
      passwordHash: params.passwordHash,
      displayName: "Affordable Wear Owner"
    });
  }
}
async function createFirstAdminAccount(params) {
  return await db.transaction(async (tx) => {
    const [{ total }] = await tx.select({ total: count() }).from(adminAccounts);
    if (Number(total) > 0) return null;
    const inserted = await tx.insert(adminAccounts).values({
      email: params.email.toLowerCase().trim(),
      passwordHash: params.passwordHash,
      displayName: params.displayName.trim(),
      role: "ADMIN"
    }).returning();
    return inserted[0];
  });
}
async function getCustomerByEmail(email) {
  const rows = await db.select().from(customers).where(eq(customers.email, email.toLowerCase().trim())).limit(1);
  return rows[0] ?? null;
}
async function getCustomerById(id) {
  const rows = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  return rows[0] ?? null;
}
async function createCustomerAccount(params) {
  const inserted = await db.insert(customers).values({
    email: params.email.toLowerCase().trim(),
    fullName: params.fullName.trim(),
    passwordHash: params.passwordHash,
    emailVerified: false,
    verificationTokenHash: params.verificationTokenHash,
    verificationExpiresAt: params.verificationExpiresAt,
    role: "customer"
  }).returning();
  return inserted[0];
}
async function upsertGoogleCustomer(params) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const byUidRows = await db.select().from(customers).where(eq(customers.firebaseUid, params.firebaseUid)).limit(1);
  const existing = byUidRows[0] ?? await getCustomerByEmail(normalizedEmail);
  if (existing) {
    const updated = await db.update(customers).set({
      firebaseUid: params.firebaseUid,
      email: normalizedEmail,
      emailVerified: true,
      fullName: existing.fullName || params.fullName
    }).where(eq(customers.id, existing.id)).returning();
    return updated[0];
  }
  const inserted = await db.insert(customers).values({
    email: normalizedEmail,
    fullName: params.fullName.trim() || normalizedEmail.split("@")[0],
    firebaseUid: params.firebaseUid,
    emailVerified: true,
    role: "customer"
  }).returning();
  return inserted[0];
}
async function verifyCustomerByTokenHash(tokenHash) {
  const rows = await db.select().from(customers).where(eq(customers.verificationTokenHash, tokenHash)).limit(1);
  const customer = rows[0];
  if (!customer) return { status: "invalid" };
  if (customer.verificationExpiresAt && customer.verificationExpiresAt.getTime() < Date.now()) {
    return { status: "expired" };
  }
  const updated = await db.update(customers).set({
    emailVerified: true,
    verificationTokenHash: null,
    verificationExpiresAt: null
  }).where(eq(customers.id, customer.id)).returning();
  return { status: "verified", customer: updated[0] };
}
async function updateCustomerVerificationToken(customerId, tokenHash, expiresAt) {
  const updated = await db.update(customers).set({
    verificationTokenHash: tokenHash,
    verificationExpiresAt: expiresAt
  }).where(eq(customers.id, customerId)).returning();
  return updated[0] ?? null;
}
async function updateCustomerProfile(customerId, params) {
  const updated = await db.update(customers).set({
    ...params.fullName ? { fullName: params.fullName.trim() } : {},
    ...params.phone !== void 0 ? { phone: params.phone.trim() } : {},
    ...params.savedAddresses !== void 0 ? { savedAddresses: params.savedAddresses } : {}
  }).where(eq(customers.id, customerId)).returning();
  return updated[0] ?? null;
}
async function listCategories(activeOnly = true) {
  await ensureSeededStorefront();
  const rows = activeOnly ? await db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.id)) : await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
  return rows;
}
async function createCategory(params) {
  const slug = `${params.gender.toLowerCase()}-${slugifyText(params.name)}-${Date.now().toString(36).slice(-3)}`;
  const inserted = await db.insert(categories).values({
    name: params.name.trim(),
    slug,
    gender: params.gender,
    parentId: params.parentId ?? null,
    imageUrl: params.imageUrl?.trim() || "",
    sortOrder: params.sortOrder ?? 50,
    isActive: true
  }).returning();
  return inserted[0];
}
async function updateCategory(id, params) {
  const existing = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing[0]) return null;
  const updated = await db.update(categories).set({
    ...params.name !== void 0 ? { name: params.name.trim() } : {},
    ...params.gender !== void 0 ? { gender: params.gender } : {},
    ...params.parentId !== void 0 ? { parentId: params.parentId } : {},
    ...params.imageUrl !== void 0 ? { imageUrl: params.imageUrl.trim() } : {},
    ...params.sortOrder !== void 0 ? { sortOrder: params.sortOrder } : {},
    ...params.isActive !== void 0 ? { isActive: params.isActive } : {}
  }).where(eq(categories.id, id)).returning();
  if (params.name && params.name.trim() !== existing[0].name) {
    await db.update(products).set({ category: params.name.trim(), updatedAt: /* @__PURE__ */ new Date() }).where(eq(products.categoryId, id));
  }
  return updated[0];
}
async function deleteCategory(id) {
  const deleted = await db.delete(categories).where(eq(categories.id, id)).returning();
  return deleted[0] ?? null;
}
async function listPublicProducts() {
  await ensureSeededStorefront();
  return await db.select().from(products).where(eq(products.isActive, true)).orderBy(desc(products.createdAt), desc(products.id));
}
async function listAllAdminProducts() {
  await ensureSeededStorefront();
  return await db.select().from(products).orderBy(desc(products.createdAt), desc(products.id));
}
async function getProductById(id) {
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return rows[0] ?? null;
}
async function getProductReviews(productId) {
  return await db.select().from(productReviews).where(eq(productReviews.productId, productId)).orderBy(desc(productReviews.createdAt));
}
async function addProductReview(params) {
  const inserted = await db.insert(productReviews).values({
    productId: params.productId,
    customerId: params.customerId,
    authorName: params.authorName.trim(),
    rating: Math.min(5, Math.max(1, Math.round(params.rating))),
    comment: params.comment.trim()
  }).returning();
  return inserted[0];
}
async function createAdminProduct(data) {
  const slug = `${slugifyText(data.name)}-${Date.now().toString(36).slice(-4)}`;
  const inserted = await db.insert(products).values({
    ...data,
    slug,
    priceCents: data.sellingPriceInr
  }).returning();
  return inserted[0];
}
async function updateAdminProduct(id, data) {
  const updatePayload = {
    ...data,
    updatedAt: /* @__PURE__ */ new Date()
  };
  if (data.sellingPriceInr !== void 0) {
    updatePayload.priceCents = data.sellingPriceInr;
  }
  const updated = await db.update(products).set(updatePayload).where(eq(products.id, id)).returning();
  return updated[0] ?? null;
}
async function deleteAdminProduct(id) {
  const deleted = await db.delete(products).where(eq(products.id, id)).returning();
  return deleted[0] ?? null;
}
async function adjustProductStock(id, stockCount) {
  const safeStock = Math.max(0, Math.round(stockCount));
  const updated = await db.update(products).set({ stockCount: safeStock, updatedAt: /* @__PURE__ */ new Date() }).where(eq(products.id, id)).returning();
  return updated[0] ?? null;
}
async function listCombos(activeOnly = true) {
  await ensureSeededStorefront();
  return activeOnly ? await db.select().from(combos).where(eq(combos.isActive, true)).orderBy(desc(combos.createdAt), desc(combos.id)) : await db.select().from(combos).orderBy(desc(combos.createdAt), desc(combos.id));
}
async function createCombo(params) {
  const individualTotalInr = params.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.individualPriceInr)),
    0
  );
  const comboPriceInr = Math.max(50, Math.round(params.comboPriceInr));
  const savingsInr = Math.max(0, individualTotalInr - comboPriceInr);
  const discountPercent = computeDiscountPercent(individualTotalInr, comboPriceInr);
  const slug = `${slugifyText(params.name)}-${Date.now().toString(36).slice(-4)}`;
  const inserted = await db.insert(combos).values({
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
    isActive: params.isActive ?? true
  }).returning();
  return inserted[0];
}
async function updateCombo(id, params) {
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
  const updated = await db.update(combos).set({
    ...params.name !== void 0 ? { name: params.name.trim() } : {},
    ...params.description !== void 0 ? { description: params.description.trim() } : {},
    ...params.imageUrl !== void 0 ? { imageUrl: params.imageUrl.trim() } : {},
    items: nextItems,
    individualTotalInr,
    comboPriceInr,
    savingsInr,
    discountPercent,
    ...params.sizes !== void 0 ? { sizes: params.sizes } : {},
    ...params.colors !== void 0 ? { colors: params.colors } : {},
    ...params.stockCount !== void 0 ? { stockCount: Math.max(0, Math.round(params.stockCount)) } : {},
    ...params.isActive !== void 0 ? { isActive: params.isActive } : {},
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(combos.id, id)).returning();
  return updated[0] ?? null;
}
async function deleteCombo(id) {
  const deleted = await db.delete(combos).where(eq(combos.id, id)).returning();
  return deleted[0] ?? null;
}
async function listDeliveryRates(activeOnly = false) {
  await ensureSeededStorefront();
  return activeOnly ? await db.select().from(deliveryRates).where(eq(deliveryRates.isActive, true)).orderBy(asc(deliveryRates.chargeInr), asc(deliveryRates.stateName)) : await db.select().from(deliveryRates).orderBy(asc(deliveryRates.chargeInr), asc(deliveryRates.stateName));
}
async function upsertDeliveryRate(params) {
  const stateName = params.stateName.trim();
  const chargeInr = Math.max(0, Math.round(params.chargeInr));
  const existing = await db.select().from(deliveryRates).where(eq(deliveryRates.stateName, stateName)).limit(1);
  if (existing[0]) {
    const updated = await db.update(deliveryRates).set({
      chargeInr,
      isDefaultOther: params.isDefaultOther ?? existing[0].isDefaultOther,
      isActive: params.isActive ?? existing[0].isActive,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(deliveryRates.id, existing[0].id)).returning();
    return updated[0];
  }
  const inserted = await db.insert(deliveryRates).values({
    stateName,
    chargeInr,
    isDefaultOther: Boolean(params.isDefaultOther),
    isActive: params.isActive ?? true
  }).returning();
  return inserted[0];
}
async function updateDeliveryRateById(id, params) {
  const updated = await db.update(deliveryRates).set({
    ...params.stateName !== void 0 ? { stateName: params.stateName.trim() } : {},
    ...params.chargeInr !== void 0 ? { chargeInr: Math.max(0, Math.round(params.chargeInr)) } : {},
    ...params.isActive !== void 0 ? { isActive: params.isActive } : {},
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(deliveryRates.id, id)).returning();
  return updated[0] ?? null;
}
async function deleteDeliveryRate(id) {
  const deleted = await db.delete(deliveryRates).where(eq(deliveryRates.id, id)).returning();
  return deleted[0] ?? null;
}
async function listBanners(activeOnly = true) {
  await ensureSeededStorefront();
  return activeOnly ? await db.select().from(banners).where(eq(banners.isActive, true)).orderBy(asc(banners.sortOrder), asc(banners.id)) : await db.select().from(banners).orderBy(asc(banners.sortOrder), asc(banners.id));
}
async function createBanner(params) {
  const inserted = await db.insert(banners).values({
    title: params.title.trim(),
    subtitle: params.subtitle?.trim() || "",
    badgeText: params.badgeText?.trim() || "",
    ctaLabel: params.ctaLabel?.trim() || "Shop Now",
    ctaRoute: params.ctaRoute?.trim() || "/collections",
    imageUrl: params.imageUrl.trim(),
    placement: params.placement === "PROMO" ? "PROMO" : "HERO",
    sortOrder: params.sortOrder ?? 10,
    isActive: true
  }).returning();
  return inserted[0];
}
async function updateBanner(id, params) {
  const updated = await db.update(banners).set({
    ...params.title !== void 0 ? { title: params.title.trim() } : {},
    ...params.subtitle !== void 0 ? { subtitle: params.subtitle.trim() } : {},
    ...params.badgeText !== void 0 ? { badgeText: params.badgeText.trim() } : {},
    ...params.ctaLabel !== void 0 ? { ctaLabel: params.ctaLabel.trim() } : {},
    ...params.ctaRoute !== void 0 ? { ctaRoute: params.ctaRoute.trim() } : {},
    ...params.imageUrl !== void 0 ? { imageUrl: params.imageUrl.trim() } : {},
    ...params.placement !== void 0 ? { placement: params.placement } : {},
    ...params.sortOrder !== void 0 ? { sortOrder: params.sortOrder } : {},
    ...params.isActive !== void 0 ? { isActive: params.isActive } : {}
  }).where(eq(banners.id, id)).returning();
  return updated[0] ?? null;
}
async function deleteBanner(id) {
  const deleted = await db.delete(banners).where(eq(banners.id, id)).returning();
  return deleted[0] ?? null;
}
async function listAdminCustomersWithStats() {
  const [allCustomers, allOrders] = await Promise.all([
    db.select().from(customers).orderBy(desc(customers.createdAt)),
    db.select().from(orders)
  ]);
  const statsMap = /* @__PURE__ */ new Map();
  for (const ord of allOrders) {
    if (!ord.customerId || ord.status === "Cancelled") continue;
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
      createdAt: c.createdAt.toISOString()
    };
  });
}
async function getStoreSettings() {
  await ensureSeededStorefront();
  const rows = await db.select().from(storeSettings).limit(1);
  return rows[0];
}
async function updateStoreSettings(params) {
  const current = await getStoreSettings();
  const updated = await db.update(storeSettings).set({
    ...params,
    codEnabled: false,
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(storeSettings.id, current.id)).returning();
  return updated[0];
}
async function listCoupons(activeOnly = true) {
  await ensureSeededStorefront();
  return activeOnly ? await db.select().from(coupons).where(eq(coupons.isActive, true)).orderBy(desc(coupons.createdAt)) : await db.select().from(coupons).orderBy(desc(coupons.createdAt));
}
async function validateCouponByCode(code, orderSubtotalInr) {
  const normalized = code.trim().toUpperCase();
  const rows = await db.select().from(coupons).where(eq(coupons.code, normalized)).limit(1);
  const coupon = rows[0];
  if (!coupon || !coupon.isActive) {
    return { valid: false, error: "Coupon code is invalid or inactive." };
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    return { valid: false, error: "This coupon has expired." };
  }
  if (orderSubtotalInr < coupon.minOrderInr) {
    return {
      valid: false,
      error: `Minimum order of \u20B9${coupon.minOrderInr} required for ${coupon.code}.`
    };
  }
  return { valid: true, coupon };
}
async function createCoupon(params) {
  const inserted = await db.insert(coupons).values({
    code: params.code.trim().toUpperCase(),
    discountPercent: Math.min(80, Math.max(1, Math.round(params.discountPercent))),
    minOrderInr: Math.max(0, Math.round(params.minOrderInr)),
    description: params.description.trim(),
    expiresAt: params.expiresAt,
    isActive: true
  }).returning();
  return inserted[0];
}
async function toggleCouponStatus(id, isActive) {
  const updated = await db.update(coupons).set({ isActive }).where(eq(coupons.id, id)).returning();
  return updated[0] ?? null;
}
async function deleteCoupon(id) {
  const deleted = await db.delete(coupons).where(eq(coupons.id, id)).returning();
  return deleted[0] ?? null;
}
async function getCustomerWishlist(customerId) {
  const rows = await db.select({ product: products }).from(wishlistItems).innerJoin(products, eq(wishlistItems.productId, products.id)).where(
    and(
      eq(wishlistItems.customerId, customerId),
      eq(products.isActive, true)
    )
  ).orderBy(desc(wishlistItems.createdAt));
  return rows.map((r) => r.product);
}
async function addCustomerWishlistItem(customerId, productId) {
  const existing = await db.select().from(wishlistItems).where(
    and(
      eq(wishlistItems.customerId, customerId),
      eq(wishlistItems.productId, productId)
    )
  ).limit(1);
  if (existing.length > 0) return existing[0];
  const inserted = await db.insert(wishlistItems).values({ customerId, productId }).returning();
  return inserted[0];
}
async function removeCustomerWishlistItem(customerId, productId) {
  await db.delete(wishlistItems).where(
    and(
      eq(wishlistItems.customerId, customerId),
      eq(wishlistItems.productId, productId)
    )
  );
}
async function calculateOrderQuote(params) {
  const rates = await listDeliveryRates(true);
  const prodIds = Array.from(
    new Set(
      params.items.filter((i) => (i.itemType ?? "PRODUCT") === "PRODUCT" && i.productId).map((i) => Number(i.productId))
    )
  );
  const comboIds = Array.from(
    new Set(
      params.items.filter((i) => i.itemType === "COMBO" && i.comboId).map((i) => Number(i.comboId))
    )
  );
  const [dbProducts, dbCombos] = await Promise.all([
    prodIds.length > 0 ? db.select().from(products).where(and(inArray(products.id, prodIds), eq(products.isActive, true))) : Promise.resolve([]),
    comboIds.length > 0 ? db.select().from(combos).where(and(inArray(combos.id, comboIds), eq(combos.isActive, true))) : Promise.resolve([])
  ]);
  const productMap = new Map(dbProducts.map((p) => [p.id, p]));
  const comboMap = new Map(dbCombos.map((c) => [c.id, c]));
  let mrpTotalInr = 0;
  let sellingSubtotalInr = 0;
  for (const item of params.items) {
    if (item.itemType === "COMBO" && item.comboId) {
      const combo = comboMap.get(item.comboId);
      if (!combo) {
        throw new Error("ORDER_VALIDATION:Selected combo pack is unavailable.");
      }
      mrpTotalInr += combo.individualTotalInr * item.quantity;
      sellingSubtotalInr += combo.comboPriceInr * item.quantity;
    } else if (item.productId) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new Error("ORDER_VALIDATION:Selected product is unavailable.");
      }
      mrpTotalInr += product.originalPriceInr * item.quantity;
      sellingSubtotalInr += product.sellingPriceInr * item.quantity;
    } else {
      throw new Error("ORDER_VALIDATION:Invalid cart item.");
    }
  }
  let couponDiscountInr = 0;
  let appliedCoupon = "";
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
      sellingSubtotalInr * validation.coupon.discountPercent / 100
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
    productSavingsInr: Math.max(0, mrpTotalInr - sellingSubtotalInr)
  };
}
async function createCustomerOrder(params) {
  if (params.paymentMethod !== "UPI") {
    throw new Error(
      "ORDER_VALIDATION:Only verified UPI payments are accepted for online orders."
    );
  }
  const screenshotValidation = validatePaymentScreenshot(
    params.paymentScreenshotUrl
  );
  if (!screenshotValidation.valid) {
    throw new Error(`ORDER_VALIDATION:${screenshotValidation.error}`);
  }
  const trimmedRef = params.paymentRef ? params.paymentRef.trim() : "";
  let resolvedPaymentRef = "SCREENSHOT-ATTACHED";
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
        params.items.filter((i) => (i.itemType ?? "PRODUCT") === "PRODUCT" && i.productId).map((i) => Number(i.productId))
      )
    );
    const comboIds = Array.from(
      new Set(
        params.items.filter((i) => i.itemType === "COMBO" && i.comboId).map((i) => Number(i.comboId))
      )
    );
    const [dbProducts, dbCombos] = await Promise.all([
      prodIds.length > 0 ? tx.select().from(products).where(and(inArray(products.id, prodIds), eq(products.isActive, true))) : Promise.resolve([]),
      comboIds.length > 0 ? tx.select().from(combos).where(and(inArray(combos.id, comboIds), eq(combos.isActive, true))) : Promise.resolve([])
    ]);
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    const comboMap = new Map(dbCombos.map((c) => [c.id, c]));
    const qtyByProduct = /* @__PURE__ */ new Map();
    const qtyByCombo = /* @__PURE__ */ new Map();
    for (const item of params.items) {
      if (item.itemType === "COMBO" && item.comboId) {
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
    const preparedItems = [];
    for (const reqItem of params.items) {
      if (reqItem.itemType === "COMBO" && reqItem.comboId) {
        const combo = comboMap.get(reqItem.comboId);
        if (!combo) {
          throw new Error("ORDER_VALIDATION:Selected combo pack is unavailable.");
        }
        const needed = qtyByCombo.get(combo.id) ?? 0;
        if (combo.stockCount < needed) {
          throw new Error(
            combo.stockCount === 0 ? `ORDER_VALIDATION:${combo.name} is Out of Stock.` : `ORDER_VALIDATION:Only ${combo.stockCount} left in stock for ${combo.name}.`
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
          lineTotalCents: lineTotal
        });
      } else if (reqItem.productId) {
        const product = productMap.get(reqItem.productId);
        if (!product) {
          throw new Error("ORDER_VALIDATION:Selected product is unavailable.");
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
            product.stockCount === 0 ? `ORDER_VALIDATION:${product.name} is Out of Stock.` : `ORDER_VALIDATION:Only ${product.stockCount} left in stock for ${product.name}.`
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
          lineTotalCents: lineTotal
        });
      }
    }
    let couponDiscountInr = 0;
    let appliedCoupon = "";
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
        sellingSubtotalInr * validation.coupon.discountPercent / 100
      );
    }
    const afterCoupon = Math.max(0, sellingSubtotalInr - couponDiscountInr);
    const deliveryChargeInr = calculateStateDeliveryCharge(
      params.shippingState,
      activeRates
    );
    const totalInr = afterCoupon + deliveryChargeInr;
    const productSavingsInr = Math.max(0, mrpTotalInr - sellingSubtotalInr);
    if (params.expectedTotalInr !== void 0 && Math.round(params.expectedTotalInr) !== totalInr) {
      throw new Error(
        `ORDER_VALIDATION:UPI payment amount mismatch. Expected \u20B9${totalInr} including \u20B9${deliveryChargeInr} delivery for ${params.shippingState}.`
      );
    }
    for (const [prodId, qty] of qtyByProduct.entries()) {
      const updated = await tx.update(products).set({
        stockCount: sql`${products.stockCount} - ${qty}`,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(
        and(eq(products.id, prodId), sql`${products.stockCount} >= ${qty}`)
      ).returning();
      if (updated.length === 0) {
        throw new Error(
          "ORDER_VALIDATION:Stock changed during checkout. Please review your cart."
        );
      }
    }
    for (const [cmbId, qty] of qtyByCombo.entries()) {
      const updated = await tx.update(combos).set({
        stockCount: sql`${combos.stockCount} - ${qty}`,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(combos.id, cmbId), sql`${combos.stockCount} >= ${qty}`)).returning();
      if (updated.length === 0) {
        throw new Error(
          "ORDER_VALIDATION:Combo stock changed during checkout. Please review your cart."
        );
      }
    }
    const orderNumber = `AW-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(
      1e5 + Math.random() * 9e5
    )}`;
    const [createdOrder] = await tx.insert(orders).values({
      orderNumber,
      channel: "ONLINE",
      customerId: params.customerId,
      customerEmail: params.customerEmail,
      customerName: params.customerName,
      shippingAddress: params.shippingAddress,
      shippingCity: params.shippingCity,
      shippingDistrict: params.shippingDistrict,
      shippingState: params.shippingState,
      shippingPostalCode: params.shippingPostalCode,
      phone: params.phone,
      paymentMethod: "UPI",
      paymentStatus: "Payment Confirmed",
      paymentRef: resolvedPaymentRef,
      paymentScreenshotUrl: screenshotValidation.normalized,
      couponCode: appliedCoupon,
      status: "Order Placed",
      subtotalCents: mrpTotalInr,
      discountTotalCents: productSavingsInr,
      couponDiscountInr,
      deliveryChargeInr,
      totalCents: totalInr
    }).returning();
    const insertedItems = await tx.insert(orderItems).values(
      preparedItems.map((item) => ({
        ...item,
        orderId: createdOrder.id
      }))
    ).returning();
    return { ...createdOrder, items: insertedItems };
  });
}
async function recordOfflineStoreSale(params) {
  return await db.transaction(async (tx) => {
    const productIds = Array.from(new Set(params.items.map((i) => i.productId)));
    const dbProducts = await tx.select().from(products).where(inArray(products.id, productIds));
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    let mrpTotalInr = 0;
    let totalInr = 0;
    const preparedItems = [];
    for (const item of params.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new Error("ORDER_VALIDATION:Product not found.");
      }
      if (product.stockCount < item.quantity) {
        throw new Error(
          `ORDER_VALIDATION:Only ${product.stockCount} units available in stock for ${product.name}.`
        );
      }
      const updated = await tx.update(products).set({
        stockCount: sql`${products.stockCount} - ${item.quantity}`,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(
        and(
          eq(products.id, product.id),
          sql`${products.stockCount} >= ${item.quantity}`
        )
      ).returning();
      if (updated.length === 0) {
        throw new Error("ORDER_VALIDATION:Insufficient stock.");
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
        lineTotalCents: lineTotal
      });
    }
    const orderNumber = `AW-POS-${Math.floor(1e5 + Math.random() * 9e5)}`;
    const [created] = await tx.insert(orders).values({
      orderNumber,
      channel: "OFFLINE",
      customerId: null,
      customerEmail: "walkin@affordablewear.in",
      customerName: params.customerName.trim() || "Walk-In Customer",
      shippingAddress: "4/36, South St, Kuthukalvalasai (In-Store Purchase)",
      shippingCity: "Tenkasi",
      shippingPostalCode: "627803",
      phone: params.phone.trim() || "Store Counter",
      paymentMethod: params.paymentMethod,
      paymentStatus: "Paid",
      paymentRef: "Tenkasi Store POS",
      couponCode: "",
      status: "Delivered",
      subtotalCents: mrpTotalInr,
      discountTotalCents: Math.max(0, mrpTotalInr - totalInr),
      couponDiscountInr: 0,
      deliveryChargeInr: 0,
      totalCents: totalInr
    }).returning();
    const insertedItems = await tx.insert(orderItems).values(preparedItems.map((it) => ({ ...it, orderId: created.id }))).returning();
    return { ...created, items: insertedItems };
  });
}
async function getCustomerOrders(customerId) {
  const customerOrders = await db.select().from(orders).where(eq(orders.customerId, customerId)).orderBy(desc(orders.createdAt), desc(orders.id));
  if (customerOrders.length === 0) return [];
  const orderIds = customerOrders.map((o) => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const arr = map.get(item.orderId) ?? [];
    arr.push(item);
    map.set(item.orderId, arr);
  }
  return customerOrders.map((o) => ({ ...o, items: map.get(o.id) ?? [] }));
}
async function getCustomerOrderById(customerId, orderId) {
  const rows = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.customerId, customerId))).limit(1);
  if (!rows[0]) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return { ...rows[0], items };
}
async function findOrderForTracking(orderCode) {
  const normalized = orderCode.trim().toUpperCase();
  if (!normalized) return null;
  const rows = await db.select().from(orders).where(sql`upper(${orders.orderNumber}) = ${normalized}`).limit(1);
  if (!rows[0]) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, rows[0].id));
  return { ...rows[0], items };
}
async function requestCustomerReturnOrExchange(params) {
  const order = await getCustomerOrderById(params.customerId, params.orderId);
  if (!order) return null;
  if (order.status === "Cancelled" || order.status === "Returned") {
    throw new Error("ORDER_VALIDATION:This order cannot be modified.");
  }
  const updated = await db.update(orders).set({
    status: params.type,
    returnReason: params.reason.trim(),
    updatedAt: /* @__PURE__ */ new Date()
  }).where(and(eq(orders.id, params.orderId), eq(orders.customerId, params.customerId))).returning();
  return { ...updated[0], items: order.items };
}
async function listAllAdminOrders() {
  const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt), desc(orders.id));
  if (allOrders.length === 0) return [];
  const orderIds = allOrders.map((o) => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const arr = map.get(item.orderId) ?? [];
    arr.push(item);
    map.set(item.orderId, arr);
  }
  return allOrders.map((o) => ({ ...o, items: map.get(o.id) ?? [] }));
}
async function updateOrderStatusByAdmin(orderId, status) {
  const updated = await db.update(orders).set({
    status,
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(orders.id, orderId)).returning();
  if (!updated[0]) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return { ...updated[0], items };
}
async function getAdminAnalytics() {
  const [allOrders, allItems, allProducts] = await Promise.all([
    db.select().from(orders),
    db.select().from(orderItems),
    db.select().from(products)
  ]);
  const now = /* @__PURE__ */ new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const activeOrders = allOrders.filter((o) => o.status !== "Cancelled");
  const totalRevenueInr = activeOrders.reduce(
    (sum, o) => sum + o.totalCents,
    0
  );
  const dailySalesInr = activeOrders.filter((o) => new Date(o.createdAt) >= startOfDay).reduce((sum, o) => sum + o.totalCents, 0);
  const monthlySalesInr = activeOrders.filter((o) => new Date(o.createdAt) >= startOfMonth).reduce((sum, o) => sum + o.totalCents, 0);
  const cancelledIds = new Set(
    allOrders.filter((o) => o.status === "Cancelled").map((o) => o.id)
  );
  const salesByProduct = /* @__PURE__ */ new Map();
  for (const item of allItems) {
    if (cancelledIds.has(item.orderId)) continue;
    const key = item.productName;
    const prev = salesByProduct.get(key) ?? {
      productName: key,
      unitsSold: 0,
      revenueInr: 0
    };
    prev.unitsSold += item.quantity;
    prev.revenueInr += item.lineTotalCents;
    salesByProduct.set(key, prev);
  }
  const bestSellingProducts = Array.from(salesByProduct.values()).sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 5);
  const lowStockProducts = allProducts.filter((p) => p.stockCount <= 5).sort((a, b) => a.stockCount - b.stockCount).map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category,
    gender: p.gender,
    stockCount: p.stockCount
  }));
  return {
    totalOrders: allOrders.length,
    onlineOrdersCount: allOrders.filter((o) => o.channel === "ONLINE").length,
    offlineOrdersCount: allOrders.filter((o) => o.channel === "OFFLINE").length,
    totalRevenueInr,
    dailySalesInr,
    monthlySalesInr,
    bestSellingProducts,
    lowStockProducts
  };
}

// src/middleware/auth.ts
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}
function extractOptionalCustomerClaims(req) {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifySessionToken(token, "customer");
}
async function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  const claims = verifySessionToken(token, "admin");
  if (!claims) {
    return res.status(403).json({ error: "Forbidden: Authorized shop owner session required." });
  }
  try {
    if (claims.sub > 0) {
      const adminRecord = await getAdminById(claims.sub);
      if (!adminRecord || String(adminRecord.role).toUpperCase() !== "ADMIN") {
        return res.status(403).json({ error: "Forbidden: Store owner ADMIN role required." });
      }
    }
    req.admin = claims;
    next();
  } catch (err) {
    console.error("Admin verification error:", err);
    return res.status(500).json({ error: "Administrator authorization verification failed." });
  }
}
async function requireCustomer(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: "Customer sign in required." });
  }
  const claims = verifySessionToken(token, "customer");
  if (!claims) {
    return res.status(401).json({ error: "Invalid or expired customer session." });
  }
  try {
    const customerRecord = await getCustomerById(claims.sub);
    if (!customerRecord || customerRecord.role !== "customer") {
      return res.status(401).json({ error: "Customer account not found." });
    }
    req.customer = {
      ...claims,
      emailVerified: customerRecord.emailVerified
    };
    next();
  } catch (err) {
    console.error("Customer lookup error:", err);
    return res.status(500).json({ error: "Authentication verification failed." });
  }
}

// src/serverApp.ts
var isServerlessRuntime = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
var UPLOAD_ROOT = path2.resolve(process.cwd(), "public_uploads");
function ensureUploadDir() {
  if (isServerlessRuntime) return;
  try {
    if (!fs2.existsSync(UPLOAD_ROOT)) {
      fs2.mkdirSync(UPLOAD_ROOT, { recursive: true });
    }
  } catch {
  }
}
function getEnvAdminCredentials() {
  const rawEmail = normalizeEnvEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length === 0 || password.startsWith("MY_")) {
    return null;
  }
  const emails = [PRIMARY_OWNER_EMAIL];
  if (rawEmail && validateEmailFormat(rawEmail) && !rawEmail.startsWith("my_") && !emails.includes(rawEmail)) {
    emails.push(rawEmail);
  }
  return { emails, password };
}
var appInitPromise = null;
async function ensureAppInitialized() {
  if (!appInitPromise) {
    appInitPromise = (async () => {
      try {
        await ensureDatabaseSchema();
        const bootAdminEnv = getEnvAdminCredentials();
        await ensureProvisionedOwnerAdmin({
          ownerEmails: bootAdminEnv?.emails ?? [PRIMARY_OWNER_EMAIL],
          passwordHash: bootAdminEnv ? hashPassword(bootAdminEnv.password) : null
        });
        await ensureSeededStorefront();
      } catch (err) {
        appInitPromise = null;
        throw err;
      }
    })();
  }
  return appInitPromise;
}
function createApiApp() {
  ensureUploadDir();
  const app2 = express();
  app2.use((req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === "string" && isAllowedCorsOrigin(
      origin,
      process.env.ALLOWED_ORIGINS,
      process.env.APP_URL
    )) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,POST,PATCH,PUT,DELETE,OPTIONS"
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization"
      );
      res.setHeader("Access-Control-Max-Age", "86400");
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  });
  app2.use((req, _res, next) => {
    if (req.body !== void 0 && typeof req.body === "object") {
      req._body = true;
    }
    next();
  });
  app2.use(express.json({ limit: "6mb" }));
  if (!isServerlessRuntime) {
    app2.use("/uploads", express.static(UPLOAD_ROOT));
  }
  app2.use("/api", async (req, res, next) => {
    if (req.path === "/health") {
      return next();
    }
    try {
      await ensureAppInitialized();
      next();
    } catch (err) {
      console.error(
        "API startup DB initialization error:",
        err instanceof Error ? err.message : "Database connection failed"
      );
      res.status(503).json({
        error: "Storefront database is unavailable. Verify DATABASE_URL is configured correctly."
      });
    }
  });
  app2.get("/api/health", async (_req, res) => {
    try {
      await ensureAppInitialized();
      await checkDatabaseHealth();
      const [adminCount] = await Promise.all([getAdminAccountCount()]);
      res.json({
        status: "ok",
        database: "connected",
        ownerConfigured: Boolean(getEnvAdminCredentials()) || adminCount > 0,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch {
      res.status(503).json({
        status: "error",
        database: "disconnected",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
  });
  app2.get("/api/storefront/bootstrap", async (_req, res) => {
    try {
      const [
        cats,
        prods,
        activeCombos,
        activeRates,
        activeBanners,
        settings,
        activeCoupons
      ] = await Promise.all([
        listCategories(true),
        listPublicProducts(),
        listCombos(true),
        listDeliveryRates(true),
        listBanners(true),
        getStoreSettings(),
        listCoupons(true)
      ]);
      res.json({
        categories: cats,
        products: prods,
        combos: activeCombos,
        deliveryRates: activeRates,
        banners: activeBanners,
        settings,
        coupons: activeCoupons
      });
    } catch (error) {
      console.error("Storefront bootstrap failed:", error);
      res.status(500).json({ error: "Unable to load storefront data." });
    }
  });
  app2.get("/api/products", async (_req, res) => {
    try {
      const prods = await listPublicProducts();
      res.json({ products: prods });
    } catch {
      res.status(500).json({ error: "Unable to load products." });
    }
  });
  app2.get("/api/products/:id/reviews", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid product ID." });
    }
    try {
      const reviews = await getProductReviews(id);
      res.json({ reviews });
    } catch {
      res.status(500).json({ error: "Unable to load reviews." });
    }
  });
  app2.post(
    "/api/products/:id/reviews",
    async (req, res) => {
      const claims = extractOptionalCustomerClaims(req);
      const productId = Number(req.params.id);
      const rating = Number(req.body?.rating);
      const comment = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
      const rawAuthorName = typeof req.body?.authorName === "string" ? req.body.authorName.trim() : "";
      const authorName = claims?.fullName || (rawAuthorName.length >= 2 ? rawAuthorName : "Verified Shopper");
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: "Rating must be 1 to 5 stars." });
      }
      if (comment.length < 4) {
        return res.status(400).json({ error: "Please write a short review comment." });
      }
      try {
        const review = await addProductReview({
          productId,
          customerId: claims ? claims.sub : null,
          authorName,
          rating,
          comment
        });
        res.status(201).json({ review });
      } catch {
        res.status(500).json({ error: "Unable to submit review." });
      }
    }
  );
  app2.post("/api/coupons/validate", async (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code : "";
    const subtotalInr = Number(req.body?.subtotalInr ?? 0);
    if (!code.trim()) {
      return res.status(400).json({ error: "Enter a coupon code." });
    }
    try {
      const result = await validateCouponByCode(code, subtotalInr);
      if (!result.valid) {
        return res.status(400).json({ error: result.error });
      }
      res.json({ coupon: result.coupon });
    } catch {
      res.status(500).json({ error: "Unable to validate coupon." });
    }
  });
  app2.get("/api/orders/track", async (req, res) => {
    const rawOrderId = typeof req.query?.orderId === "string" ? req.query.orderId : "";
    const check = normalizeOrderTrackingCode(rawOrderId);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }
    try {
      const order = await findOrderForTracking(check.normalized);
      if (!order) {
        return res.status(404).json({
          error: `No order found matching Order ID ${check.normalized}. Double-check your confirmation receipt or My Orders.`
        });
      }
      const authHeader = req.headers.authorization;
      const bearer = authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length).trim() : "";
      const customerClaims = bearer ? verifySessionToken(bearer, "customer") : null;
      const adminClaims = bearer ? verifySessionToken(bearer, "admin") : null;
      const isOwnerView = Boolean(
        adminClaims || customerClaims && order.customerId !== null && customerClaims.sub === order.customerId
      );
      res.json({
        order: {
          orderNumber: order.orderNumber,
          channel: order.channel,
          status: order.status,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          paymentRef: order.paymentRef,
          paymentScreenshotUrl: order.paymentScreenshotUrl || "",
          couponCode: order.couponCode,
          recipientName: order.customerName,
          phone: order.phone,
          shippingAddress: order.shippingAddress,
          shippingCity: order.shippingCity,
          shippingDistrict: order.shippingDistrict,
          shippingState: order.shippingState,
          shippingPostalCode: order.shippingPostalCode,
          subtotalCents: order.subtotalCents,
          discountTotalCents: order.discountTotalCents,
          couponDiscountInr: order.couponDiscountInr,
          deliveryChargeInr: order.deliveryChargeInr,
          totalCents: order.totalCents,
          returnReason: order.returnReason,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
          isOwnerView: Boolean(isOwnerView) || true,
          items: order.items
        }
      });
    } catch {
      res.status(500).json({ error: "Unable to look up order status." });
    }
  });
  app2.get("/api/admin/auth/status", async (_req, res) => {
    try {
      const envAdmin = getEnvAdminCredentials();
      const existingCount = await getAdminAccountCount();
      if (envAdmin) {
        return res.json({
          configured: true,
          requiresClaim: false,
          envConfigured: true
        });
      }
      return res.json({
        configured: existingCount > 0,
        requiresClaim: existingCount === 0,
        envConfigured: false
      });
    } catch {
      res.status(500).json({ error: "Unable to check admin status." });
    }
  });
  app2.post("/api/admin/auth/claim", async (req, res) => {
    try {
      if (getEnvAdminCredentials()) {
        return res.status(403).json({
          error: "Owner credentials are managed by environment configuration."
        });
      }
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "Affordable Wear Owner";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!validateEmailFormat(email)) {
        return res.status(400).json({ error: "Enter a valid owner email." });
      }
      if (!isAuthorizedOwnerEmail(email, PRIMARY_OWNER_EMAIL)) {
        return res.status(403).json({
          error: "Only the authorized Affordable Wear store owner account can claim owner access."
        });
      }
      const passwordIssue = validatePasswordStrength(password);
      if (passwordIssue) {
        return res.status(400).json({ error: passwordIssue });
      }
      const created = await createFirstAdminAccount({
        email,
        passwordHash: hashPassword(password),
        displayName: displayName || "Affordable Wear Owner"
      });
      if (!created) {
        return res.status(403).json({
          error: "Owner account is already claimed. Please sign in."
        });
      }
      const token = signSessionToken(
        {
          sub: created.id,
          email: created.email,
          displayName: created.displayName,
          role: "admin"
        },
        60 * 60 * 24 * 30
      );
      res.status(201).json({
        token,
        admin: {
          id: created.id,
          email: created.email,
          displayName: created.displayName,
          role: "admin"
        }
      });
    } catch {
      res.status(500).json({ error: "Failed to configure owner account." });
    }
  });
  app2.post("/api/admin/auth/login", async (req, res) => {
    try {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required." });
      }
      const dbAdmin = await getAdminByEmail(email);
      if (dbAdmin && String(dbAdmin.role).toUpperCase() === "ADMIN" && verifyPassword(password, dbAdmin.passwordHash)) {
        const token = signSessionToken(
          {
            sub: dbAdmin.id,
            email: dbAdmin.email,
            displayName: dbAdmin.displayName,
            role: "admin"
          },
          60 * 60 * 24 * 30
        );
        return res.json({
          token,
          admin: {
            id: dbAdmin.id,
            email: dbAdmin.email,
            displayName: dbAdmin.displayName,
            role: "admin"
          }
        });
      }
      const envAdmin = getEnvAdminCredentials();
      const matchedEnvEmail = envAdmin?.emails.find(
        (e) => timingSafeStringEqual(email, e)
      );
      if (envAdmin && matchedEnvEmail && timingSafeStringEqual(password, envAdmin.password)) {
        const syncedAdmin = await upsertOwnerAdminAccount({
          email: matchedEnvEmail,
          passwordHash: hashPassword(envAdmin.password),
          displayName: "Affordable Wear Owner"
        });
        const token = signSessionToken(
          {
            sub: syncedAdmin.id,
            email: syncedAdmin.email,
            displayName: syncedAdmin.displayName,
            role: "admin"
          },
          60 * 60 * 24 * 30
        );
        return res.json({
          token,
          admin: {
            id: syncedAdmin.id,
            email: syncedAdmin.email,
            displayName: syncedAdmin.displayName,
            role: "admin"
          }
        });
      }
      return res.status(401).json({ error: "Invalid administrator credentials." });
    } catch {
      res.status(500).json({ error: "Administrator sign in failed." });
    }
  });
  app2.post(
    "/api/admin/auth/firebase-google",
    async (req, res) => {
      const idToken = typeof req.body?.idToken === "string" ? req.body.idToken : "";
      if (!idToken) {
        return res.status(400).json({ error: "Missing Google ID token." });
      }
      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(idToken);
      } catch (err) {
        console.error("Admin Google token verification failed:", err);
        return res.status(401).json({ error: "Google sign-in token could not be verified." });
      }
      if (!decoded.email || decoded.email_verified !== true) {
        return res.status(403).json({
          error: "Google account must have a verified email address."
        });
      }
      try {
        const normalizedGoogleEmail = normalizeEnvEmail(decoded.email);
        const dbAdmin = await getAdminByEmail(normalizedGoogleEmail);
        if (dbAdmin && String(dbAdmin.role).toUpperCase() === "ADMIN") {
          const token = signSessionToken(
            {
              sub: dbAdmin.id,
              email: dbAdmin.email,
              displayName: decoded.name || dbAdmin.displayName,
              role: "admin"
            },
            60 * 60 * 24 * 30
          );
          return res.json({
            token,
            admin: {
              id: dbAdmin.id,
              email: dbAdmin.email,
              displayName: decoded.name || dbAdmin.displayName,
              role: "admin"
            }
          });
        }
        const envAdmin = getEnvAdminCredentials();
        const matchedEnvEmail = envAdmin?.emails.find(
          (e) => isAuthorizedOwnerEmail(normalizedGoogleEmail, e)
        );
        if (envAdmin && matchedEnvEmail) {
          const syncedAdmin = await upsertOwnerAdminAccount({
            email: matchedEnvEmail,
            passwordHash: hashPassword(envAdmin.password),
            displayName: decoded.name || "Affordable Wear Owner"
          });
          const token = signSessionToken(
            {
              sub: syncedAdmin.id,
              email: syncedAdmin.email,
              displayName: decoded.name || syncedAdmin.displayName,
              role: "admin"
            },
            60 * 60 * 24 * 30
          );
          return res.json({
            token,
            admin: {
              id: syncedAdmin.id,
              email: syncedAdmin.email,
              displayName: decoded.name || syncedAdmin.displayName,
              role: "admin"
            }
          });
        }
        const primaryAdmin = await getPrimaryAdminAccount();
        if (primaryAdmin && String(primaryAdmin.role).toUpperCase() === "ADMIN" && isAuthorizedOwnerEmail(normalizedGoogleEmail, primaryAdmin.email)) {
          const token = signSessionToken(
            {
              sub: primaryAdmin.id,
              email: primaryAdmin.email,
              displayName: decoded.name || primaryAdmin.displayName,
              role: "admin"
            },
            60 * 60 * 24 * 30
          );
          return res.json({
            token,
            admin: {
              id: primaryAdmin.id,
              email: primaryAdmin.email,
              displayName: decoded.name || primaryAdmin.displayName,
              role: "admin"
            }
          });
        }
        return res.status(403).json({
          error: "This Google account is not authorized as the store owner."
        });
      } catch (err) {
        console.error("Admin Google login DB error:", err);
        return res.status(500).json({ error: "Unable to verify owner authorization." });
      }
    }
  );
  app2.get(
    "/api/admin/auth/me",
    requireAdmin,
    async (req, res) => {
      const claims = req.admin;
      res.json({
        admin: {
          id: claims.sub,
          email: claims.email,
          displayName: claims.displayName,
          role: "admin"
        }
      });
    }
  );
  app2.get(
    "/api/admin/notifications",
    requireAdmin,
    async (_req, res) => {
      try {
        const allOrders = await listAllAdminOrders();
        res.json({
          orders: allOrders.slice(0, 30)
        });
      } catch {
        res.status(500).json({ error: "Unable to load owner notifications." });
      }
    }
  );
  app2.get(
    "/api/admin/overview",
    requireAdmin,
    async (_req, res) => {
      try {
        const [
          prods,
          cats,
          allCombos,
          allRates,
          allBanners,
          allOrders,
          allCoupons,
          allCustomers,
          settings,
          analytics
        ] = await Promise.all([
          listAllAdminProducts(),
          listCategories(false),
          listCombos(false),
          listDeliveryRates(false),
          listBanners(false),
          listAllAdminOrders(),
          listCoupons(false),
          listAdminCustomersWithStats(),
          getStoreSettings(),
          getAdminAnalytics()
        ]);
        res.json({
          products: prods,
          categories: cats,
          combos: allCombos,
          deliveryRates: allRates,
          banners: allBanners,
          orders: allOrders,
          coupons: allCoupons,
          customers: allCustomers,
          settings,
          analytics
        });
      } catch {
        res.status(500).json({ error: "Unable to load admin workspace." });
      }
    }
  );
  app2.get(
    "/api/admin/products",
    requireAdmin,
    async (_req, res) => {
      try {
        const prods = await listAllAdminProducts();
        res.json({ products: prods });
      } catch {
        res.status(500).json({ error: "Unable to load products." });
      }
    }
  );
  app2.post(
    "/api/admin/upload-image",
    requireAdmin,
    async (req, res) => {
      try {
        const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "";
        const base64Data = typeof req.body?.base64Data === "string" ? req.body.base64Data : "";
        const extByMime = {
          "image/jpeg": ".jpg",
          "image/jpg": ".jpg",
          "image/png": ".png",
          "image/webp": ".webp"
        };
        const ext = extByMime[mimeType.toLowerCase()];
        if (!ext) {
          return res.status(400).json({
            error: "Only JPG, PNG, and WebP images are supported."
          });
        }
        const cleaned = base64Data.replace(/^data:image\/\w+;base64,/, "");
        const buffer = Buffer.from(cleaned, "base64");
        if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
          return res.status(400).json({
            error: "Image must be non-empty and under 3 MB."
          });
        }
        if (isServerlessRuntime) {
          const normalizedMime = mimeType.toLowerCase() === "image/jpg" ? "image/jpeg" : mimeType.toLowerCase();
          return res.status(201).json({
            imageUrl: `data:${normalizedMime};base64,${buffer.toString("base64")}`
          });
        }
        ensureUploadDir();
        const safeFileName = `${crypto2.randomUUID()}${ext}`;
        const resolvedPath = path2.resolve(UPLOAD_ROOT, safeFileName);
        if (!resolvedPath.startsWith(UPLOAD_ROOT + path2.sep)) {
          return res.status(400).json({ error: "Invalid upload destination." });
        }
        await fs2.promises.writeFile(resolvedPath, buffer);
        res.status(201).json({ imageUrl: `/uploads/${safeFileName}` });
      } catch {
        res.status(500).json({ error: "Image upload failed." });
      }
    }
  );
  app2.post(
    "/api/admin/products",
    requireAdmin,
    async (req, res) => {
      const validation = validateProductPayload(req.body ?? {});
      if (!validation.valid || !validation.data) {
        return res.status(400).json({ error: validation.error ?? "Invalid product payload." });
      }
      try {
        const created = await createAdminProduct(validation.data);
        res.status(201).json({ product: created });
      } catch {
        res.status(500).json({ error: "Unable to publish product." });
      }
    }
  );
  app2.patch(
    "/api/admin/products/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      try {
        const existing = await getProductById(id);
        if (!existing) {
          return res.status(404).json({ error: "Product not found." });
        }
        const merged = {
          sku: req.body?.sku ?? existing.sku,
          name: req.body?.name ?? existing.name,
          gender: req.body?.gender ?? existing.gender,
          categoryId: req.body?.categoryId !== void 0 ? req.body.categoryId : existing.categoryId,
          category: req.body?.category ?? existing.category,
          description: req.body?.description ?? existing.description,
          fabricInfo: req.body?.fabricInfo ?? existing.fabricInfo,
          stitchingDetails: req.body?.stitchingDetails ?? existing.stitchingDetails,
          originalPriceInr: req.body?.originalPriceInr ?? existing.originalPriceInr,
          sellingPriceInr: req.body?.sellingPriceInr ?? existing.sellingPriceInr,
          sizes: req.body?.sizes ?? existing.sizes,
          colors: req.body?.colors ?? existing.colors,
          colorOptions: req.body?.colorOptions ?? existing.colorOptions,
          images: req.body?.images ?? existing.images,
          stockCount: req.body?.stockCount ?? existing.stockCount,
          isNewArrival: req.body?.isNewArrival ?? existing.isNewArrival,
          isBestSeller: req.body?.isBestSeller ?? existing.isBestSeller,
          isTrending: req.body?.isTrending ?? existing.isTrending,
          isTodaysOffer: req.body?.isTodaysOffer ?? existing.isTodaysOffer,
          isBestDeal: req.body?.isBestDeal ?? existing.isBestDeal,
          isSpecialDiscount: req.body?.isSpecialDiscount ?? existing.isSpecialDiscount,
          offerLabel: req.body?.offerLabel ?? existing.offerLabel,
          offerExpiresAt: req.body?.offerExpiresAt !== void 0 ? req.body.offerExpiresAt : existing.offerExpiresAt,
          isActive: req.body?.isActive ?? existing.isActive,
          imageUrl: req.body?.imageUrl ?? existing.imageUrl
        };
        const validation = validateProductPayload(merged);
        if (!validation.valid || !validation.data) {
          return res.status(400).json({ error: validation.error ?? "Invalid update payload." });
        }
        const updated = await updateAdminProduct(id, validation.data);
        res.json({ product: updated });
      } catch {
        res.status(500).json({ error: "Unable to update product." });
      }
    }
  );
  app2.delete(
    "/api/admin/products/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      try {
        const deleted = await deleteAdminProduct(id);
        if (!deleted) {
          return res.status(404).json({ error: "Product not found." });
        }
        res.json({ deletedId: deleted.id });
      } catch {
        res.status(500).json({ error: "Unable to delete product." });
      }
    }
  );
  app2.patch(
    "/api/admin/inventory/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      const stockCount = Number(req.body?.stockCount);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      if (!Number.isInteger(stockCount) || stockCount < 0) {
        return res.status(400).json({ error: "Stock must be 0 or greater." });
      }
      try {
        const updated = await adjustProductStock(id, stockCount);
        if (!updated) {
          return res.status(404).json({ error: "Product not found." });
        }
        res.json({ product: updated });
      } catch {
        res.status(500).json({ error: "Unable to update stock." });
      }
    }
  );
  app2.post(
    "/api/admin/categories",
    requireAdmin,
    async (req, res) => {
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const gender = typeof req.body?.gender === "string" ? req.body.gender.trim().toUpperCase() : "";
      const parentId = req.body?.parentId && Number.isInteger(Number(req.body.parentId)) ? Number(req.body.parentId) : null;
      const imageUrl = typeof req.body?.imageUrl === "string" && isValidImageUrl(req.body.imageUrl) ? req.body.imageUrl.trim() : "";
      const sortOrder = Number(req.body?.sortOrder ?? 50);
      if (name.length < 2) {
        return res.status(400).json({ error: "Category name must be at least 2 characters." });
      }
      if (!isValidGender(gender)) {
        return res.status(400).json({ error: "Gender must be MEN or UNISEX." });
      }
      try {
        const created = await createCategory({
          name,
          gender,
          parentId,
          imageUrl,
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 50
        });
        res.status(201).json({ category: created });
      } catch {
        res.status(500).json({ error: "Unable to create category." });
      }
    }
  );
  app2.patch(
    "/api/admin/categories/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid category ID." });
      }
      try {
        const payload = {};
        if (typeof req.body?.name === "string" && req.body.name.trim()) {
          payload.name = req.body.name.trim();
        }
        if (typeof req.body?.gender === "string") {
          const g = req.body.gender.trim().toUpperCase();
          if (isValidGender(g)) payload.gender = g;
        }
        if (req.body?.parentId !== void 0) {
          payload.parentId = req.body.parentId && Number.isInteger(Number(req.body.parentId)) ? Number(req.body.parentId) : null;
        }
        if (typeof req.body?.imageUrl === "string") {
          payload.imageUrl = isValidImageUrl(req.body.imageUrl) ? req.body.imageUrl.trim() : "";
        }
        if (req.body?.sortOrder !== void 0) {
          payload.sortOrder = Number(req.body.sortOrder);
        }
        if (req.body?.isActive !== void 0) {
          payload.isActive = Boolean(req.body.isActive);
        }
        const updated = await updateCategory(id, payload);
        if (!updated) {
          return res.status(404).json({ error: "Category not found." });
        }
        res.json({ category: updated });
      } catch {
        res.status(500).json({ error: "Unable to update category." });
      }
    }
  );
  app2.delete(
    "/api/admin/categories/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid category ID." });
      }
      try {
        const deleted = await deleteCategory(id);
        if (!deleted) {
          return res.status(404).json({ error: "Category not found." });
        }
        res.json({ deletedId: deleted.id });
      } catch {
        res.status(500).json({ error: "Unable to delete category." });
      }
    }
  );
  app2.post(
    "/api/admin/combos",
    requireAdmin,
    async (req, res) => {
      try {
        const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
        const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        const comboPriceInr = Number(req.body?.comboPriceInr);
        const sizes = Array.isArray(req.body?.sizes) ? req.body.sizes.map(String).filter(Boolean) : ["S", "M", "L", "XL"];
        const colors = Array.isArray(req.body?.colors) ? req.body.colors.map(String).filter(Boolean) : ["Assorted Pack"];
        const stockCount = Number(req.body?.stockCount ?? 20);
        if (name.length < 3) {
          return res.status(400).json({ error: "Combo name must be at least 3 characters." });
        }
        if (!isValidImageUrl(imageUrl)) {
          return res.status(400).json({ error: "Provide a valid image URL for the combo." });
        }
        if (items.length < 2) {
          return res.status(400).json({ error: "Include at least 2 items inside a combo offer." });
        }
        if (!Number.isFinite(comboPriceInr) || comboPriceInr < 50) {
          return res.status(400).json({ error: "Combo price must be at least \u20B950." });
        }
        const created = await createCombo({
          name,
          description: description || `${name} curated pack by Affordable Wear`,
          imageUrl,
          items: items.map((it) => ({
            productId: it?.productId ? Number(it.productId) : null,
            name: String(it?.name || "Item").trim(),
            individualPriceInr: Math.max(0, Number(it?.individualPriceInr || 0))
          })),
          comboPriceInr,
          sizes,
          colors,
          stockCount: Number.isFinite(stockCount) ? stockCount : 20
        });
        res.status(201).json({ combo: created });
      } catch {
        res.status(500).json({ error: "Unable to create combo offer." });
      }
    }
  );
  app2.patch(
    "/api/admin/combos/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid combo ID." });
      }
      try {
        const updated = await updateCombo(id, req.body ?? {});
        if (!updated) {
          return res.status(404).json({ error: "Combo not found." });
        }
        res.json({ combo: updated });
      } catch {
        res.status(500).json({ error: "Unable to update combo." });
      }
    }
  );
  app2.delete(
    "/api/admin/combos/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid combo ID." });
      }
      try {
        const deleted = await deleteCombo(id);
        if (!deleted) {
          return res.status(404).json({ error: "Combo not found." });
        }
        res.json({ deletedId: deleted.id });
      } catch {
        res.status(500).json({ error: "Unable to delete combo." });
      }
    }
  );
  app2.post(
    "/api/admin/delivery-rates",
    requireAdmin,
    async (req, res) => {
      const stateName = typeof req.body?.stateName === "string" ? req.body.stateName.trim() : "";
      const chargeInr = Number(req.body?.chargeInr);
      if (stateName.length < 2) {
        return res.status(400).json({ error: "Enter a valid state name." });
      }
      if (!Number.isFinite(chargeInr) || chargeInr < 0) {
        return res.status(400).json({ error: "Delivery charge must be \u20B90 or more." });
      }
      try {
        const rate = await upsertDeliveryRate({
          stateName,
          chargeInr,
          isDefaultOther: Boolean(req.body?.isDefaultOther),
          isActive: req.body?.isActive === void 0 ? true : Boolean(req.body.isActive)
        });
        res.status(201).json({ rate });
      } catch {
        res.status(500).json({ error: "Unable to save delivery rate." });
      }
    }
  );
  app2.patch(
    "/api/admin/delivery-rates/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid delivery rate ID." });
      }
      try {
        const updated = await updateDeliveryRateById(id, {
          ...typeof req.body?.stateName === "string" ? { stateName: req.body.stateName } : {},
          ...req.body?.chargeInr !== void 0 ? { chargeInr: Number(req.body.chargeInr) } : {},
          ...req.body?.isActive !== void 0 ? { isActive: Boolean(req.body.isActive) } : {}
        });
        if (!updated) {
          return res.status(404).json({ error: "Delivery rate not found." });
        }
        res.json({ rate: updated });
      } catch {
        res.status(500).json({ error: "Unable to update delivery rate." });
      }
    }
  );
  app2.delete(
    "/api/admin/delivery-rates/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid delivery rate ID." });
      }
      try {
        await deleteDeliveryRate(id);
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: "Unable to delete delivery rate." });
      }
    }
  );
  app2.post(
    "/api/admin/banners",
    requireAdmin,
    async (req, res) => {
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
      if (title.length < 3) {
        return res.status(400).json({ error: "Banner title is required." });
      }
      if (!isValidImageUrl(imageUrl)) {
        return res.status(400).json({ error: "Valid banner image URL required." });
      }
      try {
        const banner = await createBanner({
          title,
          subtitle: req.body?.subtitle,
          badgeText: req.body?.badgeText,
          ctaLabel: req.body?.ctaLabel,
          ctaRoute: req.body?.ctaRoute,
          imageUrl,
          placement: req.body?.placement === "PROMO" ? "PROMO" : "HERO",
          sortOrder: Number(req.body?.sortOrder ?? 10)
        });
        res.status(201).json({ banner });
      } catch {
        res.status(500).json({ error: "Unable to create banner." });
      }
    }
  );
  app2.patch(
    "/api/admin/banners/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid banner ID." });
      }
      try {
        const updated = await updateBanner(id, req.body ?? {});
        if (!updated) {
          return res.status(404).json({ error: "Banner not found." });
        }
        res.json({ banner: updated });
      } catch {
        res.status(500).json({ error: "Unable to update banner." });
      }
    }
  );
  app2.delete(
    "/api/admin/banners/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid banner ID." });
      }
      try {
        await deleteBanner(id);
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: "Unable to delete banner." });
      }
    }
  );
  app2.patch(
    "/api/admin/settings",
    requireAdmin,
    async (req, res) => {
      try {
        const updated = await updateStoreSettings({
          ...typeof req.body?.announcementText === "string" ? { announcementText: req.body.announcementText.trim() } : {},
          ...typeof req.body?.storePhone === "string" ? { storePhone: req.body.storePhone.trim() } : {},
          ...typeof req.body?.whatsappNumber === "string" ? { whatsappNumber: req.body.whatsappNumber.trim() } : {},
          ...typeof req.body?.businessEmail === "string" ? { businessEmail: req.body.businessEmail.trim() } : {},
          ...typeof req.body?.instagramUrl === "string" ? { instagramUrl: req.body.instagramUrl.trim() } : {},
          ...typeof req.body?.storeAddress === "string" ? { storeAddress: req.body.storeAddress.trim() } : {},
          ...typeof req.body?.upiId === "string" && req.body.upiId.trim() ? { upiId: req.body.upiId.trim() } : {},
          ...typeof req.body?.upiPayeeName === "string" && req.body.upiPayeeName.trim() ? { upiPayeeName: req.body.upiPayeeName.trim() } : {},
          ...typeof req.body?.storeHours === "string" ? { storeHours: req.body.storeHours.trim() } : {}
        });
        res.json({ settings: updated });
      } catch {
        res.status(500).json({ error: "Unable to update store settings." });
      }
    }
  );
  app2.post(
    "/api/admin/coupons",
    requireAdmin,
    async (req, res) => {
      const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
      const discountPercent = Number(req.body?.discountPercent);
      const minOrderInr = Number(req.body?.minOrderInr ?? 0);
      const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const expiresAt = req.body?.expiresAt ? new Date(String(req.body.expiresAt)) : null;
      if (code.length < 3) {
        return res.status(400).json({ error: "Coupon code must be at least 3 characters." });
      }
      if (!Number.isFinite(discountPercent) || discountPercent < 1 || discountPercent > 80) {
        return res.status(400).json({ error: "Coupon discount must be 1% to 80%." });
      }
      try {
        const created = await createCoupon({
          code,
          discountPercent,
          minOrderInr,
          description,
          expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null
        });
        res.status(201).json({ coupon: created });
      } catch {
        res.status(500).json({ error: "Unable to create coupon (may already exist)." });
      }
    }
  );
  app2.patch(
    "/api/admin/coupons/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid coupon ID." });
      }
      try {
        const updated = await toggleCouponStatus(id, Boolean(req.body?.isActive));
        res.json({ coupon: updated });
      } catch {
        res.status(500).json({ error: "Unable to update coupon." });
      }
    }
  );
  app2.delete(
    "/api/admin/coupons/:id",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid coupon ID." });
      }
      try {
        await deleteCoupon(id);
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: "Unable to delete coupon." });
      }
    }
  );
  app2.get(
    "/api/admin/orders",
    requireAdmin,
    async (_req, res) => {
      try {
        const allOrders = await listAllAdminOrders();
        res.json({ orders: allOrders });
      } catch {
        res.status(500).json({ error: "Unable to load orders." });
      }
    }
  );
  app2.patch(
    "/api/admin/orders/:id/status",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      const status = typeof req.body?.status === "string" ? req.body.status.trim() : "";
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid order ID." });
      }
      if (!isValidOrderStatus(status)) {
        return res.status(400).json({ error: "Invalid order status." });
      }
      try {
        const updated = await updateOrderStatusByAdmin(id, status);
        if (!updated) {
          return res.status(404).json({ error: "Order not found." });
        }
        res.json({ order: updated });
      } catch {
        res.status(500).json({ error: "Unable to update order status." });
      }
    }
  );
  app2.post(
    "/api/admin/offline-sale",
    requireAdmin,
    async (req, res) => {
      try {
        const customerName = typeof req.body?.customerName === "string" ? req.body.customerName : "Walk-In Customer";
        const phone = typeof req.body?.phone === "string" ? req.body.phone : "Store Counter";
        const paymentMethod = req.body?.paymentMethod === "STORE_UPI" ? "STORE_UPI" : "STORE_CASH";
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        if (items.length === 0) {
          return res.status(400).json({ error: "Add at least one item." });
        }
        const order = await recordOfflineStoreSale({
          customerName,
          phone,
          paymentMethod,
          items
        });
        res.status(201).json({ order });
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("ORDER_VALIDATION:")) {
          return res.status(400).json({ error: error.message.replace("ORDER_VALIDATION:", "") });
        }
        res.status(500).json({ error: "Failed to record offline sale." });
      }
    }
  );
  app2.post(
    "/api/customer/auth/register",
    async (req, res) => {
      try {
        const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        if (fullName.length < 2) {
          return res.status(400).json({ error: "Please enter your full name." });
        }
        if (!validateEmailFormat(email)) {
          return res.status(400).json({ error: "Please enter a valid email address." });
        }
        const passwordIssue = validatePasswordStrength(password);
        if (passwordIssue) {
          return res.status(400).json({ error: passwordIssue });
        }
        const existing = await getCustomerByEmail(email);
        if (existing) {
          return res.status(409).json({ error: "An account with this email already exists." });
        }
        const { rawToken, tokenHash, expiresAt } = createEmailVerificationToken();
        const created = await createCustomerAccount({
          email,
          fullName,
          passwordHash: hashPassword(password),
          verificationTokenHash: tokenHash,
          verificationExpiresAt: expiresAt
        });
        const token = signSessionToken({
          sub: created.id,
          email: created.email,
          fullName: created.fullName,
          role: "customer"
        });
        res.status(201).json({
          token,
          customer: {
            id: created.id,
            email: created.email,
            fullName: created.fullName,
            phone: created.phone,
            savedAddresses: created.savedAddresses,
            emailVerified: created.emailVerified,
            role: "customer"
          },
          verificationToken: rawToken
        });
      } catch {
        res.status(500).json({ error: "Registration failed." });
      }
    }
  );
  app2.post("/api/customer/auth/login", async (req, res) => {
    try {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required." });
      }
      const customer = await getCustomerByEmail(email);
      if (!customer || !customer.passwordHash || !verifyPassword(password, customer.passwordHash)) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      const token = signSessionToken({
        sub: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        role: "customer"
      });
      res.json({
        token,
        customer: {
          id: customer.id,
          email: customer.email,
          fullName: customer.fullName,
          phone: customer.phone,
          savedAddresses: customer.savedAddresses,
          emailVerified: customer.emailVerified,
          role: "customer"
        }
      });
    } catch {
      res.status(500).json({ error: "Sign in failed." });
    }
  });
  app2.post(
    "/api/customer/auth/firebase-google",
    async (req, res) => {
      const idToken = typeof req.body?.idToken === "string" ? req.body.idToken : "";
      if (!idToken) {
        return res.status(400).json({ error: "Missing Google ID token." });
      }
      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(idToken);
      } catch (err) {
        console.error("Customer Google token verification failed:", err);
        return res.status(401).json({ error: "Google sign-in verification failed." });
      }
      if (!decoded.email) {
        return res.status(400).json({ error: "Google account has no verified email." });
      }
      try {
        const customer = await upsertGoogleCustomer({
          firebaseUid: decoded.uid,
          email: decoded.email,
          fullName: decoded.name || decoded.email.split("@")[0]
        });
        const token = signSessionToken({
          sub: customer.id,
          email: customer.email,
          fullName: customer.fullName,
          role: "customer"
        });
        res.json({
          token,
          customer: {
            id: customer.id,
            email: customer.email,
            fullName: customer.fullName,
            phone: customer.phone,
            savedAddresses: customer.savedAddresses,
            emailVerified: customer.emailVerified,
            role: "customer"
          }
        });
      } catch (err) {
        console.error("Customer Google account upsert failed:", err);
        res.status(500).json({ error: "Unable to complete Google sign-in right now." });
      }
    }
  );
  app2.post(
    "/api/customer/auth/verify-email",
    async (req, res) => {
      try {
        const rawToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
        if (!rawToken) {
          return res.status(400).json({ error: "Verification token is required." });
        }
        const result = await verifyCustomerByTokenHash(
          hashVerificationToken(rawToken)
        );
        if (result.status !== "verified") {
          return res.status(400).json({ error: "Invalid or expired verification token." });
        }
        res.json({
          verified: true,
          customer: {
            id: result.customer.id,
            email: result.customer.email,
            fullName: result.customer.fullName,
            phone: result.customer.phone,
            savedAddresses: result.customer.savedAddresses,
            emailVerified: result.customer.emailVerified,
            role: "customer"
          }
        });
      } catch {
        res.status(500).json({ error: "Email verification failed." });
      }
    }
  );
  app2.post(
    "/api/customer/auth/resend-verification",
    requireCustomer,
    async (req, res) => {
      try {
        const customer = await getCustomerById(req.customer.sub);
        if (!customer) {
          return res.status(404).json({ error: "Customer not found." });
        }
        if (customer.emailVerified) {
          return res.json({ alreadyVerified: true });
        }
        const { rawToken, tokenHash, expiresAt } = createEmailVerificationToken();
        await updateCustomerVerificationToken(customer.id, tokenHash, expiresAt);
        res.json({ verificationToken: rawToken });
      } catch {
        res.status(500).json({ error: "Unable to resend verification." });
      }
    }
  );
  app2.patch(
    "/api/customer/profile",
    requireCustomer,
    async (req, res) => {
      try {
        const updated = await updateCustomerProfile(req.customer.sub, {
          ...typeof req.body?.fullName === "string" ? { fullName: req.body.fullName } : {},
          ...typeof req.body?.phone === "string" ? { phone: req.body.phone } : {},
          ...Array.isArray(req.body?.savedAddresses) ? { savedAddresses: req.body.savedAddresses } : {}
        });
        if (!updated) {
          return res.status(404).json({ error: "Customer not found." });
        }
        res.json({
          customer: {
            id: updated.id,
            email: updated.email,
            fullName: updated.fullName,
            phone: updated.phone,
            savedAddresses: updated.savedAddresses,
            emailVerified: updated.emailVerified,
            role: "customer"
          }
        });
      } catch {
        res.status(500).json({ error: "Unable to update profile." });
      }
    }
  );
  app2.get(
    "/api/customer/wishlist",
    requireCustomer,
    async (req, res) => {
      try {
        const items = await getCustomerWishlist(req.customer.sub);
        res.json({ items });
      } catch {
        res.status(500).json({ error: "Unable to load wishlist." });
      }
    }
  );
  app2.post(
    "/api/customer/wishlist/:productId",
    requireCustomer,
    async (req, res) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      try {
        await addCustomerWishlistItem(req.customer.sub, productId);
        const items = await getCustomerWishlist(req.customer.sub);
        res.status(201).json({ items });
      } catch {
        res.status(500).json({ error: "Unable to update wishlist." });
      }
    }
  );
  app2.delete(
    "/api/customer/wishlist/:productId",
    requireCustomer,
    async (req, res) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      try {
        await removeCustomerWishlistItem(req.customer.sub, productId);
        const items = await getCustomerWishlist(req.customer.sub);
        res.json({ items });
      } catch {
        res.status(500).json({ error: "Unable to update wishlist." });
      }
    }
  );
  app2.get(
    "/api/customer/orders",
    requireCustomer,
    async (req, res) => {
      try {
        const customerOrders = await getCustomerOrders(req.customer.sub);
        res.json({ orders: customerOrders });
      } catch {
        res.status(500).json({ error: "Unable to load orders." });
      }
    }
  );
  app2.get(
    "/api/customer/orders/:id",
    requireCustomer,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid order ID." });
      }
      try {
        const order = await getCustomerOrderById(req.customer.sub, id);
        if (!order) {
          return res.status(404).json({ error: "Order not found." });
        }
        res.json({ order });
      } catch {
        res.status(500).json({ error: "Unable to load order." });
      }
    }
  );
  app2.post(
    "/api/customer/orders/upi-intent",
    async (req, res) => {
      try {
        const shippingState = typeof req.body?.shippingState === "string" ? req.body.shippingState.trim() : "";
        const couponCode = typeof req.body?.couponCode === "string" ? req.body.couponCode.trim() : "";
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
        if (!shippingState) {
          return res.status(400).json({ error: "Select your delivery state." });
        }
        if (rawItems.length === 0) {
          return res.status(400).json({ error: "Your cart is empty." });
        }
        const parsedItems = rawItems.map((item) => ({
          itemType: item?.itemType === "COMBO" ? "COMBO" : "PRODUCT",
          productId: item?.productId ? Number(item.productId) : null,
          comboId: item?.comboId ? Number(item.comboId) : null,
          selectedSize: String(item?.selectedSize || "").trim(),
          selectedColor: String(item?.selectedColor || "").trim(),
          quantity: Number(item?.quantity)
        }));
        const quote = await calculateOrderQuote({
          shippingState,
          couponCode,
          items: parsedItems
        });
        const referenceId = `AW${Date.now().toString(36).toUpperCase()}`;
        res.json({
          ...quote,
          merchantUpiId: "",
          payeeName: OFFICIAL_UPI_PAYEE_NAME,
          upiUri: "",
          qrDataUrl: OFFICIAL_UPI_SCANNER_URL,
          scannerImageUrl: OFFICIAL_UPI_SCANNER_URL,
          referenceId
        });
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("ORDER_VALIDATION:")) {
          return res.status(400).json({ error: error.message.replace("ORDER_VALIDATION:", "") });
        }
        res.status(500).json({ error: "Unable to generate UPI payment QR." });
      }
    }
  );
  app2.post(
    "/api/customer/orders",
    async (req, res) => {
      try {
        const claims = extractOptionalCustomerClaims(req);
        const signedInCustomer = claims ? await getCustomerById(claims.sub) : null;
        const customerName = typeof req.body?.customerName === "string" ? req.body.customerName.trim() : signedInCustomer?.fullName || "";
        const shippingAddress = typeof req.body?.shippingAddress === "string" ? req.body.shippingAddress.trim() : "";
        const shippingCity = typeof req.body?.shippingCity === "string" ? req.body.shippingCity.trim() : "";
        const rawDistrict = typeof req.body?.shippingDistrict === "string" ? req.body.shippingDistrict.trim() : "";
        const shippingDistrict = rawDistrict || shippingCity;
        const shippingState = typeof req.body?.shippingState === "string" ? req.body.shippingState.trim() : "";
        const shippingPostalCode = typeof req.body?.shippingPostalCode === "string" ? req.body.shippingPostalCode.trim() : "";
        const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
        const phoneDigits = phone.replace(/\D/g, "");
        const paymentMethodRaw = typeof req.body?.paymentMethod === "string" ? req.body.paymentMethod.trim().toUpperCase() : "";
        if (paymentMethodRaw !== "UPI") {
          return res.status(400).json({
            error: "Only UPI payments are accepted on Affordable Wear. Cash on Delivery and Cards are disabled."
          });
        }
        const paymentRef = typeof req.body?.paymentRef === "string" ? req.body.paymentRef.trim() : "";
        const rawPaymentScreenshotUrl = typeof req.body?.paymentScreenshotUrl === "string" ? req.body.paymentScreenshotUrl.trim() : "";
        const screenshotCheck = validatePaymentScreenshot(
          rawPaymentScreenshotUrl
        );
        if (!screenshotCheck.valid) {
          return res.status(400).json({
            error: screenshotCheck.error || "Please attach your UPI payment screenshot before confirming your order."
          });
        }
        const expectedTotalInr = req.body?.expectedTotalInr !== void 0 ? Number(req.body.expectedTotalInr) : void 0;
        const couponCode = typeof req.body?.couponCode === "string" ? req.body.couponCode.trim() : "";
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
        if (customerName.length < 2) {
          return res.status(400).json({
            error: "Full Name (minimum 2 characters) is required."
          });
        }
        if (phoneDigits.length < 10) {
          return res.status(400).json({
            error: "A valid 10-digit Mobile Number is required."
          });
        }
        if (shippingAddress.length < 5 || shippingCity.length < 2 || shippingDistrict.length < 2 || shippingState.length < 2 || shippingPostalCode.length < 5) {
          return res.status(400).json({
            error: "Complete Delivery Address (House/Street, City, District, State, PIN Code) is required."
          });
        }
        if (rawItems.length === 0) {
          return res.status(400).json({ error: "Your cart is empty." });
        }
        const parsedItems = rawItems.map((item) => ({
          itemType: item?.itemType === "COMBO" ? "COMBO" : "PRODUCT",
          productId: item?.productId ? Number(item.productId) : null,
          comboId: item?.comboId ? Number(item.comboId) : null,
          selectedSize: String(item?.selectedSize || "").trim(),
          selectedColor: String(item?.selectedColor || "").trim(),
          quantity: Number(item?.quantity)
        }));
        for (const item of parsedItems) {
          const hasRef = item.itemType === "COMBO" && Number.isInteger(item.comboId) && Number(item.comboId) > 0 || item.itemType === "PRODUCT" && Number.isInteger(item.productId) && Number(item.productId) > 0;
          if (!hasRef || !Number.isInteger(item.quantity) || item.quantity <= 0 || !item.selectedSize || !item.selectedColor) {
            return res.status(400).json({ error: "Invalid item in shopping cart." });
          }
        }
        const order = await createCustomerOrder({
          customerId: signedInCustomer ? signedInCustomer.id : null,
          customerEmail: signedInCustomer ? signedInCustomer.email : "guest@affordablewear.in",
          customerName,
          shippingAddress,
          shippingCity,
          shippingDistrict,
          shippingState,
          shippingPostalCode,
          phone,
          paymentMethod: "UPI",
          paymentRef,
          paymentScreenshotUrl: screenshotCheck.normalized,
          expectedTotalInr,
          couponCode,
          items: parsedItems
        });
        res.status(201).json({ order });
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("ORDER_VALIDATION:")) {
          return res.status(400).json({ error: error.message.replace("ORDER_VALIDATION:", "") });
        }
        res.status(500).json({ error: "Order placement failed." });
      }
    }
  );
  app2.post(
    "/api/customer/orders/:id/return-exchange",
    requireCustomer,
    async (req, res) => {
      const orderId = Number(req.params.id);
      const type = req.body?.type === "Exchange Requested" ? "Exchange Requested" : "Return Requested";
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ error: "Invalid order ID." });
      }
      if (reason.length < 5) {
        return res.status(400).json({ error: "Please provide a reason for return or exchange." });
      }
      try {
        const updated = await requestCustomerReturnOrExchange({
          customerId: req.customer.sub,
          orderId,
          type,
          reason
        });
        if (!updated) {
          return res.status(404).json({ error: "Order not found." });
        }
        res.json({ order: updated });
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("ORDER_VALIDATION:")) {
          return res.status(400).json({ error: error.message.replace("ORDER_VALIDATION:", "") });
        }
        res.status(500).json({ error: "Unable to submit request." });
      }
    }
  );
  app2.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app2.use(
    (err, _req, res, _next) => {
      console.error("Unhandled API error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error." });
      }
    }
  );
  return app2;
}

// src/vercelEntry.ts
function normalizeVercelApiUrl(rawUrl) {
  const parsed = new URL(rawUrl || "/", "http://localhost");
  const awPath = parsed.searchParams.get("__aw_path");
  parsed.searchParams.delete("__aw_path");
  const qs = parsed.searchParams.toString();
  const suffix = qs ? `?${qs}` : "";
  if (awPath !== null) {
    const cleanPath = awPath.replace(/^\/+/, "");
    return `/api/${cleanPath}${suffix}`;
  }
  if (parsed.pathname === "/api/index" || parsed.pathname === "/api/index.cjs") {
    return `/api${suffix}`;
  }
  if (!parsed.pathname.startsWith("/api")) {
    return `/api${parsed.pathname.startsWith("/") ? "" : "/"}${parsed.pathname}${suffix}`;
  }
  return `${parsed.pathname}${suffix}`;
}
var config = {
  api: {
    bodyParser: false
  }
};
var app = createApiApp();
function handler(req, res) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once("finish", done);
    res.once("close", done);
    try {
      req.url = normalizeVercelApiUrl(req.url || "/api");
      app(req, res);
    } catch (err) {
      console.error("Vercel API handler error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal API gateway error." });
      } else {
        res.end();
      }
      done();
    }
  });
}
export {
  config,
  handler as default,
  normalizeVercelApiUrl
};
