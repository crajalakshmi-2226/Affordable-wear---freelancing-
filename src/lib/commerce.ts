export const PRIMARY_ORDER_STATUSES = [
  'Order Placed',
  'Payment Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Exchange Requested',
  'Returned',
] as const;

export const ORDER_STATUSES = [
  ...PRIMARY_ORDER_STATUSES,
  'Pending',
  'Confirmed',
  'Packed',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ['UPI'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const GENDERS = ['MEN', 'UNISEX'] as const;
export type ProductGender = (typeof GENDERS)[number];

export const PRIMARY_OWNER_EMAIL = 'awtenkasi@gmail.com';

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/IMG-20261130-WA0001_00d5b94d.jpg';

export const OFFICIAL_UPI_SCANNER_URL =
  '/assets/aistudio/IMG-20261202-WA0001_37dcdf59.jpg';

export const OFFICIAL_UPI_PAYEE_NAME = 'DHANASEKARAN';

export function isAllowedCorsOrigin(
  origin: string,
  allowedOriginsEnv = '',
  appUrlEnv = ''
): boolean {
  const trimmed = origin.trim();
  if (!trimmed || trimmed === '*') return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (parsed.origin !== trimmed) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') {
    return true;
  }
  if (
    parsed.protocol === 'https:' &&
    (host.endsWith('.vercel.app') || host.endsWith('.run.app'))
  ) {
    return true;
  }

  const extraOrigins: string[] = [];
  if (appUrlEnv.trim()) {
    try {
      extraOrigins.push(new URL(appUrlEnv.trim()).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  if (allowedOriginsEnv.trim()) {
    for (const candidate of allowedOriginsEnv.split(',')) {
      const cleaned = candidate.trim();
      if (!cleaned || cleaned === '*') continue;
      try {
        extraOrigins.push(new URL(cleaned).origin);
      } catch {
        // Ignore malformed entry
      }
    }
  }

  return extraOrigins.includes(parsed.origin);
}

export const INDIAN_STATES = [
  'Tamil Nadu',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const;

export interface ProductColorOption {
  name: string;
  hex: string;
  imageUrl?: string;
}

export interface ProductImageItem {
  url: string;
  label: string;
}

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  gender: ProductGender;
  parentId: number | null;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductRecord {
  id: number;
  sku: string;
  name: string;
  slug: string;
  gender: ProductGender;
  categoryId: number | null;
  category: string;
  description: string;
  fabricInfo: string;
  stitchingDetails: string;
  originalPriceInr: number;
  sellingPriceInr: number;
  priceCents: number;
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
  offerExpiresAt: string | Date | null;
  isActive: boolean;
  imageUrl: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface ComboItemSpec {
  productId?: number | null;
  name: string;
  individualPriceInr: number;
}

export interface ComboRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  items: ComboItemSpec[];
  individualTotalInr: number;
  comboPriceInr: number;
  savingsInr: number;
  discountPercent: number;
  sizes: string[];
  colors: string[];
  stockCount: number;
  isActive: boolean;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface DeliveryRateRecord {
  id: number;
  stateName: string;
  chargeInr: number;
  isDefaultOther: boolean;
  isActive: boolean;
}

export interface BannerRecord {
  id: number;
  title: string;
  subtitle: string;
  badgeText: string;
  ctaLabel: string;
  ctaRoute: string;
  imageUrl: string;
  placement: 'HERO' | 'PROMO';
  sortOrder: number;
  isActive: boolean;
}

export interface CartItem {
  itemType: 'PRODUCT' | 'COMBO';
  productId: number | null;
  comboId: number | null;
  sku: string;
  name: string;
  imageUrl: string;
  originalPriceInr: number;
  sellingPriceInr: number;
  discountPercent: number;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
  maxStock: number;
}

export function computeDiscountPercent(
  originalPriceInr: number,
  sellingPriceInr: number
): number {
  if (originalPriceInr <= 0 || sellingPriceInr >= originalPriceInr) {
    return 0;
  }
  return Math.round(
    ((originalPriceInr - sellingPriceInr) / originalPriceInr) * 100
  );
}

/**
 * State-based flat delivery charge logic:
 * - Tamil Nadu => ₹49 (or active configured rate for Tamil Nadu)
 * - Any other Indian state => ₹80 (or active configured state rate / default other-state rate)
 * Flat per order regardless of subtotal; never applies both rates.
 */
export function calculateStateDeliveryCharge(
  stateName: string,
  configuredRates: DeliveryRateRecord[] = []
): number {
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

  if (normalized === 'tamil nadu' || normalized === 'tn') {
    return 49;
  }

  const defaultOther = activeRates.find((r) => r.isDefaultOther);
  if (defaultOther) {
    return Math.max(0, Math.round(defaultOther.chargeInr));
  }

  return 80;
}

export function calculateCartPricing(params: {
  items: Array<{
    originalPriceInr: number;
    sellingPriceInr: number;
    quantity: number;
  }>;
  couponDiscountPercent?: number;
  shippingState?: string;
  deliveryRates?: DeliveryRateRecord[];
}): {
  mrpTotalInr: number;
  sellingSubtotalInr: number;
  productSavingsInr: number;
  couponDiscountInr: number;
  deliveryChargeInr: number;
  finalTotalInr: number;
  totalUnits: number;
} {
  let mrpTotalInr = 0;
  let sellingSubtotalInr = 0;
  let totalUnits = 0;

  for (const item of params.items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    const mrp = Math.max(0, Math.round(item.originalPriceInr));
    const sell = Math.max(0, Math.round(item.sellingPriceInr));
    mrpTotalInr += mrp * qty;
    sellingSubtotalInr += sell * qty;
    totalUnits += qty;
  }

  const productSavingsInr = Math.max(0, mrpTotalInr - sellingSubtotalInr);
  const couponPct = Math.min(
    80,
    Math.max(0, Math.round(params.couponDiscountPercent ?? 0))
  );
  const couponDiscountInr =
    couponPct > 0 ? Math.round((sellingSubtotalInr * couponPct) / 100) : 0;

  const afterCoupon = Math.max(0, sellingSubtotalInr - couponDiscountInr);
  const deliveryChargeInr =
    totalUnits === 0
      ? 0
      : calculateStateDeliveryCharge(
          params.shippingState || 'Tamil Nadu',
          params.deliveryRates || []
        );

  return {
    mrpTotalInr,
    sellingSubtotalInr,
    productSavingsInr,
    couponDiscountInr,
    deliveryChargeInr,
    finalTotalInr: afterCoupon + deliveryChargeInr,
    totalUnits,
  };
}

export function validateUpiTransactionRef(ref: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const cleaned = ref.trim().toUpperCase().replace(/[\s:-]+/g, '');
  if (!cleaned) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Enter your 12-digit UPI UTR / Transaction Reference ID.',
    };
  }
  if (!/^[A-Z0-9]{10,35}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error:
        'UPI UTR / Transaction Reference must be 10 to 35 alphanumeric characters (for example a 12-digit UTR number).',
    };
  }
  return { valid: true, normalized: cleaned };
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amountInr: number;
  transactionNote: string;
  trRef: string;
}): string {
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim() || 'Affordable Wear',
    am: Number(params.amountInr).toFixed(2),
    cu: 'INR',
    tr: params.trRef.trim(),
    tn: params.transactionNote.trim(),
  });
  return `upi://pay?${query.toString()}`;
}

