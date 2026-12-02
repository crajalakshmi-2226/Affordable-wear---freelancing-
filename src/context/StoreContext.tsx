import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiUrl, describeBackendUnreachable } from '../lib/api';
import { calculateCartPricing } from '../lib/commerce';
import type {
  BannerRecord,
  CartItem,
  CategoryRecord,
  ComboRecord,
  CouponRecord,
  DeliveryRateRecord,
  ProductRecord,
  StoreSettings,
} from '../types';
import { useAuth } from './AuthContext';

interface StoreContextValue {
  products: ProductRecord[];
  categories: CategoryRecord[];
  combos: ComboRecord[];
  deliveryRates: DeliveryRateRecord[];
  banners: BannerRecord[];
  settings: StoreSettings;
  coupons: CouponRecord[];
  loadingStorefront: boolean;
  storefrontError: string | null;
  refreshStorefront: () => Promise<void>;

  cart: CartItem[];
  isBagOpen: boolean;
  setIsBagOpen: (open: boolean) => void;
  shippingState: string;
  setShippingState: (state: string) => void;
  addToCart: (
    product: ProductRecord,
    selectedSize: string,
    selectedColor: string,
    quantity?: number
  ) => void;
  addComboToCart: (
    combo: ComboRecord,
    selectedSize: string,
    selectedColor: string,
    quantity?: number
  ) => void;
  updateCartQuantity: (
    itemType: 'PRODUCT' | 'COMBO',
    productId: number | null,
    comboId: number | null,
    selectedSize: string,
    selectedColor: string,
    delta: number
  ) => void;
  removeFromCart: (
    itemType: 'PRODUCT' | 'COMBO',
    productId: number | null,
    comboId: number | null,
    selectedSize: string,
    selectedColor: string
  ) => void;
  clearCart: () => void;

  appliedCoupon: CouponRecord | null;
  applyCouponCode: (code: string) => Promise<{ error?: string }>;
  removeCoupon: () => void;
  pricing: ReturnType<typeof calculateCartPricing>;

  wishlistIds: number[];
  wishlistProducts: ProductRecord[];
  toggleWishlist: (productId: number) => Promise<{ requiresAuth?: boolean }>;
  refreshWishlist: () => Promise<void>;

  recentlyViewedIds: number[];
  recordRecentlyViewed: (productId: number) => void;
}

const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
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
};

