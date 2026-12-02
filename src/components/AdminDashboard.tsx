import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FolderTree,
  Image,
  Layers,
  LayoutDashboard,
  LogOut,
  Package,
  PackagePlus,
  Percent,
  Plus,
  QrCode,
  Receipt,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
  Users,
  Warehouse,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { mediaUrl } from '../lib/api';
import {
  computeDiscountPercent,
  formatInr,
  INDIAN_STATES,
  OFFICIAL_LOGO_URL,
  OFFICIAL_UPI_PAYEE_NAME,
  OFFICIAL_UPI_SCANNER_URL,
  PRIMARY_ORDER_STATUSES,
} from '../lib/commerce';
import type {
  AdminAnalytics,
  AppRoute,
  BannerRecord,
  CategoryRecord,
  ComboItemSpec,
  ComboRecord,
  CouponRecord,
  CustomerAdminSummary,
  DeliveryRateRecord,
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

type AdminSection =
  | 'overview'
  | 'add-product'
  | 'manage-products'
  | 'categories'
  | 'collections'
  | 'combos'
  | 'coupons'
  | 'orders'
  | 'customers'
  | 'inventory'
  | 'delivery'
  | 'payments'
  | 'banners'
  | 'store-info'
  | 'reports-pos';

const AVAILABLE_SIZES = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '28',
  '30',
  '32',
  '34',
  '36',
  'Free Size',
];

const NAV_SECTIONS: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'add-product', label: 'Add Products', icon: PackagePlus },
  { id: 'manage-products', label: 'Manage Products', icon: Package },
  { id: 'categories', label: 'Manage Categories', icon: FolderTree },
  { id: 'collections', label: 'Manage Collections', icon: Layers },
  { id: 'combos', label: 'Combo Offers', icon: Tag },
  { id: 'coupons', label: 'Discounts & Coupons', icon: Percent },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Warehouse },
  { id: 'delivery', label: 'Delivery Settings', icon: Truck },
  { id: 'payments', label: 'Payment Settings', icon: QrCode },
  { id: 'banners', label: 'Website Banners', icon: Image },
  { id: 'store-info', label: 'Store Information', icon: Store },
  { id: 'reports-pos', label: 'Sales Reports & POS', icon: BarChart3 },
];