export function formatInr(amountInr: number): string {
  return `₹${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(amountInr))}`;
}

export function slugifyText(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  if (
    /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    ) &&
    trimmed.length <= 4_500_000
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validatePaymentScreenshot(value: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error:
        'Please attach your UPI payment screenshot before confirming your order.',
    };
  }

  if (
    /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]{20,}$/i.test(
      trimmed
    )
  ) {
    if (trimmed.length > 4_500_000) {
      return {
        valid: false,
        normalized: '',
        error:
          'Payment screenshot file is too large. Please upload an image under 3 MB.',
      };
    }
    return { valid: true, normalized: trimmed };
  }

  if (
    (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) &&
    !trimmed.includes('..') &&
    !/[<>"'\s]/.test(trimmed)
  ) {
    return { valid: true, normalized: trimmed };
  }

  return {
    valid: false,
    normalized: '',
    error:
      'Invalid payment screenshot format. Please attach a valid PNG, JPG, or WebP payment screenshot.',
  };
}

export function computeUnreadOrderIds<
  T extends { id: number; channel?: string },
>(orders: T[], acknowledgedIds: number[]): number[] {
  const seen = new Set(acknowledgedIds);
  return orders
    .filter((o) => (o.channel ? o.channel === 'ONLINE' : true) && !seen.has(o.id))
    .map((o) => o.id);
}

