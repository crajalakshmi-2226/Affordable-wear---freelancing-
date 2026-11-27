import type {
  CartItem,
  CategoryRecord,
  OrderStatus,
  PaymentMethod,
  ProductColorOption,
  ProductGender,
  ProductImageItem,
  ProductRecord,
} from './lib/commerce';

export type {
  CartItem,
  CategoryRecord,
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
  storeHours: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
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

export interface AdminUser {
  id: number;
  email: string;
  displayName: string;
  role: 'admin';
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  productId: number;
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
  shippingPostalCode: string;
  phone: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentRef: string;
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

export type AppRoute =
  | '/'
  | '/men'
  | '/women'
  | '/collections'
  | '/new-arrivals'
  | '/offers'
  | '/wishlist'
  | '/orders'
  | '/account'
  | '/login'
  | '/signup'
  | '/admin/login'
  | '/admin'
  | `/collection/${string}`;
