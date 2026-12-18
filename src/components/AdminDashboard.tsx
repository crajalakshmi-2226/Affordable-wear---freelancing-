import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCheck,
  CheckCircle2,
  FolderTree,
  Image,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Maximize2,
  MessageCircle,
  Package,
  PackagePlus,
  Percent,
  Phone,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
  User,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { mediaUrl } from '../lib/api';
import {
  computeDiscountPercent,
  computeUnreadOrderIds,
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
  | 'order-detail'
  | 'customers'
  | 'inventory'
  | 'delivery'
  | 'payments'
  | 'banners'
  | 'store-info'
  | 'reports-pos';

const ADMIN_READ_ORDERS_KEY = 'aw_admin_read_order_ids_v1';

function readAcknowledgedOrderIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_READ_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => Number.isInteger(id) && id > 0)
      : [];
  } catch {
    return [];
  }
}

function writeAcknowledgedOrderIds(ids: number[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ADMIN_READ_ORDERS_KEY,
      JSON.stringify(Array.from(new Set(ids)).slice(-500))
    );
  } catch {
    // Ignore storage failure
  }
}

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

  // Orders filter & dedicated order detail + notifications
  const [orderChannelFilter, setOrderChannelFilter] = useState<
    'ALL' | 'ONLINE' | 'OFFLINE'
  >('ALL');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [proofZoomOrder, setProofZoomOrder] = useState<OrderRecord | null>(null);
  const [acknowledgedOrderIds, setAcknowledgedOrderIds] = useState<number[]>(
    () => readAcknowledgedOrderIds()
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [dismissedBannerOrderId, setDismissedBannerOrderId] = useState<
    number | null
  >(null);
  const notificationDropdownRef = useRef<HTMLDivElement | null>(null);
  const highestKnownOrderIdRef = useRef<number>(0);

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

  const acknowledgeOrders = useCallback((idsToAck: number[]) => {
    if (idsToAck.length === 0) return;
    setAcknowledgedOrderIds((prev) => {
      const merged = Array.from(new Set([...prev, ...idsToAck]));
      writeAcknowledgedOrderIds(merged);
      return merged;
    });
  }, []);

  const openDedicatedOrderDetail = useCallback(
    (order: OrderRecord) => {
      setSelectedOrderId(order.id);
      setSection('order-detail');
      setNotificationsOpen(false);
      acknowledgeOrders([order.id]);
    },
    [acknowledgeOrders]
  );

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
      const fetchedOrders: OrderRecord[] = data.orders || [];
      setOrders(fetchedOrders);
      const maxId = fetchedOrders.reduce((m, o) => Math.max(m, o.id), 0);
      if (maxId > highestKnownOrderIdRef.current) {
        highestKnownOrderIdRef.current = maxId;
      }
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

  // Live poll for incoming customer order notifications every 8 seconds
  useEffect(() => {
    if (!admin) return;
    const poll = async () => {
      try {
        const res = await adminFetch('/api/admin/notifications');
        if (!res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return;
        const data = await res.json();
        const latestOrders: OrderRecord[] = Array.isArray(data.orders)
          ? data.orders
          : [];
        if (latestOrders.length === 0) return;

        const maxIncoming = latestOrders.reduce((m, o) => Math.max(m, o.id), 0);
        if (
          highestKnownOrderIdRef.current > 0 &&
          maxIncoming > highestKnownOrderIdRef.current
        ) {
          setDismissedBannerOrderId(null);
        }
        highestKnownOrderIdRef.current = Math.max(
          highestKnownOrderIdRef.current,
          maxIncoming
        );

        setOrders((prev) => {
          const incomingById = new Map(latestOrders.map((o) => [o.id, o]));
          const preservedOlder = prev.filter((o) => !incomingById.has(o.id));
          return [...latestOrders, ...preservedOlder];
        });
      } catch {
        // Ignore transient poll errors
      }
    };

    const intervalId = window.setInterval(() => {
      void poll();
    }, 8000);
    return () => window.clearInterval(intervalId);
  }, [admin, adminFetch]);

  useEffect(() => {
    if (!notificationsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        notificationDropdownRef.current &&
        !notificationDropdownRef.current.contains(e.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [notificationsOpen]);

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

  const prepareAdminUploadPayload = async (
    file: File
  ): Promise<{ mimeType: string; base64Data: string }> => {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

    const normalizedType = file.type.toLowerCase();
    const isStandardWebType =
      normalizedType === 'image/jpeg' ||
      normalizedType === 'image/jpg' ||
      normalizedType === 'image/png' ||
      normalizedType === 'image/webp';

    if (isStandardWebType && file.size <= 1_400_000) {
      return {
        mimeType: normalizedType === 'image/jpg' ? 'image/jpeg' : normalizedType,
        base64Data: rawDataUrl,
      };
    }

    return await new Promise<{ mimeType: string; base64Data: string }>(
      (resolve, reject) => {
        const img = new window.Image();
        img.onload = () => {
          const maxDim = 1280;
          const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * ratio));
          const height = Math.max(1, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (isStandardWebType) {
              resolve({
                mimeType:
                  normalizedType === 'image/jpg' ? 'image/jpeg' : normalizedType,
                base64Data: rawDataUrl,
              });
              return;
            }
            reject(new Error('Could not process selected image file.'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          resolve({ mimeType: 'image/jpeg', base64Data: compressed });
        };
        img.onerror = () =>
          reject(new Error('Please select a valid JPG, PNG, or WebP photo.'));
        img.src = rawDataUrl;
      }
    );
  };

  const handleImageFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onUploaded?: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    setError(null);
    try {
      const payload = await prepareAdminUploadPayload(file);
      const res = await adminFetch('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Image upload failed.');
      } else if (onUploaded) {
        onUploaded(data.imageUrl);
        showToast('Combo photo uploaded.');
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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to read image file.'
      );
    } finally {
      setUploadingImage(false);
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
    if (!comboImage.trim()) {
      setError('Please upload a combo photo or paste an image URL.');
      return;
    }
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
  const filteredOrders = orders.filter((o) => {
    if (orderChannelFilter !== 'ALL' && o.channel !== orderChannelFilter) {
      return false;
    }
    if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) {
      return false;
    }
    const q = orderSearchQuery.trim().toLowerCase();
    if (!q) return true;
    const itemNames = o.items.map((it) => it.productName).join(' ');
    const hay = `${o.orderNumber} ${o.customerName} ${o.phone} ${o.customerEmail} ${o.shippingAddress} ${o.shippingCity} ${o.shippingDistrict} ${o.shippingState} ${o.shippingPostalCode} ${o.paymentRef} ${itemNames}`.toLowerCase();
    return hay.includes(q);
  });

  const onlineOrders = useMemo(
    () => orders.filter((o) => o.channel === 'ONLINE'),
    [orders]
  );
  const unreadOrderIds = useMemo(
    () => computeUnreadOrderIds(onlineOrders, acknowledgedOrderIds),
    [onlineOrders, acknowledgedOrderIds]
  );
  const unreadOrderIdSet = useMemo(
    () => new Set(unreadOrderIds),
    [unreadOrderIds]
  );
  const newestUnreadOrder = useMemo(
    () => onlineOrders.find((o) => unreadOrderIdSet.has(o.id)) || null,
    [onlineOrders, unreadOrderIdSet]
  );
  const selectedOrderDetail = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      {/* Top Admin Header with Notification Bell & Sign Out (Customer storefront stays locked until Sign Out) */}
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
              Signed in as {admin.displayName} ({admin.email}) · Owner session active
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Top Notification Bell for New Customer Orders */}
          <div className="relative" ref={notificationDropdownRef}>
            <button
              type="button"
              onClick={() => setNotificationsOpen((prev) => !prev)}
              aria-label="Order notifications"
              data-testid="owner-notifications-bell"
              className="relative inline-flex items-center gap-2 px-3.5 h-10 bg-white border-2 border-zinc-950 text-xs font-bold uppercase tracking-wider hover:border-red-700 cursor-pointer"
            >
              <Bell className="w-4 h-4 text-red-700" />
              <span className="hidden sm:inline">Notifications</span>
              {unreadOrderIds.length > 0 && (
                <span
                  data-testid="owner-notifications-badge"
                  className="px-1.5 py-0.5 bg-red-700 text-white font-mono text-[10px] font-bold leading-none"
                >
                  {unreadOrderIds.length}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div
                data-testid="owner-notifications-dropdown"
                className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96 bg-white border-2 border-zinc-950 shadow-2xl z-50"
              >
                <div className="px-4 py-3 bg-zinc-950 text-white flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-red-400" />
                    Order Alerts ({unreadOrderIds.length} Unread)
                  </span>
                  {unreadOrderIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => acknowledgeOrders(unreadOrderIds)}
                      className="inline-flex items-center gap-1 text-[10px] uppercase font-bold text-emerald-300 hover:text-white cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-96 overflow-y-auto divide-y divide-zinc-200">
                  {onlineOrders.length === 0 ? (
                    <p className="p-5 text-xs text-zinc-500 text-center">
                      No customer orders yet.
                    </p>
                  ) : (
                    onlineOrders.slice(0, 15).map((ord) => {
                      const isUnread = unreadOrderIdSet.has(ord.id);
                      return (
                        <button
                          key={`notif-${ord.id}`}
                          type="button"
                          onClick={() => openDedicatedOrderDetail(ord)}
                          className={`w-full text-left p-3.5 hover:bg-zinc-50 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                            isUnread ? 'bg-red-50/60' : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0 space-y-1 text-xs">
                            <div className="flex items-center gap-2">
                              {isUnread && (
                                <span className="w-2 h-2 rounded-full bg-red-700 shrink-0" />
                              )}
                              <span className="font-mono font-bold text-zinc-950">
                                {ord.orderNumber}
                              </span>
                              <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-zinc-100 text-zinc-700">
                                {ord.status}
                              </span>
                            </div>
                            <p className="font-semibold text-zinc-900 truncate">
                              {ord.customerName} · {ord.phone}
                            </p>
                            <p className="text-[11px] text-zinc-600 truncate">
                              {ord.shippingCity}, {ord.shippingState} ·{' '}
                              {ord.items.length} item(s)
                              {ord.paymentScreenshotUrl ? ' · Proof ✓' : ''}
                            </p>
                            <p className="text-[10px] text-zinc-400">
                              {new Date(ord.createdAt).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                          <span className="font-bold text-red-700 tabular-nums text-xs shrink-0">
                            {formatInr(ord.totalCents)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      setSection('orders');
                    }}
                    className="font-bold uppercase text-red-700 underline cursor-pointer"
                  >
                    Open Full Orders Page →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      void loadWorkspace();
                    }}
                    className="text-zinc-600 hover:text-zinc-950 font-semibold cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
              </div>
            )}
          </div>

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

      {/* Live Top Order Alert Bar when Unread Customer Orders Exist */}
      {newestUnreadOrder &&
        dismissedBannerOrderId !== newestUnreadOrder.id && (
          <div
            data-testid="owner-top-order-alert"
            className="bg-zinc-950 text-white border-l-4 border-red-600 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Bell className="w-4 h-4 text-red-400 shrink-0 animate-pulse" />
              <div className="min-w-0">
                <span className="font-bold uppercase tracking-wider text-red-400 mr-2">
                  New Customer Order:
                </span>
                <strong className="font-mono">{newestUnreadOrder.orderNumber}</strong>{' '}
                from <strong>{newestUnreadOrder.customerName}</strong> ({newestUnreadOrder.phone}) ·{' '}
                <strong className="text-emerald-400 tabular-nums">
                  {formatInr(newestUnreadOrder.totalCents)}
                </strong>{' '}
                · {newestUnreadOrder.shippingCity}, {newestUnreadOrder.shippingState}
                {newestUnreadOrder.paymentScreenshotUrl
                  ? ' · Payment Screenshot Attached ✓'
                  : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openDedicatedOrderDetail(newestUnreadOrder)}
                className="px-3 py-1.5 bg-red-700 text-white font-bold uppercase tracking-wider hover:bg-red-600 cursor-pointer"
              >
                View Full Details →
              </button>
              <button
                type="button"
                onClick={() => setDismissedBannerOrderId(newestUnreadOrder.id)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Dismiss top notification banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      {/* Mobile Scrollable Nav */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-2">
        {NAV_SECTIONS.map((item) => {
          const Icon = item.icon;
          const isActive =
            section === item.id ||
            (section === 'order-detail' && item.id === 'orders');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase border cursor-pointer whitespace-nowrap ${
                isActive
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
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-zinc-200 p-2 space-y-1 sticky top-6">
          {NAV_SECTIONS.map((item, idx) => {
            const Icon = item.icon;
            const active =
              section === item.id ||
              (section === 'order-detail' && item.id === 'orders');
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

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {(
                      [
                        { id: 'orders', label: `View Customer Orders (${orders.length})` },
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

                  {/* Direct Recent Customer Orders Feed on Owner Overview */}
                  <div className="p-5 bg-white border border-zinc-200 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                      <h2 className="font-display text-base font-bold uppercase text-zinc-950 flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-red-700" /> Recent Customer Orders ({orders.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSection('orders')}
                        className="text-xs font-bold uppercase text-red-700 underline underline-offset-4 cursor-pointer"
                      >
                        Manage All Detailed Orders →
                      </button>
                    </div>

                    {orders.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        No customer orders placed yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-zinc-200">
                        {orders.slice(0, 5).map((ord) => (
                          <div
                            key={`overview-ord-${ord.id}`}
                            className="py-3 first:pt-0 last:pb-0 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-zinc-950">
                                  {ord.orderNumber}
                                </span>
                                <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-zinc-100 text-zinc-700">
                                  {ord.status}
                                </span>
                                <span className="font-semibold text-zinc-900">
                                  {ord.customerName}
                                </span>
                                <span className="font-mono text-zinc-600">
                                  {ord.phone}
                                </span>
                                {ord.paymentScreenshotUrl && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                                    Screenshot ✓
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2.5">
                                <span className="font-bold text-red-700 tabular-nums">
                                  {formatInr(ord.totalCents)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openDedicatedOrderDetail(ord)}
                                  className="px-2.5 py-1 bg-zinc-950 text-white text-[10px] font-bold uppercase hover:bg-red-700 cursor-pointer"
                                >
                                  Open Details →
                                </button>
                              </div>
                            </div>
                            <p className="text-[11px] text-zinc-600">
                              Address: {ord.shippingAddress}, {ord.shippingCity}
                              {ord.shippingDistrict ? `, ${ord.shippingDistrict}` : ''},{' '}
                              {ord.shippingState} - {ord.shippingPostalCode} ·{' '}
                              <span className="font-mono">
                                {ord.paymentMethod}
                                {ord.paymentRef ? ` (${ord.paymentRef})` : ''}
                              </span>
                            </p>
                            <p className="text-[11px] text-zinc-700">
                              Items:{' '}
                              {ord.items
                                .map(
                                  (it) =>
                                    `${it.productName} (${it.selectedSize}/${it.selectedColor} × ${it.quantity})`
                                )
                                .join(', ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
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
                    <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase text-zinc-700">
                          Combo Offer Photo *
                        </span>
                        {comboImage.trim() && (
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Photo Ready ✓
                          </span>
                        )}
                      </div>

                      {comboImage.trim() && (
                        <div className="flex items-center gap-3 p-2 bg-white border border-zinc-200">
                          <img
                            src={mediaUrl(comboImage)}
                            alt="Combo offer preview"
                            className="w-14 h-16 object-cover border border-zinc-200 shrink-0 bg-zinc-100"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-semibold text-zinc-900 truncate">
                              {comboImage.startsWith('data:')
                                ? 'Uploaded Photo Ready'
                                : comboImage}
                            </p>
                            <button
                              type="button"
                              onClick={() => setComboImage('')}
                              className="mt-1 text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                            >
                              Remove Photo
                            </button>
                          </div>
                        </div>
                      )}

                      <label
                        data-testid="combo-upload-photo-btn"
                        className="w-full h-9 px-3 bg-zinc-950 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {uploadingImage
                            ? 'Uploading Photo...'
                            : comboImage.trim()
                              ? 'Change / Upload Photo'
                              : 'Upload Combo Photo'}
                        </span>
                        <input
                          id="combo-photo-upload-input"
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleImageFileUpload(e, (uploadedUrl) =>
                              setComboImage(uploadedUrl)
                            )
                          }
                        />
                      </label>

                      <input
                        type="text"
                        value={comboImage}
                        onChange={(e) => setComboImage(e.target.value)}
                        aria-label="Combo Photo URL"
                        placeholder="Or paste image URL (/assets/... or https://)"
                        className="w-full h-9 px-3 text-xs border border-zinc-300 bg-white"
                      />
                    </div>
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
                  <div className="bg-white border border-zinc-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="font-display text-lg font-bold text-zinc-950">
                        Customer Orders &amp; Store Bills ({filteredOrders.length})
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => void loadWorkspace()}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-zinc-300 text-zinc-800 font-semibold hover:border-red-700 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Refresh
                        </button>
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

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2 relative">
                        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={orderSearchQuery}
                          onChange={(e) => setOrderSearchQuery(e.target.value)}
                          placeholder="Search by Order ID, Customer Name, Phone, Address, UTR, or Product..."
                          className="w-full h-9 pl-9 pr-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                        />
                      </div>
                      <select
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value)}
                        aria-label="Filter orders by status"
                        className="h-9 px-2.5 text-xs border border-zinc-300 bg-white font-semibold"
                      >
                        <option value="ALL">All Order Statuses</option>
                        {PRIMARY_ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="p-10 bg-white border border-zinc-200 text-center text-sm text-zinc-500">
                      No orders matched this filter.
                    </div>
                  ) : (
                    filteredOrders.map((order) => (
                      <div
                        key={order.id}
                        className="p-5 bg-white border-2 border-zinc-200 hover:border-zinc-400 transition-colors space-y-4"
                      >
                        {/* Order Title Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-base font-bold text-zinc-950">
                                {order.orderNumber}
                              </span>
                              <span
                                className={`text-[10px] uppercase font-bold px-2 py-0.5 ${
                                  order.channel === 'ONLINE'
                                    ? 'bg-zinc-950 text-white'
                                    : 'bg-zinc-100 text-zinc-800 border border-zinc-300'
                                }`}
                              >
                                {order.channel === 'ONLINE'
                                  ? 'Online Order'
                                  : 'Tenkasi Store POS'}
                              </span>
                              <span className="text-[10px] uppercase font-bold px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {order.paymentMethod} · {order.paymentStatus}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500">
                              Ordered on{' '}
                              {new Date(order.createdAt).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <span className="block text-[10px] uppercase text-zinc-500 font-semibold">
                                Total Paid
                              </span>
                              <span className="font-bold text-base tabular-nums text-red-700">
                                {formatInr(order.totalCents)}
                              </span>
                            </div>
                            <select
                              value={order.status}
                              aria-label={`Order status for ${order.orderNumber}`}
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

                        {/* Detailed 3-Column Customer, Address, and Payment Breakdown */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                          {/* 1. Customer Details */}
                          <div className="p-3.5 bg-zinc-50 border border-zinc-200 space-y-1.5">
                            <p className="font-bold uppercase tracking-wider text-zinc-950 text-[11px] flex items-center gap-1.5 pb-1 border-b border-zinc-200">
                              <User className="w-3.5 h-3.5 text-red-700" />{' '}
                              Customer Details
                            </p>
                            <p>
                              <span className="text-zinc-500">Full Name:</span>{' '}
                              <strong className="text-zinc-950">
                                {order.customerName}
                              </strong>
                            </p>
                            <p className="flex items-center gap-1.5">
                              <span className="text-zinc-500">Mobile:</span>{' '}
                              <a
                                href={`tel:${order.phone.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1 font-mono font-bold text-red-700 hover:underline"
                              >
                                <Phone className="w-3 h-3" /> {order.phone}
                              </a>
                            </p>
                            <p className="text-[11px] text-zinc-600 truncate">
                              Checkout:{' '}
                              {order.customerEmail === 'guest@affordablewear.in'
                                ? 'Guest Checkout (Direct)'
                                : order.customerEmail}
                            </p>
                          </div>

                          {/* 2. Delivery Address */}
                          <div className="p-3.5 bg-zinc-50 border border-zinc-200 space-y-1.5">
                            <p className="font-bold uppercase tracking-wider text-zinc-950 text-[11px] flex items-center gap-1.5 pb-1 border-b border-zinc-200">
                              <MapPin className="w-3.5 h-3.5 text-red-700" />{' '}
                              Delivery Address
                            </p>
                            <p className="font-medium text-zinc-900 leading-snug">
                              {order.shippingAddress}
                            </p>
                            <p className="text-zinc-700">
                              City: <strong>{order.shippingCity}</strong>
                              {order.shippingDistrict
                                ? ` · Dist: ${order.shippingDistrict}`
                                : ''}
                            </p>
                            <p className="text-zinc-700">
                              State: <strong>{order.shippingState}</strong> · PIN:{' '}
                              <span className="font-mono font-bold text-zinc-950">
                                {order.shippingPostalCode}
                              </span>
                            </p>
                          </div>

                          {/* 3. Payment & Billing Breakdown */}
                          <div className="p-3.5 bg-zinc-50 border border-zinc-200 space-y-1 tabular-nums">
                            <p className="font-bold uppercase tracking-wider text-zinc-950 text-[11px] flex items-center gap-1.5 pb-1 border-b border-zinc-200">
                              <Receipt className="w-3.5 h-3.5 text-red-700" />{' '}
                              Payment &amp; Billing
                            </p>
                            {order.paymentRef && (
                              <div className="flex justify-between gap-2">
                                <span className="text-zinc-500">UPI UTR / Ref</span>
                                <span className="font-mono font-bold text-zinc-950">
                                  {order.paymentRef}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-zinc-500">Items MRP</span>
                              <span>{formatInr(order.subtotalCents)}</span>
                            </div>
                            {order.discountTotalCents > 0 && (
                              <div className="flex justify-between text-emerald-700">
                                <span>Offer Savings</span>
                                <span>-{formatInr(order.discountTotalCents)}</span>
                              </div>
                            )}
                            {order.couponDiscountInr > 0 && (
                              <div className="flex justify-between text-emerald-700">
                                <span>
                                  Coupon {order.couponCode ? `(${order.couponCode})` : ''}
                                </span>
                                <span>-{formatInr(order.couponDiscountInr)}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-zinc-500">
                                Delivery ({order.shippingState})
                              </span>
                              <span>{formatInr(order.deliveryChargeInr)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-zinc-950 pt-1 border-t border-zinc-200">
                              <span>Payable Total</span>
                              <span className="text-red-700">
                                {formatInr(order.totalCents)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {order.returnReason && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <strong>Return / Exchange Reason:</strong>{' '}
                            {order.returnReason}
                          </div>
                        )}

                        {/* Ordered Items Detailed Breakdown */}
                        <div className="border border-zinc-200 p-3.5 space-y-2.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-800">
                            Ordered Items ({order.items.length})
                          </p>
                          <div className="divide-y divide-zinc-100">
                            {order.items.map((it) => (
                              <div
                                key={it.id}
                                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <img
                                    src={mediaUrl(it.productImageUrl)}
                                    alt={it.productName}
                                    className="w-11 h-14 object-cover border border-zinc-200 shrink-0 bg-zinc-50"
                                  />
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="font-semibold text-zinc-950 truncate">
                                      {it.productName}
                                    </p>
                                    <p className="text-[11px] text-zinc-600">
                                      Size: <strong>{it.selectedSize}</strong> ·
                                      Colour: <strong>{it.selectedColor}</strong>{' '}
                                      · Qty: <strong>{it.quantity}</strong> · Unit:{' '}
                                      <strong>{formatInr(it.unitPriceCents)}</strong>
                                      {it.discountPercent > 0
                                        ? ` (${it.discountPercent}% OFF)`
                                        : ''}
                                    </p>
                                  </div>
                                </div>
                                <span className="tabular-nums font-bold text-zinc-950 shrink-0">
                                  {formatInr(it.lineTotalCents)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Payment Screenshot Proof & Dedicated Page Link */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                          <div className="flex items-center gap-2.5 text-xs">
                            {order.paymentScreenshotUrl ? (
                              <button
                                type="button"
                                onClick={() => setProofZoomOrder(order)}
                                className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold hover:border-emerald-600 cursor-pointer"
                              >
                                <img
                                  src={mediaUrl(order.paymentScreenshotUrl)}
                                  alt={`Payment proof for ${order.orderNumber}`}
                                  className="w-7 h-7 object-cover border border-emerald-400"
                                />
                                <span>Inspect Payment Screenshot</span>
                                <Maximize2 className="w-3 h-3" />
                              </button>
                            ) : (
                              <span className="text-[11px] text-zinc-500">
                                {order.channel === 'OFFLINE'
                                  ? 'In-store POS payment'
                                  : 'No screenshot attached'}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openDedicatedOrderDetail(order)}
                            className="px-3.5 py-2 bg-zinc-950 text-white text-[11px] font-bold uppercase tracking-wider hover:bg-red-700 cursor-pointer"
                          >
                            Open Full Order Page →
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 8B. DEDICATED CUSTOMER ORDER DETAIL PAGE */}
              {section === 'order-detail' && selectedOrderDetail && (
                <div
                  data-testid="owner-dedicated-order-page"
                  className="space-y-5"
                >
                  <div className="bg-white border-2 border-zinc-950 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => setSection('orders')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-zinc-300 text-xs font-bold uppercase hover:border-zinc-950 cursor-pointer whitespace-nowrap w-fit shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" /> Back to Orders
                      </button>
                      <div>
                        <span className="text-[10px] font-mono uppercase text-red-700 font-bold block">
                          Dedicated Customer Order View
                        </span>
                        <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950 font-mono whitespace-nowrap">
                          {selectedOrderDetail.orderNumber}
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        href={`tel:${selectedOrderDetail.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-zinc-300 bg-zinc-50 text-xs font-bold hover:border-red-700"
                      >
                        <Phone className="w-3.5 h-3.5 text-red-700" /> Call Customer
                      </a>
                      <a
                        href={`https://wa.me/${selectedOrderDetail.phone.replace(/[^0-9]/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(
                          `Hello ${selectedOrderDetail.customerName}, your Affordable Wear order ${selectedOrderDetail.orderNumber} (${selectedOrderDetail.status}) update:`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 text-white text-xs font-bold uppercase hover:bg-zinc-950"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </a>
                      <select
                        value={selectedOrderDetail.status}
                        aria-label={`Order status for ${selectedOrderDetail.orderNumber}`}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            selectedOrderDetail.id,
                            e.target.value as OrderStatus
                          )
                        }
                        className="h-9 px-3 text-xs font-bold border-2 border-zinc-950 bg-white"
                      >
                        {PRIMARY_ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                        {!(PRIMARY_ORDER_STATUSES as readonly string[]).includes(
                          selectedOrderDetail.status
                        ) && (
                          <option value={selectedOrderDetail.status}>
                            {selectedOrderDetail.status}
                          </option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Customer Info, Delivery Address, and Billing Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="bg-white border border-zinc-200 p-5 space-y-2">
                      <h3 className="font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5 pb-2 border-b border-zinc-100">
                        <User className="w-4 h-4 text-red-700" /> Customer Information
                      </h3>
                      <p>
                        <span className="text-zinc-500 block text-[11px]">Full Name</span>
                        <strong className="text-sm text-zinc-950">
                          {selectedOrderDetail.customerName}
                        </strong>
                      </p>
                      <p>
                        <span className="text-zinc-500 block text-[11px]">Mobile Number</span>
                        <strong className="font-mono text-sm text-red-700">
                          {selectedOrderDetail.phone}
                        </strong>
                      </p>
                      <p>
                        <span className="text-zinc-500 block text-[11px]">Checkout Mode / Email</span>
                        <span className="font-medium text-zinc-800">
                          {selectedOrderDetail.customerEmail === 'guest@affordablewear.in'
                            ? 'Guest Checkout (No Login)'
                            : selectedOrderDetail.customerEmail}
                        </span>
                      </p>
                      <p className="text-[11px] text-zinc-500 pt-1">
                        Placed:{' '}
                        {new Date(selectedOrderDetail.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <div className="bg-white border border-zinc-200 p-5 space-y-2">
                      <h3 className="font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5 pb-2 border-b border-zinc-100">
                        <MapPin className="w-4 h-4 text-red-700" /> Complete Delivery Address
                      </h3>
                      <p className="text-sm font-semibold text-zinc-950 leading-snug">
                        {selectedOrderDetail.shippingAddress}
                      </p>
                      <p>
                        <span className="text-zinc-500">City / Town:</span>{' '}
                        <strong className="text-zinc-950">
                          {selectedOrderDetail.shippingCity}
                        </strong>
                      </p>
                      {selectedOrderDetail.shippingDistrict && (
                        <p>
                          <span className="text-zinc-500">District:</span>{' '}
                          <strong className="text-zinc-950">
                            {selectedOrderDetail.shippingDistrict}
                          </strong>
                        </p>
                      )}
                      <p>
                        <span className="text-zinc-500">State &amp; PIN:</span>{' '}
                        <strong className="text-zinc-950">
                          {selectedOrderDetail.shippingState} –{' '}
                          <span className="font-mono">
                            {selectedOrderDetail.shippingPostalCode}
                          </span>
                        </strong>
                      </p>
                    </div>

                    <div className="bg-white border border-zinc-200 p-5 space-y-2 tabular-nums">
                      <h3 className="font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5 pb-2 border-b border-zinc-100">
                        <Receipt className="w-4 h-4 text-red-700" /> Payment &amp; Billing
                      </h3>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Method / Status</span>
                        <span className="font-bold text-emerald-700">
                          {selectedOrderDetail.paymentMethod} · {selectedOrderDetail.paymentStatus}
                        </span>
                      </div>
                      {selectedOrderDetail.paymentRef && (
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Reference / UTR</span>
                          <span className="font-mono font-bold text-zinc-950">
                            {selectedOrderDetail.paymentRef}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Items MRP Total</span>
                        <span>{formatInr(selectedOrderDetail.subtotalCents)}</span>
                      </div>
                      {selectedOrderDetail.discountTotalCents > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Product / Combo Savings</span>
                          <span>-{formatInr(selectedOrderDetail.discountTotalCents)}</span>
                        </div>
                      )}
                      {selectedOrderDetail.couponDiscountInr > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>
                            Coupon{' '}
                            {selectedOrderDetail.couponCode
                              ? `(${selectedOrderDetail.couponCode})`
                              : ''}
                          </span>
                          <span>-{formatInr(selectedOrderDetail.couponDiscountInr)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-zinc-500">
                          Delivery ({selectedOrderDetail.shippingState})
                        </span>
                        <span>{formatInr(selectedOrderDetail.deliveryChargeInr)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-bold pt-2 border-t border-zinc-200">
                        <span>Total Paid</span>
                        <span className="text-red-700">
                          {formatInr(selectedOrderDetail.totalCents)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Customer Payment Screenshot Proof Section */}
                  <div className="bg-white border-2 border-emerald-700 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        Customer UPI Payment Screenshot Proof
                      </h3>
                      {selectedOrderDetail.paymentScreenshotUrl && (
                        <button
                          type="button"
                          onClick={() => setProofZoomOrder(selectedOrderDetail)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-950 text-white text-xs font-bold uppercase hover:bg-red-700 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" /> Zoom Fullscreen
                        </button>
                      )}
                    </div>
                    {selectedOrderDetail.paymentScreenshotUrl ? (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setProofZoomOrder(selectedOrderDetail)}
                          className="border-2 border-zinc-200 hover:border-red-700 cursor-zoom-in bg-zinc-50 p-1"
                        >
                          <img
                            src={mediaUrl(selectedOrderDetail.paymentScreenshotUrl)}
                            alt={`Customer payment screenshot for ${selectedOrderDetail.orderNumber}`}
                            className="w-48 max-h-64 object-contain"
                          />
                        </button>
                        <div className="text-xs text-zinc-700 space-y-1">
                          <p className="font-bold text-emerald-800">
                            Verified UPI Screenshot Attached by Customer ✓
                          </p>
                          <p>
                            Reference:{' '}
                            <span className="font-mono font-semibold text-zinc-950">
                              {selectedOrderDetail.paymentRef || 'SCREENSHOT-ATTACHED'}
                            </span>
                          </p>
                          <p className="text-zinc-500">
                            Click the screenshot thumbnail to inspect full resolution before dispatching.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500">
                        No uploaded payment screenshot on this order record.
                      </p>
                    )}
                  </div>

                  {/* Full Ordered Items Table */}
                  <div className="bg-white border border-zinc-200 p-5 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-950 pb-2 border-b border-zinc-100">
                      Ordered Garments &amp; Items ({selectedOrderDetail.items.length})
                    </h3>
                    <div className="divide-y divide-zinc-100">
                      {selectedOrderDetail.items.map((it) => (
                        <div
                          key={it.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={mediaUrl(it.productImageUrl)}
                              alt={it.productName}
                              className="w-12 h-14 object-cover border border-zinc-200 shrink-0 bg-zinc-50"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-bold text-zinc-950 truncate">
                                {it.productName}
                              </p>
                              <p className="text-zinc-600">
                                Size: <strong>{it.selectedSize}</strong> · Colour:{' '}
                                <strong>{it.selectedColor}</strong> · Qty:{' '}
                                <strong>{it.quantity}</strong> · Unit Price:{' '}
                                <strong>{formatInr(it.unitPriceCents)}</strong>
                                {it.discountPercent > 0
                                  ? ` (${it.discountPercent}% OFF)`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-bold text-sm text-zinc-950 tabular-nums shrink-0">
                            {formatInr(it.lineTotalCents)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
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

      {/* Fullscreen Payment Screenshot Lightbox Modal */}
      {proofZoomOrder && proofZoomOrder.paymentScreenshotUrl && (
        <div
          onClick={() => setProofZoomOrder(null)}
          className="fixed inset-0 z-[70] bg-zinc-950/90 flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-red-700 max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200">
              <div>
                <p className="text-[10px] font-mono uppercase text-red-700 font-bold">
                  Customer Payment Proof · {proofZoomOrder.orderNumber}
                </p>
                <p className="text-xs font-bold text-zinc-950">
                  {proofZoomOrder.customerName} ({proofZoomOrder.phone}) ·{' '}
                  {formatInr(proofZoomOrder.totalCents)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofZoomOrder(null)}
                className="p-1.5 text-zinc-600 hover:text-red-700 cursor-pointer"
                aria-label="Close payment screenshot modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={mediaUrl(proofZoomOrder.paymentScreenshotUrl)}
              alt={`Customer payment screenshot for ${proofZoomOrder.orderNumber}`}
              className="w-full max-h-[75vh] object-contain border border-zinc-200 bg-zinc-50 mx-auto"
            />
          </div>
        </div>
      )}
    </section>
  );
}