const PAYMENT_PROOF_PREFIX = 'AWPROOF::';

export function encodePaymentProofField(
  paymentRef: string,
  paymentScreenshotUrl: string
): string {
  const cleanRef = (paymentRef || '').trim() || 'SCREENSHOT-ATTACHED';
  const cleanProof = (paymentScreenshotUrl || '').trim();
  if (!cleanProof) return cleanRef;
  return `${PAYMENT_PROOF_PREFIX}${cleanRef}::${cleanProof}`;
}

export function decodePaymentProofField(rawStoredRef: string): {
  paymentRef: string;
  paymentScreenshotUrl: string;
} {
  const raw = typeof rawStoredRef === 'string' ? rawStoredRef : '';
  if (!raw.startsWith(PAYMENT_PROOF_PREFIX)) {
    return { paymentRef: raw, paymentScreenshotUrl: '' };
  }
  const rest = raw.slice(PAYMENT_PROOF_PREFIX.length);
  const sepIndex = rest.indexOf('::');
  if (sepIndex < 0) {
    return { paymentRef: rest || 'SCREENSHOT-ATTACHED', paymentScreenshotUrl: '' };
  }
  const paymentRef = rest.slice(0, sepIndex).trim() || 'SCREENSHOT-ATTACHED';
  const paymentScreenshotUrl = rest.slice(sepIndex + 2).trim();
  return { paymentRef, paymentScreenshotUrl };
}

export function validateEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include both letters and numbers.';
  }
  return null;
}

export function isValidOrderStatus(status: string): status is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(status);
}

export const ORDER_TRACK_STAGES = [
  'Order Placed',
  'Payment Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

export function resolveOrderStageIndex(status: string): number {
  const direct = (ORDER_TRACK_STAGES as readonly string[]).indexOf(status);
  if (direct >= 0) return direct;
  if (status === 'Pending') return 0;
  if (status === 'Confirmed') return 1;
  if (status === 'Packed') return 2;
  return 0;
}

export function normalizeOrderTrackingCode(input: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const cleaned = input
    .trim()
    .replace(/^#+/, '')
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!cleaned) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter your Order ID (for example AW-2026-123456).',
    };
  }
  if (!/^[A-Z0-9-]{4,40}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error:
        'Order ID should only include letters, numbers, and hyphens (e.g. AW-2026-123456).',
    };
  }
  return { valid: true, normalized: cleaned };
}

export function maskRecipientName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Customer';
  return trimmed
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 2) return `${part.charAt(0)}*`;
      return `${part.slice(0, 2)}${'*'.repeat(Math.min(4, part.length - 2))}`;
    })
    .join(' ');
}

export function maskStreetAddress(address: string): string {
  const trimmed = address.trim();
  if (!trimmed) return 'Verified Delivery Address';
  if (trimmed.length <= 6) return '***';
  return `*** ${trimmed.slice(-Math.min(12, Math.floor(trimmed.length / 2)))}`;
}

