import type {
  BannerRecord,
  CartItem,
  CategoryRecord,
  ComboItemSpec,
  ComboRecord,
  DeliveryRateRecord,
  OrderStatus,
  PaymentMethod,
  ProductColorOption,
  ProductGender,
  ProductImageItem,
  ProductRecord,
} from './lib/commerce';

export type {
  BannerRecord,
  CartItem,
  CategoryRecord,
  ComboItemSpec,
  ComboRecord,
  DeliveryRateRecord,
  OrderStatus,
  PaymentMethod,
  ProductColorOption,
  ProductGender,
  ProductImageItem,
  ProductRecord,
};

export interface ProductReview {
  id: number;
  productId: number;
  customerId: number | null;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface CouponRecord {
  id: number;
  code: string;
  discountPercent: number;
  minOrderInr: number;
  description: string;
  expiresAt: string | null;
  isActive: boolean;
}

export interface StoreSettings {
  id: number;
  announcementText: string;
  codEnabled: boolean;
  freeShippingThresholdInr: number;
  deliveryChargeInr: number;
  storePhone: string;
  whatsappNumber: string;
  businessEmail: string;
  instagramUrl: string;
  storeAddress: string;
  upiId: string;
  upiPayeeName: string;
  storeHours: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  district?: string;
  state?: string;
  postalCode: string;
}

export interface CustomerUser {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  savedAddresses: SavedAddress[];
  emailVerified: boolean;
  role: 'customer';
}

export interface CustomerAdminSummary {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  emailVerified: boolean;
  ordersCount: number;
  totalSpentInr: number;
  createdAt: string;
}

export interface AdminUser {
  id: number;
  email: string;
  displayName: string;
  role: 'admin';
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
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
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  channel: 'ONLINE' | 'OFFLINE';
  customerId: number | null;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingDistrict: string;
  shippingState: string;
  shippingPostalCode: string;
  phone: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentRef: string;
  paymentScreenshotUrl?: string;
  couponCode: string;
  status: OrderStatus;
  returnReason: string;
  subtotalCents: number;
  discountTotalCents: number;
  couponDiscountInr: number;
  deliveryChargeInr: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
}

export interface AdminAnalytics {
  totalOrders: number;
  onlineOrdersCount: number;
  offlineOrdersCount: number;
  totalRevenueInr: number;
  dailySalesInr: number;
  monthlySalesInr: number;
  bestSellingProducts: Array<{
    productName: string;
    unitsSold: number;
    revenueInr: number;
  }>;
  lowStockProducts: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    gender: ProductGender;
    stockCount: number;
  }>;
}

export interface TrackedOrderInfo {
  orderNumber: string;
  channel: 'ONLINE' | 'OFFLINE';
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: string;
  paymentRef: string;
  paymentScreenshotUrl?: string;
  couponCode?: string;
  recipientName: string;
  phone?: string;
  shippingAddress: string;
  shippingCity: string;
  shippingDistrict: string;
  shippingState: string;
  shippingPostalCode: string;
  subtotalCents?: number;
  discountTotalCents?: number;
  couponDiscountInr?: number;
  deliveryChargeInr: number;
  totalCents: number;
  returnReason: string;
  createdAt: string;
  updatedAt: string;
  isOwnerView: boolean;
  items: OrderItemRecord[];
}

export type AppRoute =
  | '/'
  | '/men'
  | '/collections'
  | '/new-arrivals'
  | '/combos'
  | '/offers'
  | '/wishlist'
  | '/orders'
  | '/track-order'
  | '/account'
  | '/login'
  | '/signup'
  | '/admin/login'
  | '/admin'
  | '/about'
  | '/contact'
  | '/faqs'
  | '/privacy-policy'
  | '/terms'
  | '/shipping-policy'
  | '/return-policy'
  | `/collection/${string}`;