export function AdminDashboard({ navigate }: AdminDashboardProps) {
  const { admin, adminFetch, logoutAdmin } = useAuth();
  const { refreshStorefront } = useStore();

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [combos, setCombos] = useState<ComboRecord[]>([]);
  const [deliveryRates, setDeliveryRates] = useState<DeliveryRateRecord[]>([]);
  const [banners, setBanners] = useState<BannerRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerAdminSummary[]>([]);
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

  const [newImageUrl, setNewImageUrl] = useState('');
  const [newImageLabel, setNewImageLabel] = useState('Collar & Sleeve Details');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#18181B');
  const [newColorImage, setNewColorImage] = useState('');
  const [productSearch, setProductSearch] = useState('');

  // Category & Subcategory Form State
  const [catName, setCatName] = useState('');
  const [catGender, setCatGender] = useState<ProductGender>('MEN');
  const [catParentId, setCatParentId] = useState<string>('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catSort, setCatSort] = useState('25');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  // Combo Form State
  const [editingComboId, setEditingComboId] = useState<number | null>(null);
  const [comboName, setComboName] = useState('');
  const [comboDesc, setComboDesc] = useState('');
  const [comboImage, setComboImage] = useState(
    '/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg'
  );
  const [comboPrice, setComboPrice] = useState('349');
  const [comboStock, setComboStock] = useState('20');
  const [comboSizes, setComboSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [comboItems, setComboItems] = useState<ComboItemSpec[]>([
    { name: 'Dry-Fit Sports Tee', individualPriceInr: 199 },
    { name: 'Cotton Casual Shorts', individualPriceInr: 199 },
  ]);
  const [newComboItemName, setNewComboItemName] = useState('');
  const [newComboItemPrice, setNewComboItemPrice] = useState('199');

  // Coupon Form State
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState('10');
  const [couponMinInr, setCouponMinInr] = useState('799');
  const [couponDesc, setCouponDesc] = useState('');

  // Orders filter
  const [orderChannelFilter, setOrderChannelFilter] = useState<
    'ALL' | 'ONLINE' | 'OFFLINE'
  >('ALL');

  // Inventory quick-edit map
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});

  // Delivery Rate form
  const [rateState, setRateState] = useState('Kerala');
  const [rateCharge, setRateCharge] = useState('80');

  // Website Banner form
  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerBadge, setBannerBadge] = useState('');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('Shop Now');
  const [bannerCtaRoute, setBannerCtaRoute] = useState('/collections');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerPlacement, setBannerPlacement] = useState<'HERO' | 'PROMO'>('HERO');

  // Offline Store POS State
  const [posProductId, setPosProductId] = useState<number | ''>('');
  const [posSize, setPosSize] = useState('');
  const [posColor, setPosColor] = useState('');
  const [posQty, setPosQty] = useState(1);
  const [posCustomerName, setPosCustomerName] = useState('Walk-In Customer');
  const [posPhone, setPosPhone] = useState('');
  const [posPayment, setPosPayment] = useState<'STORE_CASH' | 'STORE_UPI'>(
    'STORE_CASH'
  );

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
      setCombos(data.combos || []);
      setDeliveryRates(data.deliveryRates || []);
      setBanners(data.banners || []);
      setOrders(data.orders || []);
      setCoupons(data.coupons || []);
      setCustomers(data.customers || []);
      setSettings(data.settings || null);
      setAnalytics(data.analytics || null);
      const drafts: Record<number, string> = {};
      for (const p of data.products || []) {
        drafts[p.id] = String(p.stockCount);
      }
      setStockDrafts(drafts);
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
    setSection('add-product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onUploaded?: (url: string) => void
  ) => {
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
        } else if (onUploaded) {
          onUploaded(data.imageUrl);
          showToast('Image uploaded.');
        } else {
          setPImages((prev) => [
            ...prev,
            {
              url: data.imageUrl,
              label: newImageLabel || 'Product Detail View',
            },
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

  const handleToggleProductFlag = async (
    prod: ProductRecord,
    flag:
      | 'isNewArrival'
      | 'isBestSeller'
      | 'isTrending'
      | 'isTodaysOffer'
      | 'isBestDeal'
      | 'isSpecialDiscount'
      | 'isActive'
  ) => {
    const res = await adminFetch(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [flag]: !prod[flag] }),
    });
    if (res.ok) {
      showToast(`Updated ${prod.name}.`);
      await Promise.all([loadWorkspace(), refreshStorefront()]);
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
        parentId: catParentId ? Number(catParentId) : null,
        imageUrl: catImageUrl,
        sortOrder: Number(catSort),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to save category.');
      return;
    }
    setCatName('');
    setCatParentId('');
    setCatImageUrl('');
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

  const handleSaveCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const url = editingComboId
      ? `/api/admin/combos/${editingComboId}`
      : '/api/admin/combos';
    const method = editingComboId ? 'PATCH' : 'POST';
    const res = await adminFetch(url, {
      method,
      body: JSON.stringify({
        name: comboName,
        description: comboDesc,
        imageUrl: comboImage,
        comboPriceInr: Number(comboPrice),
        stockCount: Number(comboStock),
        sizes: comboSizes,
        colors: ['Assorted Pack'],
        items: comboItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to save combo offer.');
      return;
    }
    setEditingComboId(null);
    setComboName('');
    setComboDesc('');
    showToast(editingComboId ? 'Combo offer updated.' : 'Combo offer published.');
    await Promise.all([loadWorkspace(), refreshStorefront()]);
  };

  const handleDeleteCombo = async (id: number) => {
    const res = await adminFetch(`/api/admin/combos/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast('Combo removed.');
      await Promise.all([loadWorkspace(), refreshStorefront()]);
    }
  };

  const handleUpdateStock = async (productId: number) => {
    const nextStock = Number(stockDrafts[productId]);
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      setError('Stock must be a whole number 0 or higher.');
      return;
    }
    const res = await adminFetch(`/api/admin/inventory/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ stockCount: nextStock }),
    });
    if (res.ok) {
      showToast('Stock level synchronized.');
      await Promise.all([loadWorkspace(), refreshStorefront()]);
    }
  };

  const handleSaveDeliveryRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await adminFetch('/api/admin/delivery-rates', {
      method: 'POST',
      body: JSON.stringify({
        stateName: rateState,
        chargeInr: Number(rateCharge),
        isDefaultOther: rateState.toLowerCase().includes('other'),
        isActive: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to save delivery rate.');
      return;
    }
    showToast(`Delivery rate for ${rateState} saved.`);
    await Promise.all([loadWorkspace(), refreshStorefront()]);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const url = editingBannerId
      ? `/api/admin/banners/${editingBannerId}`
      : '/api/admin/banners';
    const method = editingBannerId ? 'PATCH' : 'POST';
    const res = await adminFetch(url, {
      method,
      body: JSON.stringify({
        title: bannerTitle,
        subtitle: bannerSubtitle,
        badgeText: bannerBadge,
        ctaLabel: bannerCtaLabel,
        ctaRoute: bannerCtaRoute,
        imageUrl: bannerImageUrl,
        placement: bannerPlacement,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to save banner.');
      return;
    }
    setEditingBannerId(null);
    setBannerTitle('');
    setBannerSubtitle('');
    setBannerBadge('');
    setBannerImageUrl('');
    showToast('Website banner saved.');
    await Promise.all([loadWorkspace(), refreshStorefront()]);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await adminFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      showToast('Store & UPI payment settings updated.');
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
  const filteredProductsList = products.filter((p) => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q);
  });
  const filteredOrders = orders.filter((o) =>
    orderChannelFilter === 'ALL' ? true : o.channel === orderChannelFilter
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Top Admin Header with Official Logo */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b-2 border-zinc-950">
        <div className="flex items-center gap-3.5">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="Affordable Wear Logo"
            className="w-12 h-12 object-contain rounded-full border border-zinc-200 bg-white shrink-0"
          />
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-red-700 font-bold">
              Affordable Wear · Owner Control Center
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
              Admin Dashboard
            </h1>
            <p className="text-xs text-zinc-500">
              Signed in as {admin.displayName} ({admin.email})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 h-10 border border-zinc-300 text-xs font-semibold uppercase hover:border-red-700 cursor-pointer"
          >
            View Live Store
          </button>
          <button
            type="button"
            onClick={() => {
              logoutAdmin();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-4 h-10 bg-red-700 text-white text-xs font-bold uppercase hover:bg-zinc-950 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Mobile Scrollable Nav */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-2">
        {NAV_SECTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase border cursor-pointer whitespace-nowrap ${
                section === item.id
                  ? 'bg-red-700 text-white border-red-700'
                  : 'bg-white text-zinc-800 border-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop 15-Section Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-zinc-200 p-2 space-y-1 sticky top-28">
          {NAV_SECTIONS.map((item, idx) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-red-700 text-white'
                    : 'text-zinc-800 hover:bg-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>
                    {idx + 1}. {item.label}
                  </span>
                </span>
                {item.id === 'orders' && (
                  <span className="font-mono text-[10px] opacity-80">
                    {orders.length}
                  </span>
                )}
                {item.id === 'customers' && (
                  <span className="font-mono text-[10px] opacity-80">
                    {customers.length}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Workspace Panel */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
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
            <div className="py-12 text-center text-sm text-zinc-500 bg-white border border-zinc-200">
              Loading owner workspace...
            </div>
          ) : (
            <>
              {/* 1. OVERVIEW */}
              {section === 'overview' && analytics && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-5 bg-white border border-zinc-200 border-t-2 border-t-red-700">
                      <span className="text-[11px] font-semibold uppercase text-zinc-500">
                        Total Revenue
                      </span>
                      <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                        {formatInr(analytics.totalRevenueInr)}
                      </p>
                      <span className="text-[11px] text-zinc-500">
                        Online + Offline Store
                      </span>
                    </div>
                    <div className="p-5 bg-white border border-zinc-200">
                      <span className="text-[11px] font-semibold uppercase text-zinc-500">
                        Today&apos;s Sales
                      </span>
                      <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                        {formatInr(analytics.dailySalesInr)}
                      </p>
                      <span className="text-[11px] text-zinc-500">Active today</span>
                    </div>
                    <div className="p-5 bg-white border border-zinc-200">
                      <span className="text-[11px] font-semibold uppercase text-zinc-500">
                        Total Orders
                      </span>
                      <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                        {analytics.totalOrders}
                      </p>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {analytics.onlineOrdersCount} Online ·{' '}
                        {analytics.offlineOrdersCount} POS
                      </span>
                    </div>
                    <div className="p-5 bg-white border border-zinc-200">
                      <span className="text-[11px] font-semibold uppercase text-zinc-500">
                        Active Catalogue
                      </span>
                      <p className="font-display text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                        {products.length} SKUs
                      </p>
                      <span className="text-[11px] text-zinc-500">
                        {combos.length} Combos · {customers.length} Customers
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(
                      [
                        { id: 'add-product', label: '+ Add New Product' },
                        { id: 'combos', label: 'Manage Combo Offers' },
                        { id: 'delivery', label: 'State Delivery Rates' },
                        { id: 'reports-pos', label: 'Open Tenkasi POS' },
                      ] as const
                    ).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setSection(q.id)}
                        className="p-3 bg-white border border-zinc-200 hover:border-red-700 text-xs font-bold text-zinc-950 text-left cursor-pointer"
                      >
                        {q.label} →
                      </button>
                    ))}
                  </div>

                  <div className="p-5 bg-white border border-zinc-200 space-y-3">
                    <h2 className="font-display text-base font-bold uppercase text-zinc-950 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-700" /> Low-Stock
                      Alerts (≤ 5 units)
                    </h2>
                    {analytics.lowStockProducts.length === 0 ? (
                      <p className="text-xs text-emerald-700">
                        All SKUs have healthy inventory levels.
                      </p>
                    ) : (
                      <div className="divide-y divide-zinc-100 text-xs">
                        {analytics.lowStockProducts.map((p) => (
                          <div
                            key={p.id}
                            className="py-2 flex items-center justify-between"
                          >
                            <span>
                              <strong>{p.name}</strong> ({p.sku})
                            </span>
                            <span className="font-bold text-red-700 tabular-nums">
                              {p.stockCount} left
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2. ADD / EDIT PRODUCTS */}
              {section === 'add-product' && (
                <form
                  onSubmit={handleSaveProduct}
                  className="bg-white border border-zinc-200 p-6 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                    <h2 className="font-display text-xl font-bold text-zinc-950">
                      {editingProductId ? 'Edit Product' : 'Add New Product'}
                    </h2>
                    {editingProductId && (
                      <button
                        type="button"
                        onClick={resetProductForm}
                        className="text-xs underline text-red-700 cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                        Section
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
                        <option value="UNISEX">UNISEX</option>
                      </select>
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
                          const found = genderCategories.find(
                            (c) => c.name === val
                          );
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

                  <div className="grid grid-cols-3 gap-3">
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
                                ? 'bg-red-700 text-white border-red-700'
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                          className="text-red-700 px-1.5 cursor-pointer"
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
                          onChange={(e) => void handleImageFileUpload(e)}
                        />
                      </label>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newImageUrl}
                        onChange={(e) => setNewImageUrl(e.target.value)}
                        placeholder="Or paste /assets/... URL"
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

                  {/* Color Options */}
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
                            className="text-red-700 ml-1 cursor-pointer"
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
                        placeholder="Optional image URL"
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

                  {/* Merchandising Flags */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs pt-1">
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
                      <span>Trending</span>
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
                      placeholder="Offer countdown hours (optional)"
                      className="h-9 px-2.5 text-xs border border-zinc-300"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 disabled:bg-zinc-400 cursor-pointer"
                  >
                    {savingProduct
                      ? 'Saving...'
                      : editingProductId
                        ? 'Update Product'
                        : 'Publish Product Live'}
                  </button>
                </form>
              )}

              {/* 3. MANAGE PRODUCTS */}
              {section === 'manage-products' && (
                <div className="bg-white border border-zinc-200 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Manage Products ({filteredProductsList.length})
                    </h2>
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search name, SKU, or category..."
                      className="h-9 px-3 text-xs border border-zinc-300 w-64"
                    />
                  </div>
                  <div className="space-y-2.5">
                    {filteredProductsList.map((prod) => (
                      <div
                        key={prod.id}
                        className="p-3.5 border border-zinc-200 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={mediaUrl(prod.imageUrl)}
                            alt={prod.name}
                            className="w-12 h-16 object-cover border border-zinc-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-[11px] font-mono text-zinc-500">
                              {prod.sku} · {prod.gender} / {prod.category}
                            </span>
                            <h3 className="text-sm font-bold text-zinc-950 truncate">
                              {prod.name}
                            </h3>
                            <p className="text-xs text-zinc-700 tabular-nums">
                              <strong>{formatInr(prod.sellingPriceInr)}</strong>{' '}
                              <span className="line-through text-zinc-400">
                                {formatInr(prod.originalPriceInr)}
                              </span>{' '}
                              · Stock: <strong>{prod.stockCount}</strong> ·{' '}
                              <span
                                className={
                                  prod.isActive ? 'text-emerald-700' : 'text-red-700'
                                }
                              >
                                {prod.isActive ? 'Active' : 'Hidden'}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleProductFlag(prod, 'isActive')}
                            className="px-2.5 py-1.5 border border-zinc-300 text-xs font-semibold cursor-pointer"
                          >
                            {prod.isActive ? 'Hide' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditProduct(prod)}
                            className="px-3 py-1.5 border border-zinc-300 text-xs font-semibold hover:border-red-700 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(prod.id)}
                            aria-label={`Delete ${prod.name}`}
                            className="p-1.5 border border-zinc-300 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. MANAGE CATEGORIES & SUBCATEGORIES */}
              {section === 'categories' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSaveCategory}
                    className="lg:col-span-5 bg-white border border-zinc-200 p-6 space-y-4 h-fit"
                  >
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      {editingCatId
                        ? 'Edit Category / Subcategory'
                        : 'Add Category or Subcategory'}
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
                        placeholder="e.g. Baggy Pants"
                        className="w-full h-9 px-3 text-xs border border-zinc-300"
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
                          className="w-full h-9 px-2 text-xs border border-zinc-300 bg-white"
                        >
                          <option value="MEN">MEN</option>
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
                          className="w-full h-9 px-3 text-xs border border-zinc-300"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Parent Category (Optional for Subcategory)
                      </label>
                      <select
                        value={catParentId}
                        onChange={(e) => setCatParentId(e.target.value)}
                        className="w-full h-9 px-2 text-xs border border-zinc-300 bg-white"
                      >
                        <option value="">None (Top-Level Category)</option>
                        {categories
                          .filter((c) => c.id !== editingCatId && !c.parentId)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.gender})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Category Thumbnail Image URL (Optional)
                      </label>
                      <input
                        type="text"
                        value={catImageUrl}
                        onChange={(e) => setCatImageUrl(e.target.value)}
                        placeholder="/assets/... or https://..."
                        className="w-full h-9 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 h-10 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                      >
                        {editingCatId ? 'Save Category' : 'Add Category'}
                      </button>
                      {editingCatId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(null);
                            setCatName('');
                            setCatParentId('');
                            setCatImageUrl('');
                          }}
                          className="px-3 h-10 border border-zinc-300 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-7 bg-white border border-zinc-200 p-6 space-y-4">
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Categories &amp; Subcategories ({categories.length})
                    </h2>
                    <div className="divide-y divide-zinc-100">
                      {categories.map((cat) => {
                        const parent = cat.parentId
                          ? categories.find((p) => p.id === cat.parentId)
                          : null;
                        return (
                          <div
                            key={cat.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono text-zinc-400 w-6">
                                #{cat.sortOrder}
                              </span>
                              <div>
                                <span className="font-bold text-zinc-950">
                                  {parent ? `${parent.name} → ` : ''}
                                  {cat.name}
                                </span>
                                <span className="ml-2 text-[11px] text-zinc-500 uppercase">
                                  {cat.gender}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setCatName(cat.name);
                                  setCatGender(cat.gender);
                                  setCatParentId(
                                    cat.parentId ? String(cat.parentId) : ''
                                  );
                                  setCatImageUrl(cat.imageUrl || '');
                                  setCatSort(String(cat.sortOrder));
                                }}
                                className="px-2.5 py-1 border border-zinc-300 font-semibold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCategory(cat.id)}
                                className="px-2.5 py-1 border border-zinc-300 text-red-700 cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 5. MANAGE COLLECTIONS */}
              {section === 'collections' && (
                <div className="bg-white border border-zinc-200 p-6 space-y-4">
                  <div className="border-b border-zinc-100 pb-3">
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Curate Storefront Collections
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Toggle which products appear under New Arrivals, Best Sellers,
                      Trending, Today&apos;s Offers, and Special Discounts.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {products.map((prod) => (
                      <div
                        key={prod.id}
                        className="p-3 border border-zinc-200 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <strong className="text-zinc-950">{prod.name}</strong>
                          <span className="block text-[11px] text-zinc-500">
                            {prod.sku} · {prod.category}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { key: 'isNewArrival', label: 'New Arrival' },
                              { key: 'isBestSeller', label: 'Best Seller' },
                              { key: 'isTrending', label: 'Trending' },
                              { key: 'isTodaysOffer', label: "Today's Offer" },
                              { key: 'isBestDeal', label: 'Best Deal' },
                              { key: 'isSpecialDiscount', label: 'Special Discount' },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.key}
                              type="button"
                              onClick={() => void handleToggleProductFlag(prod, f.key)}
                              className={`px-2 py-1 border text-[11px] font-semibold cursor-pointer ${
                                prod[f.key]
                                  ? 'bg-red-700 text-white border-red-700'
                                  : 'bg-white text-zinc-700 border-zinc-300'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 6. COMBO OFFERS */}
              {section === 'combos' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSaveCombo}
                    className="lg:col-span-5 bg-white border border-zinc-200 p-6 space-y-3 h-fit"
                  >
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      {editingComboId ? 'Edit Combo Pack' : 'Create Combo Offer'}
                    </h2>
                    <input
                      type="text"
                      required
                      value={comboName}
                      onChange={(e) => setComboName(e.target.value)}
                      placeholder="Combo Title (e.g. Gym Pro Combo: Tee + Shorts)"
                      className="w-full h-9 px-3 text-xs border border-zinc-300"
                    />
                    <textarea
                      rows={2}
                      value={comboDesc}
                      onChange={(e) => setComboDesc(e.target.value)}
                      placeholder="Short combo description..."
                      className="w-full p-2.5 text-xs border border-zinc-300"
                    />
                    <input
                      type="text"
                      required
                      value={comboImage}
                      onChange={(e) => setComboImage(e.target.value)}
                      placeholder="Image URL"
                      className="w-full h-9 px-3 text-xs border border-zinc-300"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-zinc-600 mb-1">
                          Combo Price ₹
                        </label>
                        <input
                          type="number"
                          required
                          min={50}
                          value={comboPrice}
                          onChange={(e) => setComboPrice(e.target.value)}
                          className="w-full h-9 px-2.5 text-xs border border-zinc-300"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-600 mb-1">
                          Pack Stock
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={comboStock}
                          onChange={(e) => setComboStock(e.target.value)}
                          className="w-full h-9 px-2.5 text-xs border border-zinc-300"
                        />
                      </div>
                    </div>

                    <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2">
                      <span className="block text-[11px] font-bold uppercase text-zinc-700">
                        Included Items ({comboItems.length})
                      </span>
                      {comboItems.map((it, idx) => (
                        <div
                          key={`${it.name}-${idx}`}
                          className="flex items-center justify-between text-xs bg-white p-1.5 border border-zinc-200"
                        >
                          <span>
                            {it.name} ({formatInr(it.individualPriceInr)})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setComboItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-red-700 text-[11px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newComboItemName}
                          onChange={(e) => setNewComboItemName(e.target.value)}
                          placeholder="Item name"
                          className="flex-1 h-8 px-2 text-xs border border-zinc-300 bg-white"
                        />
                        <input
                          type="number"
                          value={newComboItemPrice}
                          onChange={(e) => setNewComboItemPrice(e.target.value)}
                          placeholder="MRP ₹"
                          className="w-20 h-8 px-2 text-xs border border-zinc-300 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newComboItemName.trim()) return;
                            setComboItems((prev) => [
                              ...prev,
                              {
                                name: newComboItemName.trim(),
                                individualPriceInr: Number(newComboItemPrice || 0),
                              },
                            ]);
                            setNewComboItemName('');
                          }}
                          className="px-2.5 h-8 bg-zinc-950 text-white text-xs cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {['S', 'M', 'L', 'XL', 'XXL'].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() =>
                            setComboSizes((prev) =>
                              prev.includes(sz)
                                ? prev.filter((s) => s !== sz)
                                : [...prev, sz]
                            )
                          }
                          className={`px-2 py-1 text-[11px] font-bold border cursor-pointer ${
                            comboSizes.includes(sz)
                              ? 'bg-red-700 text-white border-red-700'
                              : 'border-zinc-300'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="w-full h-10 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                    >
                      {editingComboId ? 'Update Combo Pack' : 'Publish Combo Offer'}
                    </button>
                  </form>

                  <div className="lg:col-span-7 bg-white border border-zinc-200 p-6 space-y-3">
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Active Combo Offers ({combos.length})
                    </h2>
                    {combos.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 border border-zinc-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={mediaUrl(c.imageUrl)}
                            alt={c.name}
                            className="w-14 h-16 object-cover border border-zinc-200"
                          />
                          <div>
                            <strong className="text-sm text-zinc-950">
                              {c.name}
                            </strong>
                            <p className="text-zinc-600 tabular-nums">
                              Combo: <strong>{formatInr(c.comboPriceInr)}</strong>{' '}
                              (MRP {formatInr(c.individualTotalInr)} · Save{' '}
                              {formatInr(c.savingsInr)}) · Stock: {c.stockCount}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingComboId(c.id);
                              setComboName(c.name);
                              setComboDesc(c.description);
                              setComboImage(c.imageUrl);
                              setComboPrice(String(c.comboPriceInr));
                              setComboStock(String(c.stockCount));
                              setComboItems(c.items);
                            }}
                            className="px-2.5 py-1 border border-zinc-300 font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCombo(c.id)}
                            className="px-2.5 py-1 border border-zinc-300 text-red-700 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 7. DISCOUNTS & COUPONS */}
              {section === 'coupons' && (
                <div className="bg-white border border-zinc-200 p-6 space-y-5">
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Discount Coupons ({coupons.length})
                  </h2>

                  <form
                    onSubmit={handleCreateCoupon}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-4 border-b border-zinc-100"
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
                      className="sm:col-span-2 h-9 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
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
                            className="text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 8. ORDERS */}
              {section === 'orders' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 p-4">
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Customer Orders &amp; Store Bills ({filteredOrders.length})
                    </h2>
                    <div className="flex gap-1.5 text-xs">
                      {(['ALL', 'ONLINE', 'OFFLINE'] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => setOrderChannelFilter(ch)}
                          className={`px-3 py-1.5 font-bold uppercase border cursor-pointer ${
                            orderChannelFilter === ch
                              ? 'bg-red-700 text-white border-red-700'
                              : 'border-zinc-300 text-zinc-800'
                          }`}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="p-10 bg-white border border-zinc-200 text-center text-sm text-zinc-500">
                      No orders in this filter yet.
                    </div>
                  ) : (
                    filteredOrders.map((order) => (
                      <div
                        key={order.id}
                        className="p-5 bg-white border border-zinc-200 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                          <div>
                            <span className="font-mono text-sm font-bold text-zinc-950">
                              {order.orderNumber}
                            </span>
                            <span className="ml-2 text-[11px] uppercase font-bold px-2 py-0.5 bg-zinc-100 text-zinc-800">
                              {order.channel}
                            </span>
                            <span className="ml-3 text-xs text-zinc-700">
                              {order.customerName} · {order.phone}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-bold text-sm tabular-nums text-red-700">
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
                              {PRIMARY_ORDER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                              {!(PRIMARY_ORDER_STATUSES as readonly string[]).includes(
                                order.status
                              ) && <option value={order.status}>{order.status}</option>}
                            </select>
                          </div>
                        </div>

                        <div className="text-[11px] text-zinc-500 flex flex-wrap gap-3 font-mono">
                          <span>
                            Payment: {order.paymentMethod} ({order.paymentStatus})
                          </span>
                          {order.paymentRef && <span>UTR: {order.paymentRef}</span>}
                          <span>
                            Destination: {order.shippingAddress}, {order.shippingCity}
                            {order.shippingDistrict
                              ? `, ${order.shippingDistrict}`
                              : ''}
                            {order.shippingState ? `, ${order.shippingState}` : ''}{' '}
                            - {order.shippingPostalCode}
                          </span>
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

              {/* 9. CUSTOMERS */}
              {section === 'customers' && (
                <div className="bg-white border border-zinc-200 p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Registered Customers ({customers.length})
                  </h2>
                  {customers.length === 0 ? (
                    <p className="text-xs text-zinc-500">No customers registered yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-zinc-200 text-zinc-500 uppercase text-[10px]">
                            <th className="py-2 pr-3">Customer</th>
                            <th className="py-2 pr-3">Phone</th>
                            <th className="py-2 pr-3">Verified</th>
                            <th className="py-2 pr-3">Orders</th>
                            <th className="py-2 text-right">Total Spend</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {customers.map((c) => (
                            <tr key={c.id}>
                              <td className="py-2.5 pr-3">
                                <strong className="block text-zinc-950">
                                  {c.fullName}
                                </strong>
                                <span className="text-zinc-500">{c.email}</span>
                              </td>
                              <td className="py-2.5 pr-3 font-mono">
                                {c.phone || '—'}
                              </td>
                              <td className="py-2.5 pr-3">
                                {c.emailVerified ? (
                                  <span className="text-emerald-700 font-semibold">
                                    Verified
                                  </span>
                                ) : (
                                  <span className="text-amber-700">Pending</span>
                                )}
                              </td>
                              <td className="py-2.5 pr-3 tabular-nums">
                                {c.ordersCount}
                              </td>
                              <td className="py-2.5 text-right font-bold tabular-nums">
                                {formatInr(c.totalSpentInr)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 10. INVENTORY */}
              {section === 'inventory' && (
                <div className="bg-white border border-zinc-200 p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Inventory Control ({products.length} SKUs)
                  </h2>
                  <div className="divide-y divide-zinc-100">
                    {products.map((p) => (
                      <div
                        key={p.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <strong className="text-zinc-950">{p.name}</strong>
                          <span className="block text-[11px] font-mono text-zinc-500">
                            {p.sku} · {p.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            value={stockDrafts[p.id] ?? String(p.stockCount)}
                            onChange={(e) =>
                              setStockDrafts((prev) => ({
                                ...prev,
                                [p.id]: e.target.value,
                              }))
                            }
                            className="w-20 h-8 px-2 border border-zinc-300 tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => void handleUpdateStock(p.id)}
                            className="px-3 h-8 bg-zinc-950 text-white font-semibold hover:bg-red-700 cursor-pointer"
                          >
                            Update Stock
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 11. DELIVERY SETTINGS */}
              {section === 'delivery' && (
                <div className="bg-white border border-zinc-200 p-6 space-y-5">
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      State-Based Flat Delivery Matrix
                    </h2>
                    <p className="text-xs text-zinc-600 mt-1">
                      Default store rules: <strong>Tamil Nadu = ₹49</strong>,{' '}
                      <strong>All Other Indian States = ₹80</strong> flat per
                      order.
                    </p>
                  </div>

                  <form
                    onSubmit={handleSaveDeliveryRate}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pb-4 border-b border-zinc-100"
                  >
                    <select
                      value={rateState}
                      onChange={(e) => setRateState(e.target.value)}
                      className="h-9 px-2 text-xs border border-zinc-300 bg-white"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                      <option value="Other Indian States">Other Indian States</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      required
                      value={rateCharge}
                      onChange={(e) => setRateCharge(e.target.value)}
                      placeholder="Flat Charge ₹"
                      className="h-9 px-3 text-xs border border-zinc-300"
                    />
                    <button
                      type="submit"
                      className="h-9 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                    >
                      Save State Rate
                    </button>
                  </form>

                  <div className="divide-y divide-zinc-100 text-xs">
                    {deliveryRates.map((r) => (
                      <div
                        key={r.id}
                        className="py-2.5 flex items-center justify-between"
                      >
                        <div>
                          <strong className="text-zinc-950">{r.stateName}</strong>
                          {r.isDefaultOther && (
                            <span className="ml-2 text-[10px] font-mono bg-zinc-100 px-1.5 py-0.5">
                              Default Non-TN Fallback
                            </span>
                          )}
                        </div>
                        <span className="font-bold tabular-nums">
                          {formatInr(r.chargeInr)} flat
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 12. PAYMENT SETTINGS (UPI-ONLY) */}
              {section === 'payments' && settings && (
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-zinc-200 p-6 space-y-4"
                >
                  <div className="p-3 bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>UPI-Only Online Checkout Enforced:</strong> Cash on
                      Delivery (COD), Cards, and NetBanking are strictly disabled
                      for all online customer orders.
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Official Active UPI Payment Scanner
                  </h2>

                  <div className="p-4 bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row items-center gap-5">
                    <img
                      src={OFFICIAL_UPI_SCANNER_URL}
                      alt={`Official PhonePe UPI Payment Scanner — ${OFFICIAL_UPI_PAYEE_NAME}`}
                      className="w-48 border border-zinc-200 bg-white object-contain shrink-0"
                    />
                    <div className="space-y-1.5 text-xs text-zinc-700">
                      <p className="font-bold text-sm text-zinc-950">
                        Payee Name: {OFFICIAL_UPI_PAYEE_NAME}
                      </p>
                      <p>
                        All online customer checkouts and Tenkasi Store POS UPI
                        payments use <strong>only this PhonePe QR scanner</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-100">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Merchant UPI ID (VPA)
                      </label>
                      <input
                        type="text"
                        required
                        value={settings.upiId}
                        onChange={(e) =>
                          setSettings({ ...settings, upiId: e.target.value })
                        }
                        className="w-full h-10 px-3 text-xs font-mono border border-zinc-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Merchant Payee Name
                      </label>
                      <input
                        type="text"
                        required
                        value={settings.upiPayeeName}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            upiPayeeName: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-5 h-10 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                  >
                    Save UPI Merchant Details
                  </button>
                </form>
              )}

              {/* 13. WEBSITE BANNERS */}
              {section === 'banners' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSaveBanner}
                    className="lg:col-span-5 bg-white border border-zinc-200 p-6 space-y-3 h-fit"
                  >
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      {editingBannerId ? 'Edit Banner' : 'Add Website Banner'}
                    </h2>
                    <input
                      type="text"
                      required
                      value={bannerTitle}
                      onChange={(e) => setBannerTitle(e.target.value)}
                      placeholder="Banner Headline"
                      className="w-full h-9 px-3 text-xs border border-zinc-300"
                    />
                    <input
                      type="text"
                      value={bannerSubtitle}
                      onChange={(e) => setBannerSubtitle(e.target.value)}
                      placeholder="Subtitle"
                      className="w-full h-9 px-3 text-xs border border-zinc-300"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={bannerBadge}
                        onChange={(e) => setBannerBadge(e.target.value)}
                        placeholder="Badge text"
                        className="h-9 px-2 text-xs border border-zinc-300"
                      />
                      <select
                        value={bannerPlacement}
                        onChange={(e) =>
                          setBannerPlacement(e.target.value as 'HERO' | 'PROMO')
                        }
                        className="h-9 px-2 text-xs border border-zinc-300 bg-white"
                      >
                        <option value="HERO">HERO</option>
                        <option value="PROMO">PROMO</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={bannerCtaLabel}
                        onChange={(e) => setBannerCtaLabel(e.target.value)}
                        placeholder="CTA Label"
                        className="h-9 px-2 text-xs border border-zinc-300"
                      />
                      <input
                        type="text"
                        value={bannerCtaRoute}
                        onChange={(e) => setBannerCtaRoute(e.target.value)}
                        placeholder="Route (e.g. /combos)"
                        className="h-9 px-2 text-xs border border-zinc-300"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={bannerImageUrl}
                      onChange={(e) => setBannerImageUrl(e.target.value)}
                      placeholder="Image URL"
                      className="w-full h-9 px-3 text-xs border border-zinc-300"
                    />
                    <button
                      type="submit"
                      className="w-full h-10 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                    >
                      Save Banner
                    </button>
                  </form>

                  <div className="lg:col-span-7 bg-white border border-zinc-200 p-6 space-y-3">
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Active Website Banners ({banners.length})
                    </h2>
                    {banners.map((b) => (
                      <div
                        key={b.id}
                        className="p-3 border border-zinc-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={mediaUrl(b.imageUrl)}
                            alt={b.title}
                            className="w-16 h-12 object-cover border border-zinc-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-[10px] font-mono uppercase bg-red-50 text-red-700 px-1.5 py-0.5">
                              {b.placement}
                            </span>
                            <strong className="block text-zinc-950 truncate mt-0.5">
                              {b.title}
                            </strong>
                            <span className="text-zinc-500 truncate block">
                              {b.ctaRoute}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/banners/${b.id}`, {
                              method: 'DELETE',
                            });
                            await Promise.all([loadWorkspace(), refreshStorefront()]);
                          }}
                          className="text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 14. STORE INFORMATION */}
              {section === 'store-info' && settings && (
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-zinc-200 p-6 space-y-4"
                >
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Store Information &amp; Announcement Bar
                  </h2>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Top Announcement Bar Text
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
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Physical Store Address
                    </label>
                    <input
                      type="text"
                      value={settings.storeAddress}
                      onChange={(e) =>
                        setSettings({ ...settings, storeAddress: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs border border-zinc-300"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Business Email
                      </label>
                      <input
                        type="email"
                        value={settings.businessEmail}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            businessEmail: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 text-xs border border-zinc-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Instagram Profile URL
                      </label>
                      <input
                        type="url"
                        value={settings.instagramUrl}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            instagramUrl: e.target.value,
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
                  <button
                    type="submit"
                    className="px-5 h-10 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                  >
                    Save Store Information
                  </button>
                </form>
              )}

              {/* 15. SALES REPORTS & TENKASI POS */}
              {section === 'reports-pos' && (
                <div className="space-y-6">
                  {analytics && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="p-4 bg-white border border-zinc-200">
                        <span className="text-[11px] uppercase text-zinc-500 font-semibold">
                          Monthly Revenue
                        </span>
                        <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums mt-1">
                          {formatInr(analytics.monthlySalesInr)}
                        </p>
                      </div>
                      <div className="p-4 bg-white border border-zinc-200">
                        <span className="text-[11px] uppercase text-zinc-500 font-semibold">
                          Top Product
                        </span>
                        <p className="font-display text-base font-bold text-zinc-950 mt-1 truncate">
                          {analytics.bestSellingProducts[0]?.productName || '—'}
                        </p>
                      </div>
                      <div className="p-4 bg-white border border-zinc-200">
                        <span className="text-[11px] uppercase text-zinc-500 font-semibold">
                          Online vs Store POS
                        </span>
                        <p className="font-display text-xl font-bold text-zinc-950 mt-1 tabular-nums">
                          {analytics.onlineOrdersCount} / {analytics.offlineOrdersCount}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <form
                      onSubmit={handleOfflineSaleSubmit}
                      className="lg:col-span-6 bg-white border border-zinc-200 p-6 space-y-4"
                    >
                      <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
                        <Receipt className="w-4 h-4 text-red-700" />
                        <h2 className="font-display text-lg font-bold text-zinc-950">
                          Tenkasi Physical Store POS Billing
                        </h2>
                      </div>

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
                          <option
                            key={p.id}
                            value={p.id}
                            disabled={p.stockCount <= 0}
                          >
                            {p.sku} — {p.name} ({formatInr(p.sellingPriceInr)} · Stock:{' '}
                            {p.stockCount})
                          </option>
                        ))}
                      </select>

                      {selectedPosProduct && (
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            value={posSize}
                            onChange={(e) => setPosSize(e.target.value)}
                            className="h-9 px-2 text-xs border border-zinc-300 bg-white"
                          >
                            {selectedPosProduct.sizes.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <select
                            value={posColor}
                            onChange={(e) => setPosColor(e.target.value)}
                            className="h-9 px-2 text-xs border border-zinc-300 bg-white"
                          >
                            {selectedPosProduct.colors.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={selectedPosProduct.stockCount}
                            value={posQty}
                            onChange={(e) => setPosQty(Number(e.target.value))}
                            className="h-9 px-2 text-xs border border-zinc-300"
                          />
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
                          placeholder="Mobile (optional)"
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

                      {posPayment === 'STORE_UPI' && (
                        <div className="p-3 bg-zinc-50 border border-zinc-200 text-center space-y-2">
                          <img
                            src={OFFICIAL_UPI_SCANNER_URL}
                            alt={`Official PhonePe UPI Payment Scanner — ${OFFICIAL_UPI_PAYEE_NAME}`}
                            className="w-44 mx-auto border border-zinc-200 bg-white object-contain"
                          />
                          <p className="text-[11px] font-bold text-zinc-900">
                            Scan PhonePe QR ({OFFICIAL_UPI_PAYEE_NAME})
                          </p>
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 inline mr-1" /> Record
                        Walk-In Sale &amp; Sync Stock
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
                                  {o.items
                                    .map((i) => `${i.productName} ×${i.quantity}`)
                                    .join(', ')}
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
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