export function getOrderTrackingSummary(
  status: string,
  shippingState: string
): {
  stageIndex: number;
  progressPercent: number;
  headline: string;
  detail: string;
  isException: boolean;
  deliveryWindow: string;
} {
  const normalizedState = shippingState.trim().toLowerCase();
  const deliveryWindow =
    normalizedState === 'tamil nadu' || normalizedState === 'tn'
      ? '2–4 Business Days (Tamil Nadu Express)'
      : '4–7 Business Days (Interstate Courier)';

  if (status === 'Cancelled') {
    return {
      stageIndex: -1,
      progressPercent: 0,
      headline: 'Order Cancelled',
      detail: 'This order was cancelled. Contact our Tenkasi desk for refund support.',
      isException: true,
      deliveryWindow,
    };
  }
  if (
    status === 'Return Requested' ||
    status === 'Exchange Requested' ||
    status === 'Returned'
  ) {
    return {
      stageIndex: 5,
      progressPercent: 100,
      headline: status,
      detail:
        status === 'Returned'
          ? 'Your return has been completed at our Tenkasi facility.'
          : 'Your request is logged with our Tenkasi store team for pickup/exchange.',
      isException: true,
      deliveryWindow,
    };
  }

  const stageIndex = resolveOrderStageIndex(status);
  const progressPercent = Math.round(
    ((stageIndex + 1) / ORDER_TRACK_STAGES.length) * 100
  );

  const stageDescriptions: Record<number, { headline: string; detail: string }> = {
    0: {
      headline: 'Order Placed',
      detail: 'Your order is logged and queued at Affordable Wear Tenkasi.',
    },
    1: {
      headline: 'Payment Confirmed',
      detail: 'UPI payment has been verified and confirmed for dispatch.',
    },
    2: {
      headline: 'Processing & Packing',
      detail: 'Your garments are quality-checked, steamed, and packed securely.',
    },
    3: {
      headline: 'Shipped from Tenkasi',
      detail: 'Your parcel has been handed over to our delivery courier.',
    },
    4: {
      headline: 'Out for Delivery',
      detail: 'Your package is with the local delivery partner in your area.',
    },
    5: {
      headline: 'Delivered',
      detail: 'Your Affordable Wear package has been delivered.',
    },
  };

  const info = stageDescriptions[stageIndex] || stageDescriptions[0];
  return {
    stageIndex,
    progressPercent,
    headline: info.headline,
    detail: info.detail,
    isException: false,
    deliveryWindow,
  };
}

export function isValidGender(gender: string): gender is ProductGender {
  return (GENDERS as readonly string[]).includes(gender);
}

export interface ProductPayloadInput {
  sku?: unknown;
  name?: unknown;
  gender?: unknown;
  categoryId?: unknown;
  category?: unknown;
  description?: unknown;
  fabricInfo?: unknown;
  stitchingDetails?: unknown;
  originalPriceInr?: unknown;
  sellingPriceInr?: unknown;
  sizes?: unknown;
  colors?: unknown;
  colorOptions?: unknown;
  images?: unknown;
  stockCount?: unknown;
  isNewArrival?: unknown;
  isBestSeller?: unknown;
  isTrending?: unknown;
  isTodaysOffer?: unknown;
  isBestDeal?: unknown;
  isSpecialDiscount?: unknown;
  offerLabel?: unknown;
  offerExpiresAt?: unknown;
  isActive?: unknown;
  imageUrl?: unknown;
}

