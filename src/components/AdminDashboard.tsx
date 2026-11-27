import {
  AlertTriangle,
  BarChart3,
  FolderTree,
  LogOut,
  Package,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  computeDiscountPercent,
  formatInr,
  ORDER_STATUSES,
} from '../lib/commerce';
import type {
  AdminAnalytics,
  AppRoute,
  CategoryRecord,
  CouponRecord,
  OrderRecord,
  OrderStatus,
  ProductColorOption,
  ProductGender,
  ProductImageItem,
  ProductRecord,
  StoreSettings,
} from '../types';

interface AdminDashboardProps {
  navigate: (route: AppRoute) => void;
}

type AdminTab =
  | 'analytics'
  | 'products'
  | 'categories'
  | 'offers'
  | 'orders'
  | 'offline-pos';

const AVAILABLE_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36', 'Free Size'];

export function AdminDashboard({ navigate }: AdminDashboardProps) {
  const { admin, adminFetch, logoutAdmin } = useAuth();
  const { refreshStorefront } = useStore();

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [sku, setSku] = useState('');
  const [pName, setPName] = useState('');
  const [pGender, setPGender] = useState<ProductGender>('MEN');
  const [pCategory, setPCategory] = useState('Polo T-Shirts');
  const [pCategoryId, setPCategoryId] = useState<number | null>(null);
  const [pDesc, setPDesc] = useState('');
  const [pFabric, setPFabric] = useState('');
  const [pStitching, setPStitching] = useState('');
  const [pOriginalInr, setPOriginalInr] = useState('999');
  const [pSellingInr, setPSellingInr] = useState('699');
  const [pStock, setPStock] = useState('25');
  const [pSizes, setPSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [pImages, setPImages] = useState<ProductImageItem[]>([
    {
      url: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
      label: 'Full Front Model View',
    },
  ]);
  const [pColors, setPColors] = useState<ProductColorOption[]>([
    {
      name: 'Dusty Rose',
      hex: '#D49A9A',
      imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
    },
  ]);
  const [pNewArrival, setPNewArrival] = useState(true);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [pTrending, setPTrending] = useState(false);
  const [pTodaysOffer, setPTodaysOffer] = useState(false);
  const [pBestDeal, setPBestDeal] = useState(false);
  const [pSpecialDiscount, setPSpecialDiscount] = useState(false);
  const [pOfferLabel, setPOfferLabel] = useState('');
  const [pOfferExpiryHours, setPOfferExpiryHours] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // New Image / Color helpers
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newImageLabel, setNewImageLabel] = useState('Collar & Sleeve Details');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#18181B');
  const [newColorImage, setNewColorImage] = useState('');

  // Category Form State
  const [catName, setCatName] = useState('');
  const [catGender, setCatGender] = useState<ProductGender>('MEN');
  const [catSort, setCatSort] = useState('25');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  // Coupon Form State
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState('10');
  const [couponMinInr, setCouponMinInr] = useState('799');
  const [couponDesc, setCouponDesc] = useState('');

  // Offline Store POS State
  const [posProductId, setPosProductId] = useState<number | ''>('');
  const [posSize, setPosSize] = useState('');
  const [posColor, setPosColor] = useState('');
  const [posQty, setPosQty] = useState(1);
  const [posCustomerName, setPosCustomerName] = useState('Walk-In Customer');
  const [posPhone, setPosPhone] = useState('');
  const [posPayment, setPosPayment] = useState<'STORE_CASH' | 'STORE_UPI'>('STORE_CASH');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch('/api/admin/overview');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to load owner workspace.');
        return;
      }
      setProducts(data.products || []);
      setCategories(data.categories || []);
      setOrders(data.orders || []);
      setCoupons(data.coupons || []);
      setSettings(data.settings || null);
      setAnalytics(data.analytics || null);
    } catch {
      setError('Network error loading owner dashboard.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    if (!admin) {
      navigate('/admin/login');
      return;
    }
    void loadWorkspace();
  }, [admin, navigate, loadWorkspace]);

  const genderCategories = categories.filter(
    (c) => c.gender === pGender || c.gender === 'UNISEX'
  );

  const resetProductForm = () => {
    setEditingProductId(null);
    setSku('');
    setPName('');
    setPGender('MEN');
    const firstMenCat = categories.find((c) => c.gender === 'MEN');
    setPCategory(firstMenCat?.name || 'Polo T-Shirts');
    setPCategoryId(firstMenCat?.id ?? null);
    setPDesc('');
    setPFabric('');
    setPStitching('');
    setPOriginalInr('999');
    setPSellingInr('699');
    setPStock('25');
    setPSizes(['S', 'M', 'L', 'XL']);
    setPImages([
      {
        url: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
        label: 'Full Front Model View',
      },
    ]);
    setPColors([
      {
        name: 'Dusty Rose',
        hex: '#D49A9A',
        imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
      },
    ]);
    setPNewArrival(true);
    setPBestSeller(false);
    setPTrending(false);
    setPTodaysOffer(false);
    setPBestDeal(false);
    setPSpecialDiscount(false);
    setPOfferLabel('');
    setPOfferExpiryHours('');
  };

  const handleEditProduct = (prod: ProductRecord) => {
    setEditingProductId(prod.id);
    setSku(prod.sku);
    setPName(prod.name);
    setPGender(prod.gender);
    setPCategory(prod.category);
    setPCategoryId(prod.categoryId);
    setPDesc(prod.description);
    setPFabric(prod.fabricInfo);
    setPStitching(prod.stitchingDetails);
    setPOriginalInr(String(prod.originalPriceInr));
    setPSellingInr(String(prod.sellingPriceInr));
    setPStock(String(prod.stockCount));
    setPSizes(prod.sizes);
    setPImages(
      prod.images && prod.images.length > 0
        ? prod.images
        : [{ url: prod.imageUrl, label: 'Front View' }]
    );
    setPColors(
      prod.colorOptions && prod.colorOptions.length > 0
        ? prod.colorOptions
        : prod.colors.map((c) => ({ name: c, hex: '#18181B' }))
    );
    setPNewArrival(prod.isNewArrival);
    setPBestSeller(prod.isBestSeller);
    setPTrending(prod.isTrending);
    setPTodaysOffer(prod.isTodaysOffer);
    setPBestDeal(prod.isBestDeal);
    setPSpecialDiscount(prod.isSpecialDiscount);
    setPOfferLabel(prod.offerLabel || '');
    setPOfferExpiryHours('');
    setTab('products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError(null);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = String(reader.result || '');
        const res = await adminFetch('/api/admin/upload-image', {
          method: 'POST',
          body: JSON.stringify({ mimeType: file.type, base64Data }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Image upload failed.');
        } else {
          setPImages((prev) => [
            ...prev,
            { url: data.imageUrl, label: newImageLabel || 'Product Detail View' },
          ]);
          showToast('Image uploaded and added to gallery.');
        }
        setUploadingImage(false);
      };
      reader.readAsDataURL(file);
    } catch {
      setUploadingImage(false);
      setError('Failed to read image file.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setError(null);
    try {
      const offerExpiresAt =
        pOfferExpiryHours && Number(pOfferExpiryHours) > 0
          ? new Date(
              Date.now() + Number(pOfferExpiryHours) * 60 * 60 * 1000
            ).toISOString()
          : null;

      const payload = {
        sku: sku || undefined,
        name: pName,
        gender: pGender,
        categoryId: pCategoryId,
        category: pCategory,
        description: pDesc,
        fabricInfo: pFabric,
        stitchingDetails: pStitching,
        originalPriceInr: Number(pOriginalInr),
        sellingPriceInr: Number(pSellingInr),
        sizes: pSizes,
        colors: pColors.map((c) => c.name),
        colorOptions: pColors,
        images: pImages,
        imageUrl: pImages[0]?.url || '',
        stockCount: Number(pStock),
        isNewArrival: pNewArrival,
        isBestSeller: pBestSeller,
        isTrending: pTrending,
        isTodaysOffer: pTodaysOffer,
        isBestDeal: pBestDeal,
        isSpecialDiscount: pSpecialDiscount,
        offerLabel: pOfferLabel,
        offerExpiresAt,
      };

      const url = editingProductId
        ? `/api/admin/products/${editingProductId}`
        : '/api/admin/products';
      const method = editingProductId ? 'PATCH' : 'POST';

      const res = await adminFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save product.');
        return;
      }

      showToast(
        editingProductId
          ? 'Product updated and synced to storefront.'
          : 'New product published live to Affordable Wear.'
      );
      resetProductForm();
      await Promise.all([loadWorkspace(), refreshStorefront()]);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    const res = await adminFetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast('Product deleted.');
      await Promise.all([loadWorkspace(), refreshStorefront()]);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const url = editingCatId
      ? `/api/admin/categories/${editingCatId}`
      : '/api/admin/categories';
    const method = editingCatId ? 'PATCH' : 'POST';
    const res = await adminFetch(url, {
      method,
      body: JSON.stringify({
        name: catName,
        gender: catGender,
        sortOrder: Number(catSort),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to save category.');
      return;
    }
    setCatName('');
    setEditingCatId(null);
    showToast(editingCatId ? 'Category updated.' : 'Category created.');
    await Promise.all([loadWorkspace(), refreshStorefront()]);
  };

  const handleDeleteCategory = async (id: number) => {
    const res = await adminFetch(`/api/admin/categories/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast('Category removed.');
      await Promise.all([loadWorkspace(), refreshStorefront()]);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await adminFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      showToast('Store settings & announcement banner updated.');
      await Promise.all([loadWorkspace(), refreshStorefront()]);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await adminFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code: couponCode,
        discountPercent: Number(couponPct),
        minOrderInr: Number(couponMinInr),
        description: couponDesc,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not create coupon.');
      return;
    }
    setCouponCode('');
    setCouponDesc('');
    showToast('Coupon created and active.');
    await Promise.all([loadWorkspace(), refreshStorefront()]);
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    const res = await adminFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Order status updated to ${status}.`);
      await loadWorkspace();
    }
  };

  const handleOfflineSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!posProductId || !posSize || !posColor) {
      setError('Select product, size, and colour for the walk-in sale.');
      return;
    }
    const res = await adminFetch('/api/admin/offline-sale', {
      method: 'POST',
      body: JSON.stringify({
        customerName: posCustomerName,
        phone: posPhone || 'Tenkasi Walk-In',
        paymentMethod: posPayment,
        items: [
          {
            productId: Number(posProductId),
            selectedSize: posSize,
            selectedColor: posColor,
            quantity: Number(posQty),
          },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not record offline sale.');
      return;
    }
    showToast(
      `In-store POS bill ${data.order.orderNumber} recorded & stock deducted.`
    );
    setPosQty(1);
    await Promise.all([loadWorkspace(), refreshStorefront()]);
  };

  if (!admin) return null;

  const selectedPosProduct = products.find((p) => p.id === Number(posProductId));
  const computedPreviewDiscount = computeDiscountPercent(
    Number(pOriginalInr),
    Number(pSellingInr)
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-zinc-200">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            Affordable Wear · Owner Control Center
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
            Store & Inventory Management
          </h1>
          <p className="text-xs text-zinc-500">
            Signed in as {admin.displayName} ({admin.email})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 h-10 border border-zinc-300 text-xs font-semibold uppercase hover:border-zinc-950 cursor-pointer"
          >
            View Live Store
          </button>
          <button
            type="button"
            onClick={() => {
              logoutAdmin();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-4 h-10 bg-zinc-950 text-white text-xs font-semibold uppercase cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-4">
        {(
          [
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'products', label: 'Products & Images', icon: Package },
            { id: 'categories', label: 'Categories', icon: FolderTree },
            { id: 'offers', label: 'Offers & Store Settings', icon: Tag },
            { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
            { id: 'offline-pos', label: 'Tenkasi Store POS', icon: Store },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                tab === item.id
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-white text-zinc-800 border-zinc-300 hover:border-zinc-950'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {toast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
          {toast}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-xs font-semibold text-red-900"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-zinc-500">
          Loading owner workspace...
        </div>
      ) : (
        <>
          {/* 1. ANALYTICS TAB */}
          {tab === 'analytics' && analytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 bg-white border border-zinc-200">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Total Revenue
                  </span>
                  <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                    {formatInr(analytics.totalRevenueInr)}
                  </p>
                  <span className="text-[11px] text-zinc-500">
                    Online + Offline combined
                  </span>
                </div>
                <div className="p-5 bg-white border border-zinc-200">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Daily Sales (Today)
                  </span>
                  <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                    {formatInr(analytics.dailySalesInr)}
                  </p>
                  <span className="text-[11px] text-zinc-500">
                    Active non-cancelled orders
                  </span>
                </div>
                <div className="p-5 bg-white border border-zinc-200">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Monthly Sales
                  </span>
                  <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                    {formatInr(analytics.monthlySalesInr)}
                  </p>
                  <span className="text-[11px] text-zinc-500">Current month</span>
                </div>
                <div className="p-5 bg-white border border-zinc-200">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Total Orders
                  </span>
                  <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                    {analytics.totalOrders}
                  </p>
                  <span className="text-[11px] text-zinc-500 tabular-nums">
                    {analytics.onlineOrdersCount} Online ·{' '}
                    {analytics.offlineOrdersCount} Store POS
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-5 bg-white border border-zinc-200 space-y-3">
                  <h2 className="font-display text-base font-bold uppercase text-zinc-950">
                    Best-Selling Products
                  </h2>
                  {analytics.bestSellingProducts.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Sales leaders appear here as online or in-store orders come in.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100 text-xs">
                      {analytics.bestSellingProducts.map((p) => (
                        <div
                          key={p.productName}
                          className="py-2.5 flex items-center justify-between"
                        >
                          <span className="font-semibold text-zinc-900">
                            {p.productName}
                          </span>
                          <span className="tabular-nums text-zinc-600">
                            {p.unitsSold} sold · {formatInr(p.revenueInr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 bg-white border border-zinc-200 space-y-3">
                  <h2 className="font-display text-base font-bold uppercase text-zinc-950 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" /> Low-Stock Alerts (≤ 5 units)
                  </h2>
                  {analytics.lowStockProducts.length === 0 ? (
                    <p className="text-xs text-emerald-700">
                      All active SKUs currently have healthy stock levels.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100 text-xs">
                      {analytics.lowStockProducts.map((p) => (
                        <div
                          key={p.id}
                          className="py-2.5 flex items-center justify-between"
                        >
                          <div>
                            <span className="font-semibold text-zinc-900">
                              {p.name}
                            </span>
                            <span className="block text-[11px] text-zinc-500">
                              {p.sku} · {p.gender} · {p.category}
                            </span>
                          </div>
                          <span className="font-bold text-red-600 tabular-nums">
                            {p.stockCount} left
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. PRODUCTS & MULTI-IMAGE EDITOR TAB */}
          {tab === 'products' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleSaveProduct}
                className="lg:col-span-5 bg-white border border-zinc-200 p-6 space-y-4 h-fit"
              >
                <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    {editingProductId ? 'Edit Product' : 'Add New Product'}
                  </h2>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="text-xs underline text-zinc-600 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                      Product ID / SKU
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="Auto if blank"
                      className="w-full h-9 px-3 text-xs font-mono border border-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                      Collection Section
                    </label>
                    <select
                      value={pGender}
                      onChange={(e) => {
                        const g = e.target.value as ProductGender;
                        setPGender(g);
                        const match = categories.find((c) => c.gender === g);
                        if (match) {
                          setPCategory(match.name);
                          setPCategoryId(match.id);
                        }
                      }}
                      className="w-full h-9 px-2 text-xs border border-zinc-300 bg-white"
                    >
                      <option value="MEN">MEN</option>
                      <option value="WOMEN">WOMEN</option>
                      <option value="UNISEX">UNISEX</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g. Men Textured Zip Polo — Olive Sage"
                    className="w-full h-9 px-3 text-xs border border-zinc-300"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                    Category
                  </label>
                  <select
                    value={pCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPCategory(val);
                      const found = genderCategories.find((c) => c.name === val);
                      setPCategoryId(found?.id ?? null);
                    }}
                    className="w-full h-9 px-2 text-xs border border-zinc-300 bg-white"
                  >
                    {genderCategories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.gender})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                      Original ₹
                    </label>
                    <input
                      type="number"
                      required
                      min={50}
                      value={pOriginalInr}
                      onChange={(e) => setPOriginalInr(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-zinc-300 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                      Selling ₹
                    </label>
                    <input
                      type="number"
                      required
                      min={50}
                      value={pSellingInr}
                      onChange={(e) => setPSellingInr(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-zinc-300 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                      Stock Qty
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={pStock}
                      onChange={(e) => setPStock(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-zinc-300 tabular-nums"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-emerald-700 font-semibold">
                  Calculated Discount: {computedPreviewDiscount}% OFF
                </p>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                    Sizes
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {AVAILABLE_SIZES.map((s) => {
                      const active = pSizes.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            setPSizes((prev) =>
                              prev.includes(s)
                                ? prev.filter((x) => x !== s)
                                : [...prev, s]
                            )
                          }
                          className={`px-2 py-1 text-[11px] font-semibold border cursor-pointer ${
                            active
                              ? 'bg-zinc-950 text-white border-zinc-950'
                              : 'bg-white text-zinc-700 border-zinc-300'
                          }`}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-zinc-600 mb-1">
                    Description
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={pDesc}
                    onChange={(e) => setPDesc(e.target.value)}
                    placeholder="Cut, fit, styling, and comfort summary..."
                    className="w-full p-2.5 text-xs border border-zinc-300"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="text"
                    value={pFabric}
                    onChange={(e) => setPFabric(e.target.value)}
                    placeholder="Fabric info (e.g. 220 GSM Textured Jacquard)"
                    className="w-full h-9 px-3 text-xs border border-zinc-300"
                  />
                  <input
                    type="text"
                    value={pStitching}
                    onChange={(e) => setPStitching(e.target.value)}
                    placeholder="Collar, sleeve & stitching details"
                    className="w-full h-9 px-3 text-xs border border-zinc-300"
                  />
                </div>

                {/* Multi-Image Gallery Builder */}
                <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2">
                  <span className="block text-[11px] font-bold uppercase text-zinc-700">
                    Multi-Image Product Gallery ({pImages.length})
                  </span>
                  {pImages.map((img, idx) => (
                    <div
                      key={`${img.url}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-white p-1.5 border border-zinc-200 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={img.url}
                          alt={img.label}
                          className="w-8 h-10 object-cover shrink-0"
                        />
                        <span className="truncate font-medium">{img.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-600 px-1.5 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={newImageLabel}
                      onChange={(e) => setNewImageLabel(e.target.value)}
                      placeholder="View Label (e.g. Fabric Close-Up)"
                      className="h-8 px-2 text-[11px] border border-zinc-300 bg-white"
                    />
                    <label className="h-8 px-2 bg-zinc-950 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageFileUpload}
                      />
                    </label>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="Or paste /assets/aistudio/... URL"
                      className="flex-1 h-8 px-2 text-[11px] border border-zinc-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newImageUrl.trim()) return;
                        setPImages((prev) => [
                          ...prev,
                          {
                            url: newImageUrl.trim(),
                            label: newImageLabel || 'Detail View',
                          },
                        ]);
                        setNewImageUrl('');
                      }}
                      className="px-2.5 h-8 border border-zinc-300 bg-white text-[11px] font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Color Options Builder */}
                <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2">
                  <span className="block text-[11px] font-bold uppercase text-zinc-700">
                    Colour Variants ({pColors.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {pColors.map((c, idx) => (
                      <span
                        key={`${c.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-zinc-300 text-[11px]"
                      >
                        <span
                          style={{ backgroundColor: c.hex }}
                          className="w-2.5 h-2.5 border border-zinc-400"
                        />
                        {c.name}
                        <button
                          type="button"
                          onClick={() =>
                            setPColors((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-600 ml-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      placeholder="Colour name"
                      className="flex-1 h-8 px-2 text-[11px] border border-zinc-300 bg-white"
                    />
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value)}
                      className="w-9 h-8 border border-zinc-300 bg-white p-0.5 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={newColorImage}
                      onChange={(e) => setNewColorImage(e.target.value)}
                      placeholder="Optional variant image URL"
                      className="flex-1 h-8 px-2 text-[11px] border border-zinc-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newColorName.trim()) return;
                        setPColors((prev) => [
                          ...prev,
                          {
                            name: newColorName.trim(),
                            hex: newColorHex,
                            imageUrl: newColorImage.trim() || undefined,
                          },
                        ]);
                        setNewColorName('');
                        setNewColorImage('');
                      }}
                      className="px-2.5 h-8 bg-zinc-950 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Merchandising & Offer Flags */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pNewArrival}
                      onChange={(e) => setPNewArrival(e.target.checked)}
                    />
                    <span>New Arrival</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pBestSeller}
                      onChange={(e) => setPBestSeller(e.target.checked)}
                    />
                    <span>Best Seller</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pTrending}
                      onChange={(e) => setPTrending(e.target.checked)}
                    />
                    <span>Trending Product</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pTodaysOffer}
                      onChange={(e) => setPTodaysOffer(e.target.checked)}
                    />
                    <span>Today&apos;s Offer</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pBestDeal}
                      onChange={(e) => setPBestDeal(e.target.checked)}
                    />
                    <span>Best Deal</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pSpecialDiscount}
                      onChange={(e) => setPSpecialDiscount(e.target.checked)}
                    />
                    <span>Special Discount</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pOfferLabel}
                    onChange={(e) => setPOfferLabel(e.target.value)}
                    placeholder="Offer badge (e.g. Flash Drop)"
                    className="h-9 px-2.5 text-xs border border-zinc-300"
                  />
                  <input
                    type="number"
                    min={0}
                    value={pOfferExpiryHours}
                    onChange={(e) => setPOfferExpiryHours(e.target.value)}
                    placeholder="Offer hours (e.g. 48)"
                    className="h-9 px-2.5 text-xs border border-zinc-300"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProduct}
                  className="w-full h-11 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 disabled:bg-zinc-400 cursor-pointer"
                >
                  {savingProduct
                    ? 'Saving...'
                    : editingProductId
                      ? 'Update Product'
                      : 'Publish Product Live'}
                </button>
              </form>

              {/* Product Inventory List */}
              <div className="lg:col-span-7 space-y-3">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Live Storefront Catalogue ({products.length} SKUs)
                </h2>
                <div className="space-y-3">
                  {products.map((prod) => (
                    <div
                      key={prod.id}
                      className="p-4 bg-white border border-zinc-200 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="w-14 h-18 object-cover border border-zinc-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                            <span className="font-mono">{prod.sku}</span>
                            <span>·</span>
                            <span>
                              {prod.gender} / {prod.category}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-zinc-950 truncate">
                            {prod.name}
                          </h3>
                          <p className="text-xs text-zinc-700 tabular-nums mt-0.5">
                            <strong>{formatInr(prod.sellingPriceInr)}</strong>{' '}
                            <span className="line-through text-zinc-400">
                              {formatInr(prod.originalPriceInr)}
                            </span>{' '}
                            ({prod.discountPercent}% OFF) · Stock:{' '}
                            <strong
                              className={
                                prod.stockCount <= 5
                                  ? 'text-red-600'
                                  : 'text-emerald-700'
                              }
                            >
                              {prod.stockCount}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditProduct(prod)}
                          className="px-3 py-1.5 border border-zinc-300 text-xs font-semibold hover:border-zinc-950 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(prod.id)}
                          aria-label={`Delete ${prod.name}`}
                          className="p-1.5 border border-zinc-300 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. DYNAMIC CATEGORIES TAB */}
          {tab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleSaveCategory}
                className="lg:col-span-4 bg-white border border-zinc-200 p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  {editingCatId ? 'Rename / Edit Category' : 'Add New Category'}
                </h2>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Category Name
                  </label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g. Cargo Joggers"
                    className="w-full h-10 px-3 text-xs border border-zinc-300"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Section
                    </label>
                    <select
                      value={catGender}
                      onChange={(e) => setCatGender(e.target.value as ProductGender)}
                      className="w-full h-10 px-2 text-xs border border-zinc-300 bg-white"
                    >
                      <option value="MEN">MEN</option>
                      <option value="WOMEN">WOMEN</option>
                      <option value="UNISEX">UNISEX</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Sort Order
                    </label>
                    <input
                      type="number"
                      value={catSort}
                      onChange={(e) => setCatSort(e.target.value)}
                      className="w-full h-10 px-3 text-xs border border-zinc-300"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 h-10 bg-zinc-950 text-white text-xs font-bold uppercase cursor-pointer"
                  >
                    {editingCatId ? 'Save Category' : 'Add Category'}
                  </button>
                  {editingCatId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(null);
                        setCatName('');
                      }}
                      className="px-3 h-10 border border-zinc-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-8 bg-white border border-zinc-200 p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Dynamic Storefront Categories ({categories.length})
                </h2>
                <div className="divide-y divide-zinc-100">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-zinc-400 w-6">
                          #{cat.sortOrder}
                        </span>
                        <span className="font-bold text-zinc-950">{cat.name}</span>
                        <span className="text-[11px] text-zinc-500 uppercase">
                          {cat.gender}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setCatName(cat.name);
                            setCatGender(cat.gender);
                            setCatSort(String(cat.sortOrder));
                          }}
                          className="px-2.5 py-1 border border-zinc-300 font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(cat.id)}
                          className="px-2.5 py-1 border border-zinc-300 text-red-600 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. OFFERS, COUPONS & STORE SETTINGS TAB */}
          {tab === 'offers' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {settings && (
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-zinc-200 p-6 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-zinc-950" />
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Announcement Bar, COD & Tenkasi Store Settings
                    </h2>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Promotional Announcement Bar Text
                    </label>
                    <input
                      type="text"
                      value={settings.announcementText}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          announcementText: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 text-xs border border-zinc-300"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Free Delivery Above (₹)
                      </label>
                      <input
                        type="number"
                        value={settings.freeShippingThresholdInr}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            freeShippingThresholdInr: Number(e.target.value),
                          })
                        }
                        className="w-full h-10 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Standard Delivery Fee (₹)
                      </label>
                      <input
                        type="number"
                        value={settings.deliveryChargeInr}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            deliveryChargeInr: Number(e.target.value),
                          })
                        }
                        className="w-full h-10 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Store Phone
                      </label>
                      <input
                        type="text"
                        value={settings.storePhone}
                        onChange={(e) =>
                          setSettings({ ...settings, storePhone: e.target.value })
                        }
                        className="w-full h-10 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        WhatsApp Number
                      </label>
                      <input
                        type="text"
                        value={settings.whatsappNumber}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            whatsappNumber: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Store Hours
                    </label>
                    <input
                      type="text"
                      value={settings.storeHours}
                      onChange={(e) =>
                        setSettings({ ...settings, storeHours: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs border border-zinc-300"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={settings.codEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, codEnabled: e.target.checked })
                      }
                    />
                    <span>Enable Cash on Delivery (COD) at Checkout</span>
                  </label>

                  <button
                    type="submit"
                    className="px-5 h-10 bg-zinc-950 text-white text-xs font-bold uppercase cursor-pointer"
                  >
                    Save Store Settings
                  </button>
                </form>
              )}

              <div className="bg-white border border-zinc-200 p-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Discount Coupons
                </h2>

                <form
                  onSubmit={handleCreateCoupon}
                  className="grid grid-cols-2 gap-2.5 pb-4 border-b border-zinc-100"
                >
                  <input
                    type="text"
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Code (e.g. FESTIVE20)"
                    className="h-9 px-3 text-xs uppercase border border-zinc-300"
                  />
                  <input
                    type="number"
                    required
                    min={1}
                    max={80}
                    value={couponPct}
                    onChange={(e) => setCouponPct(e.target.value)}
                    placeholder="% Discount"
                    className="h-9 px-3 text-xs border border-zinc-300"
                  />
                  <input
                    type="number"
                    min={0}
                    value={couponMinInr}
                    onChange={(e) => setCouponMinInr(e.target.value)}
                    placeholder="Min Order ₹"
                    className="h-9 px-3 text-xs border border-zinc-300"
                  />
                  <input
                    type="text"
                    value={couponDesc}
                    onChange={(e) => setCouponDesc(e.target.value)}
                    placeholder="Description"
                    className="h-9 px-3 text-xs border border-zinc-300"
                  />
                  <button
                    type="submit"
                    className="col-span-2 h-9 bg-zinc-950 text-white text-xs font-bold uppercase cursor-pointer"
                  >
                    Create Coupon
                  </button>
                </form>

                <div className="space-y-2">
                  {coupons.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-zinc-950">
                          {c.code}
                        </span>{' '}
                        <span className="text-emerald-700 font-semibold">
                          ({c.discountPercent}% OFF above{' '}
                          {formatInr(c.minOrderInr)})
                        </span>
                        <p className="text-zinc-500 text-[11px]">{c.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/coupons/${c.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isActive: !c.isActive }),
                            });
                            await Promise.all([loadWorkspace(), refreshStorefront()]);
                          }}
                          className="px-2 py-1 border border-zinc-300 bg-white text-[11px] cursor-pointer"
                        >
                          {c.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/coupons/${c.id}`, {
                              method: 'DELETE',
                            });
                            await Promise.all([loadWorkspace(), refreshStorefront()]);
                          }}
                          className="text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. ORDERS & RETURN/EXCHANGE TAB */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Online Orders, Store Bills & Return Requests ({orders.length})
              </h2>
              {orders.length === 0 ? (
                <div className="p-10 border border-zinc-200 text-center text-sm text-zinc-500">
                  No orders placed yet.
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="p-5 bg-white border border-zinc-200 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                      <div>
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {order.orderNumber}
                        </span>
                        <span className="ml-2 text-[11px] uppercase font-bold px-2 py-0.5 bg-zinc-100 text-zinc-700">
                          {order.channel}
                        </span>
                        <span className="ml-3 text-xs text-zinc-600">
                          {order.customerName} ({order.phone})
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-bold text-sm tabular-nums">
                          {formatInr(order.totalCents)}
                        </span>
                        <select
                          value={order.status}
                          onChange={(e) =>
                            void handleOrderStatusChange(
                              order.id,
                              e.target.value as OrderStatus
                            )
                          }
                          className="h-9 px-2.5 text-xs font-semibold border border-zinc-300 bg-white"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {order.returnReason && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        <strong>Return / Exchange Reason:</strong>{' '}
                        {order.returnReason}
                      </div>
                    )}

                    <div className="text-xs text-zinc-600 space-y-1">
                      {order.items.map((it) => (
                        <div key={it.id} className="flex justify-between">
                          <span>
                            {it.productName} · {it.selectedSize} /{' '}
                            {it.selectedColor} × {it.quantity}
                          </span>
                          <span className="tabular-nums font-semibold">
                            {formatInr(it.lineTotalCents)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 6. OFFLINE STORE POS TAB (Syncs Tenkasi Walk-In Inventory) */}
          {tab === 'offline-pos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form
                onSubmit={handleOfflineSaleSubmit}
                className="lg:col-span-6 bg-white border border-zinc-200 p-6 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
                  <Receipt className="w-4 h-4 text-zinc-950" />
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Tenkasi Physical Store POS Billing
                  </h2>
                </div>
                <p className="text-xs text-zinc-600">
                  Recording a walk-in sale immediately deducts shared online +
                  offline inventory in PostgreSQL and logs revenue.
                </p>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Select Product
                  </label>
                  <select
                    required
                    value={posProductId}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setPosProductId(id);
                      const prod = products.find((p) => p.id === id);
                      if (prod) {
                        setPosSize(prod.sizes[0] || '');
                        setPosColor(prod.colors[0] || '');
                      }
                    }}
                    className="w-full h-10 px-3 text-xs border border-zinc-300 bg-white"
                  >
                    <option value="">Choose item...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.stockCount <= 0}>
                        {p.sku} — {p.name} ({formatInr(p.sellingPriceInr)} · Stock:{' '}
                        {p.stockCount})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedPosProduct && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Size
                      </label>
                      <select
                        value={posSize}
                        onChange={(e) => setPosSize(e.target.value)}
                        className="w-full h-9 px-2 text-xs border border-zinc-300 bg-white"
                      >
                        {selectedPosProduct.sizes.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Colour
                      </label>
                      <select
                        value={posColor}
                        onChange={(e) => setPosColor(e.target.value)}
                        className="w-full h-9 px-2 text-xs border border-zinc-300 bg-white"
                      >
                        {selectedPosProduct.colors.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={selectedPosProduct.stockCount}
                        value={posQty}
                        onChange={(e) => setPosQty(Number(e.target.value))}
                        className="w-full h-9 px-2 text-xs border border-zinc-300"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={posCustomerName}
                    onChange={(e) => setPosCustomerName(e.target.value)}
                    placeholder="Customer Name"
                    className="h-10 px-3 text-xs border border-zinc-300"
                  />
                  <input
                    type="tel"
                    value={posPhone}
                    onChange={(e) => setPosPhone(e.target.value)}
                    placeholder="Customer Mobile (optional)"
                    className="h-10 px-3 text-xs border border-zinc-300"
                  />
                </div>

                <div className="flex gap-4 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={posPayment === 'STORE_CASH'}
                      onChange={() => setPosPayment('STORE_CASH')}
                    />
                    <span>Store Cash</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={posPayment === 'STORE_UPI'}
                      onChange={() => setPosPayment('STORE_UPI')}
                    />
                    <span>Store QR / UPI</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full h-11 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 inline mr-1" /> Record Walk-In Sale &
                  Sync Stock
                </button>
              </form>

              <div className="lg:col-span-6 bg-white border border-zinc-200 p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-zinc-950">
                  Recent Offline Store Bills
                </h3>
                <div className="divide-y divide-zinc-100 text-xs">
                  {orders
                    .filter((o) => o.channel === 'OFFLINE')
                    .slice(0, 8)
                    .map((o) => (
                      <div key={o.id} className="py-2.5 flex justify-between">
                        <div>
                          <span className="font-mono font-bold">
                            {o.orderNumber}
                          </span>{' '}
                          — {o.customerName}
                          <span className="block text-zinc-500">
                            {o.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                          </span>
                        </div>
                        <span className="font-bold tabular-nums">
                          {formatInr(o.totalCents)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