const RECENT_STORAGE_KEY = 'aw_recently_viewed_ids';
const WISHLIST_STORAGE_KEY = 'aw_wishlist_ids';

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { customer, customerToken, customerFetch } = useAuth();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [combos, setCombos] = useState<ComboRecord[]>([]);
  const [deliveryRates, setDeliveryRates] = useState<DeliveryRateRecord[]>([]);
  const [banners, setBanners] = useState<BannerRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loadingStorefront, setLoadingStorefront] = useState(true);
  const [storefrontError, setStorefrontError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [shippingState, setShippingState] = useState('Tamil Nadu');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponRecord | null>(null);
  const [wishlistProducts, setWishlistProducts] = useState<ProductRecord[]>([]);
  const [guestWishlistIds, setGuestWishlistIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((x) => Number.isInteger(x));
        }
      }
    } catch {
      // Ignore storage read failure
    }
    return [];
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((x) => Number.isInteger(x));
        }
      }
    } catch {
      // Ignore storage read failure
    }
    return [];
  });

  const refreshStorefront = useCallback(async () => {
    try {
      setStorefrontError(null);
      const res = await fetch(apiUrl('/api/storefront/bootstrap'));
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(describeBackendUnreachable('Storefront'));
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load Affordable Wear catalog.');
      }
      setProducts(data.products || []);
      setCategories(data.categories || []);
      setCombos(data.combos || []);
      setDeliveryRates(data.deliveryRates || []);
      setBanners(data.banners || []);
      if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      setCoupons(data.coupons || []);
    } catch (err) {
      setStorefrontError(
        err instanceof Error ? err.message : 'Unable to load storefront.'
      );
    } finally {
      setLoadingStorefront(false);
    }
  }, []);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  const refreshWishlist = useCallback(async () => {
    if (!customer || !customerToken) {
      setWishlistProducts([]);
      return;
    }
    try {
      const res = await customerFetch('/api/customer/wishlist');
      if (res.ok) {
        const data = await res.json();
        setWishlistProducts(data.items || []);
      }
    } catch {
      // Ignore transient wishlist error
    }
  }, [customer, customerToken, customerFetch]);

  useEffect(() => {
    void refreshWishlist();
  }, [refreshWishlist]);

  const resolvedWishlistProducts = useMemo(() => {
    if (customer && customerToken) {
      return wishlistProducts;
    }
    return products.filter((p) => guestWishlistIds.includes(p.id));
  }, [customer, customerToken, wishlistProducts, products, guestWishlistIds]);

  const wishlistIds = useMemo(
    () => resolvedWishlistProducts.map((p) => p.id),
    [resolvedWishlistProducts]
  );

  const toggleWishlist = useCallback(
    async (productId: number): Promise<{ requiresAuth?: boolean }> => {
      if (!customer || !customerToken) {
        setGuestWishlistIds((prev) => {
          const exists = prev.includes(productId);
          const next = exists
            ? prev.filter((id) => id !== productId)
            : [productId, ...prev];
          try {
            localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore storage write errors
          }
          return next;
        });
        return {};
      }
      const exists = wishlistIds.includes(productId);
      const res = await customerFetch(`/api/customer/wishlist/${productId}`, {
        method: exists ? 'DELETE' : 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setWishlistProducts(data.items || []);
      }
      return {};
    },
    [customer, customerToken, customerFetch, wishlistIds]
  );

  const recordRecentlyViewed = useCallback((productId: number) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(
        0,
        8
      );
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const addToCart = useCallback(
    (
      product: ProductRecord,
      selectedSize: string,
      selectedColor: string,
      quantity = 1
    ) => {
      if (product.stockCount <= 0) return;

      const colorMatch = product.colorOptions?.find(
        (c) => c.name.toLowerCase() === selectedColor.toLowerCase()
      );
      const itemImageUrl = colorMatch?.imageUrl || product.imageUrl;

      setCart((prev) => {
        const idx = prev.findIndex(
          (i) =>
            i.itemType === 'PRODUCT' &&
            i.productId === product.id &&
            i.selectedSize === selectedSize &&
            i.selectedColor === selectedColor
        );
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = Math.min(
            product.stockCount,
            updated[idx].quantity + quantity
          );
          updated[idx] = {
            ...updated[idx],
            quantity: nextQty,
            maxStock: product.stockCount,
            originalPriceInr: product.originalPriceInr,
            sellingPriceInr: product.sellingPriceInr,
            discountPercent: product.discountPercent,
            imageUrl: itemImageUrl,
          };
          return updated;
        }
        return [
          ...prev,
          {
            itemType: 'PRODUCT',
            productId: product.id,
            comboId: null,
            sku: product.sku,
            name: product.name,
            imageUrl: itemImageUrl,
            originalPriceInr: product.originalPriceInr,
            sellingPriceInr: product.sellingPriceInr,
            discountPercent: product.discountPercent,
            selectedSize,
            selectedColor,
            quantity: Math.min(product.stockCount, Math.max(1, quantity)),
            maxStock: product.stockCount,
          },
        ];
      });
      setIsBagOpen(true);
    },
    []
  );

  const addComboToCart = useCallback(
    (
      combo: ComboRecord,
      selectedSize: string,
      selectedColor: string,
      quantity = 1
    ) => {
      if (combo.stockCount <= 0) return;

      setCart((prev) => {
        const idx = prev.findIndex(
          (i) =>
            i.itemType === 'COMBO' &&
            i.comboId === combo.id &&
            i.selectedSize === selectedSize &&
            i.selectedColor === selectedColor
        );
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = Math.min(
            combo.stockCount,
            updated[idx].quantity + quantity
          );
          updated[idx] = {
            ...updated[idx],
            quantity: nextQty,
            maxStock: combo.stockCount,
            originalPriceInr: combo.individualTotalInr,
            sellingPriceInr: combo.comboPriceInr,
            discountPercent: combo.discountPercent,
          };
          return updated;
        }
        return [
          ...prev,
          {
            itemType: 'COMBO',
            productId: null,
            comboId: combo.id,
            sku: `COMBO-${combo.id}`,
            name: `[COMBO] ${combo.name}`,
            imageUrl: combo.imageUrl,
            originalPriceInr: combo.individualTotalInr,
            sellingPriceInr: combo.comboPriceInr,
            discountPercent: combo.discountPercent,
            selectedSize,
            selectedColor,
            quantity: Math.min(combo.stockCount, Math.max(1, quantity)),
            maxStock: combo.stockCount,
          },
        ];
      });
      setIsBagOpen(true);
    },
    []
  );

  const updateCartQuantity = useCallback(
    (
      itemType: 'PRODUCT' | 'COMBO',
      productId: number | null,
      comboId: number | null,
      selectedSize: string,
      selectedColor: string,
      delta: number
    ) => {
      setCart((prev) =>
        prev
          .map((item) => {
            if (
              item.itemType === itemType &&
              item.productId === productId &&
              item.comboId === comboId &&
              item.selectedSize === selectedSize &&
              item.selectedColor === selectedColor
            ) {
              const next = item.quantity + delta;
              if (next <= 0) return null;
              return { ...item, quantity: Math.min(item.maxStock, next) };
            }
            return item;
          })
          .filter((item): item is CartItem => item !== null)
      );
    },
    []
  );

  const removeFromCart = useCallback(
    (
      itemType: 'PRODUCT' | 'COMBO',
      productId: number | null,
      comboId: number | null,
      selectedSize: string,
      selectedColor: string
    ) => {
      setCart((prev) =>
        prev.filter(
          (item) =>
            !(
              item.itemType === itemType &&
              item.productId === productId &&
              item.comboId === comboId &&
              item.selectedSize === selectedSize &&
              item.selectedColor === selectedColor
            )
        )
      );
    },
    []
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const rawPricing = useMemo(
    () =>
      calculateCartPricing({
        items: cart,
        couponDiscountPercent: appliedCoupon?.discountPercent ?? 0,
        shippingState,
        deliveryRates,
      }),
    [cart, appliedCoupon, shippingState, deliveryRates]
  );

  useEffect(() => {
    if (appliedCoupon && rawPricing.sellingSubtotalInr < appliedCoupon.minOrderInr) {
      setAppliedCoupon(null);
    }
  }, [appliedCoupon, rawPricing.sellingSubtotalInr]);

  const applyCouponCode = useCallback(
    async (code: string): Promise<{ error?: string }> => {
      try {
        const res = await fetch(apiUrl('/api/coupons/validate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            subtotalInr: rawPricing.sellingSubtotalInr,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { error: data.error || 'Invalid coupon code.' };
        }
        setAppliedCoupon(data.coupon);
        return {};
      } catch {
        return { error: 'Unable to validate coupon.' };
      }
    },
    [rawPricing.sellingSubtotalInr]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
  }, []);

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        combos,
        deliveryRates,
        banners,
        settings,
        coupons,
        loadingStorefront,
        storefrontError,
        refreshStorefront,
        cart,
        isBagOpen,
        setIsBagOpen,
        shippingState,
        setShippingState,
        addToCart,
        addComboToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        appliedCoupon,
        applyCouponCode,
        removeCoupon,
        pricing: rawPricing,
        wishlistIds,
        wishlistProducts: resolvedWishlistProducts,
        toggleWishlist,
        refreshWishlist,
        recentlyViewedIds,
        recordRecentlyViewed,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