export function validateProductPayload(input: ProductPayloadInput): {
  valid: boolean;
  error?: string;
  data?: {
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
  };
} {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 150) {
    return { valid: false, error: 'Product name must be 2 to 150 characters.' };
  }

  const genderRaw =
    typeof input.gender === 'string' ? input.gender.trim().toUpperCase() : '';
  if (!isValidGender(genderRaw)) {
    return { valid: false, error: 'Select MEN or UNISEX.' };
  }

  const category =
    typeof input.category === 'string' ? input.category.trim() : '';
  if (!category) {
    return { valid: false, error: 'Category is required.' };
  }

  const categoryId =
    input.categoryId !== null &&
    input.categoryId !== undefined &&
    Number.isInteger(Number(input.categoryId))
      ? Number(input.categoryId)
      : null;

  const description =
    typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length < 8) {
    return {
      valid: false,
      error: 'Product description must be at least 8 characters.',
    };
  }

  const originalPriceInr = Math.round(Number(input.originalPriceInr));
  const sellingPriceInr = Math.round(Number(input.sellingPriceInr));
  if (!Number.isFinite(originalPriceInr) || originalPriceInr < 50) {
    return { valid: false, error: 'Original price must be at least ₹50.' };
  }
  if (
    !Number.isFinite(sellingPriceInr) ||
    sellingPriceInr < 50 ||
    sellingPriceInr > originalPriceInr
  ) {
    return {
      valid: false,
      error: 'Selling price must be between ₹50 and the Original MRP.',
    };
  }

  const discountPercent = computeDiscountPercent(
    originalPriceInr,
    sellingPriceInr
  );

  const sizes = Array.isArray(input.sizes)
    ? input.sizes
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean)
    : [];
  if (sizes.length === 0) {
    return { valid: false, error: 'Select at least one size.' };
  }

  const colorOptions: ProductColorOption[] = Array.isArray(input.colorOptions)
    ? input.colorOptions
        .filter((c) => c && typeof c.name === 'string' && c.name.trim())
        .map((c) => ({
          name: String(c.name).trim(),
          hex: typeof c.hex === 'string' && c.hex.trim() ? c.hex.trim() : '#18181B',
          imageUrl:
            typeof c.imageUrl === 'string' && isValidImageUrl(c.imageUrl)
              ? c.imageUrl.trim()
              : undefined,
        }))
    : [];

  const colorsFromArray = Array.isArray(input.colors)
    ? input.colors
        .map((c) => (typeof c === 'string' ? c.trim() : ''))
        .filter(Boolean)
    : [];

  const colors = Array.from(
    new Set([
      ...colorsFromArray,
      ...colorOptions.map((c) => c.name),
    ])
  );
  if (colors.length === 0) {
    return { valid: false, error: 'Specify at least one colour.' };
  }

  const images: ProductImageItem[] = Array.isArray(input.images)
    ? input.images
        .filter(
          (img) => img && typeof img.url === 'string' && isValidImageUrl(img.url)
        )
        .map((img, i) => ({
          url: String(img.url).trim(),
          label:
            typeof img.label === 'string' && img.label.trim()
              ? img.label.trim()
              : `View ${i + 1}`,
        }))
    : [];

  const primaryUrl =
    typeof input.imageUrl === 'string' && isValidImageUrl(input.imageUrl)
      ? input.imageUrl.trim()
      : images[0]?.url || '';

  if (!primaryUrl) {
    return {
      valid: false,
      error: 'Upload or select at least one valid product image.',
    };
  }

  if (images.length === 0) {
    images.push({ url: primaryUrl, label: 'Front Model View' });
  }

  const stockCount = Number(input.stockCount);
  if (!Number.isInteger(stockCount) || stockCount < 0) {
    return {
      valid: false,
      error: 'Stock count must be a non-negative whole number.',
    };
  }

  let offerExpiresAt: Date | null = null;
  if (input.offerExpiresAt) {
    const parsed = new Date(String(input.offerExpiresAt));
    if (!Number.isNaN(parsed.getTime())) {
      offerExpiresAt = parsed;
    }
  }

  const skuRaw =
    typeof input.sku === 'string' && input.sku.trim()
      ? input.sku.trim().toUpperCase()
      : `AW-${genderRaw.charAt(0)}-${Date.now().toString(36).toUpperCase().slice(-5)}`;

  return {
    valid: true,
    data: {
      sku: skuRaw,
      name,
      gender: genderRaw,
      categoryId,
      category,
      description,
      fabricInfo:
        typeof input.fabricInfo === 'string' ? input.fabricInfo.trim() : '',
      stitchingDetails:
        typeof input.stitchingDetails === 'string'
          ? input.stitchingDetails.trim()
          : '',
      originalPriceInr,
      sellingPriceInr,
      discountPercent,
      sizes: Array.from(new Set(sizes)),
      colors,
      colorOptions:
        colorOptions.length > 0
          ? colorOptions
          : colors.map((c) => ({ name: c, hex: '#18181B' })),
      images,
      stockCount,
      isNewArrival: Boolean(input.isNewArrival),
      isBestSeller: Boolean(input.isBestSeller),
      isTrending: Boolean(input.isTrending),
      isTodaysOffer: Boolean(input.isTodaysOffer),
      isBestDeal: Boolean(input.isBestDeal),
      isSpecialDiscount: Boolean(input.isSpecialDiscount),
      offerLabel:
        typeof input.offerLabel === 'string' ? input.offerLabel.trim() : '',
      offerExpiresAt,
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      imageUrl: primaryUrl,
    },
  };
}
