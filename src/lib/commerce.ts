export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Exchange Requested',
  'Returned',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ['UPI', 'RAZORPAY', 'COD'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const GENDERS = ['MEN', 'WOMEN', 'UNISEX'] as const;
export type ProductGender = (typeof GENDERS)[number];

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

export interface CartItem {
  productId: number;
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

export function calculateCartPricing(params: {
  items: Array<{
    originalPriceInr: number;
    sellingPriceInr: number;
    quantity: number;
  }>;
  couponDiscountPercent?: number;
  freeShippingThresholdInr?: number;
  deliveryChargeInr?: number;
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
  const threshold = params.freeShippingThresholdInr ?? 999;
  const baseDelivery = params.deliveryChargeInr ?? 79;
  const deliveryChargeInr =
    totalUnits === 0 || afterCoupon >= threshold ? 0 : baseDelivery;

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
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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
    return { valid: false, error: 'Select MEN, WOMEN, or UNISEX.' };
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
