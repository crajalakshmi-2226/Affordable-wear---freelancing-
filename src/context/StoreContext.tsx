import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { calculateCartPricing } from '../lib/commerce';
import type {
  CartItem,
  CategoryRecord,
  CouponRecord,
  ProductRecord,
  StoreSettings,
} from '../types';
import { useAuth } from './AuthContext';

interface StoreContextValue {
  products: ProductRecord[];
  categories: CategoryRecord[];
  settings: StoreSettings;
  coupons: CouponRecord[];
  loadingStorefront: boolean;
  storefrontError: string | null;
  refreshStorefront: () => Promise<void>;

  cart: CartItem[];
  isBagOpen: boolean;
  setIsBagOpen: (open: boolean) => void;
  addToCart: (
    product: ProductRecord,
    selectedSize: string,
    selectedColor: string,
    quantity?: number
  ) => void;
  updateCartQuantity: (
    productId: number,
    selectedSize: string,
    selectedColor: string,
    delta: number
  ) => void;
  removeFromCart: (
    productId: number,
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
}

const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
  announcementText:
    'Everyday Value Live · Shirts from ₹199 · T-Shirts from ₹99 · Tracks from ₹159 · Shorts from ₹99 · Extra 10% OFF code AW10',
  codEnabled: true,
  freeShippingThresholdInr: 999,
  deliveryChargeInr: 79,
  storePhone: '+91 63694 53634',
  whatsappNumber: '916369453634',
  storeHours: 'Mon – Sun: 9:30 AM – 9:30 PM',
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { customer, customerToken, customerFetch } = useAuth();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loadingStorefront, setLoadingStorefront] = useState(true);
  const [storefrontError, setStorefrontError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<CouponRecord | null>(null);
  const [wishlistProducts, setWishlistProducts] = useState<ProductRecord[]>([]);

  const refreshStorefront = useCallback(async () => {
    try {
      setStorefrontError(null);
      const res = await fetch('/api/storefront/bootstrap');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load Affordable Wear catalog.');
      }
      setProducts(data.products || []);
      setCategories(data.categories || []);
      if (data.settings) setSettings(data.settings);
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

  const wishlistIds = useMemo(
    () => wishlistProducts.map((p) => p.id),
    [wishlistProducts]
  );

  const toggleWishlist = useCallback(
    async (productId: number): Promise<{ requiresAuth?: boolean }> => {
      if (!customer || !customerToken) {
        return { requiresAuth: true };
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
            productId: product.id,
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

  const updateCartQuantity = useCallback(
    (
      productId: number,
      selectedSize: string,
      selectedColor: string,
      delta: number
    ) => {
      setCart((prev) =>
        prev
          .map((item) => {
            if (
              item.productId === productId &&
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
    (productId: number, selectedSize: string, selectedColor: string) => {
      setCart((prev) =>
        prev.filter(
          (item) =>
            !(
              item.productId === productId &&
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
        freeShippingThresholdInr: settings.freeShippingThresholdInr,
        deliveryChargeInr: settings.deliveryChargeInr,
      }),
    [cart, appliedCoupon, settings]
  );

  // Drop coupon automatically if cart falls below coupon minOrderInr
  useEffect(() => {
    if (appliedCoupon && rawPricing.sellingSubtotalInr < appliedCoupon.minOrderInr) {
      setAppliedCoupon(null);
    }
  }, [appliedCoupon, rawPricing.sellingSubtotalInr]);

  const applyCouponCode = useCallback(
    async (code: string): Promise<{ error?: string }> => {
      try {
        const res = await fetch('/api/coupons/validate', {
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
        settings,
        coupons,
        loadingStorefront,
        storefrontError,
        refreshStorefront,
        cart,
        isBagOpen,
        setIsBagOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        appliedCoupon,
        applyCouponCode,
        removeCoupon,
        pricing: rawPricing,
        wishlistIds,
        wishlistProducts,
        toggleWishlist,
        refreshWishlist,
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
