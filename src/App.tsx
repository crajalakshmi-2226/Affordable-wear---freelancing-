import {
  ArrowRight,
  Clock,
  ExternalLink,
  Flame,
  History,
  Instagram,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  TrendingUp,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminAuthView } from './components/AdminAuthView';
import { AdminDashboard } from './components/AdminDashboard';
import { BagDrawer } from './components/BagDrawer';
import { CustomerAccountViews } from './components/CustomerAccountViews';
import { InfoPagesView } from './components/InfoPagesView';
import { Navbar } from './components/Navbar';
import { OrderTrackingView } from './components/OrderTrackingView';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { mediaUrl } from './lib/api';
import { formatInr, OFFICIAL_LOGO_URL } from './lib/commerce';
import type {
  AppRoute,
  CategoryRecord,
  ComboRecord,
  ProductGender,
  ProductRecord,
} from './types';

function parseRoute(pathname: string): AppRoute {
  if (pathname === '/men') return '/men';
  if (pathname === '/collections') return '/collections';
  if (pathname === '/new-arrivals') return '/new-arrivals';
  if (pathname === '/combos') return '/combos';
  if (pathname === '/offers') return '/offers';
  if (pathname === '/wishlist') return '/wishlist';
  if (pathname === '/orders') return '/track-order';
  if (pathname === '/track-order') return '/track-order';
  if (pathname === '/account' || pathname === '/login' || pathname === '/signup') {
    return '/';
  }
  if (pathname === '/admin/login') return '/admin/login';
  if (pathname === '/admin') return '/admin';
  if (pathname === '/about') return '/about';
  if (pathname === '/contact') return '/contact';
  if (pathname === '/faqs') return '/faqs';
  if (pathname === '/privacy-policy') return '/privacy-policy';
  if (pathname === '/terms') return '/terms';
  if (pathname === '/shipping-policy') return '/shipping-policy';
  if (pathname === '/return-policy') return '/return-policy';
  if (pathname.startsWith('/collection/')) {
    return pathname as AppRoute;
  }
  return '/';
}

function ComboOfferCard({ combo }: { combo: ComboRecord }) {
  const { addComboToCart } = useStore();
  const [selectedSize, setSelectedSize] = useState(combo.sizes[0] || 'M');
  const [selectedColor, setSelectedColor] = useState(
    combo.colors[0] || 'Assorted Pack'
  );
  const outOfStock = combo.stockCount <= 0;

  return (
    <article className="bg-white border border-zinc-200 hover:border-red-700 transition-colors flex flex-col">
      <div className="relative aspect-[4/3] bg-zinc-100 overflow-hidden">
        <img
          src={mediaUrl(combo.imageUrl)}
          alt={combo.name}
          loading="lazy"
          className="w-full h-full object-cover object-top"
        />
        <span className="absolute top-2.5 left-2.5 bg-red-700 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1">
          Save {formatInr(combo.savingsInr)} ({combo.discountPercent}% OFF)
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-red-700 font-bold">
            Bundle Pack · {combo.items.length} Items
          </span>
          <h3 className="font-display text-base font-bold text-zinc-950 leading-snug">
            {combo.name}
          </h3>
          <p className="text-xs text-zinc-600 line-clamp-2">{combo.description}</p>
          <ul className="text-[11px] text-zinc-700 space-y-0.5 pt-1">
            {combo.items.map((it, idx) => (
              <li key={`${it.name}-${idx}`}>
                • {it.name} (Value {formatInr(it.individualPriceInr)})
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 pt-2 border-t border-zinc-100">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              aria-label={`Select size for ${combo.name}`}
              className="h-8 px-2 text-xs border border-zinc-300 bg-white font-semibold"
            >
              {combo.sizes.map((sz) => (
                <option key={sz} value={sz}>
                  Size {sz}
                </option>
              ))}
            </select>
            <select
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              aria-label={`Select pack for ${combo.name}`}
              className="h-8 px-2 text-xs border border-zinc-300 bg-white font-semibold"
            >
              {combo.colors.map((cl) => (
                <option key={cl} value={cl}>
                  {cl}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="tabular-nums">
              <span className="text-lg font-bold text-zinc-950">
                {formatInr(combo.comboPriceInr)}
              </span>
              <span className="text-xs text-zinc-400 line-through ml-1.5">
                {formatInr(combo.individualTotalInr)}
              </span>
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => addComboToCart(combo, selectedSize, selectedColor, 1)}
              className="px-3.5 h-9 bg-red-700 text-white text-[11px] font-bold uppercase tracking-wider hover:bg-zinc-950 disabled:bg-zinc-300 cursor-pointer inline-flex items-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{outOfStock ? 'Sold Out' : 'Add Combo'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function StorefrontApp() {
  const { admin } = useAuth();
  const {
    products,
    categories,
    combos,
    banners,
    settings,
    recentlyViewedIds,
    loadingStorefront,
    storefrontError,
    refreshStorefront,
  } = useStore();

  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname)
  );
  const [trackedOrderQueryId, setTrackedOrderQueryId] = useState<string>(() =>
    new URLSearchParams(window.location.search).get('orderId') || ''
  );
  const [selectedProduct, setSelectedProduct] = useState<ProductRecord | null>(
    null
  );

  // Search & Multi-Facet Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSize, setFilterSize] = useState('');
  const [filterColor, setFilterColor] = useState('');
  const [filterMaxPrice, setFilterMaxPrice] = useState<number | ''>('');
  const [filterMinDiscount, setFilterMinDiscount] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'latest' | 'price-asc' | 'price-desc'>(
    'latest'
  );
  const [offerFilterTab, setOfferFilterTab] = useState<
    'all' | 'todays' | 'best-deals' | 'special'
  >('all');

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const resolved = parseRoute(window.location.pathname);
    if (resolved === '/' && window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    const onPopState = () => {
      if (admin) {
        if (window.location.pathname !== '/admin') {
          window.history.replaceState({}, '', '/admin');
        }
        setRoute('/admin');
        return;
      }
      setRoute(parseRoute(window.location.pathname));
      setTrackedOrderQueryId(
        new URLSearchParams(window.location.search).get('orderId') || ''
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [admin]);

  const wasAdminSignedInRef = useRef<boolean>(Boolean(admin));

  useEffect(() => {
    if (admin) {
      wasAdminSignedInRef.current = true;
      if (window.location.pathname !== '/admin') {
        window.history.replaceState({}, '', '/admin');
      }
      if (route !== '/admin') {
        setRoute('/admin');
      }
    } else if (wasAdminSignedInRef.current) {
      wasAdminSignedInRef.current = false;
      if (window.location.pathname.startsWith('/admin')) {
        window.history.replaceState({}, '', '/');
      }
      if (route === '/admin') {
        setRoute('/');
      }
    }
  }, [admin, route]);

  const navigate = useCallback(
    (nextRoute: AppRoute, orderId?: string) => {
      if (admin && nextRoute !== '/admin') {
        if (window.location.pathname !== '/admin') {
          window.history.replaceState({}, '', '/admin');
        }
        setRoute('/admin');
        return;
      }
      const targetUrl =
        nextRoute === '/track-order' && orderId
          ? `/track-order?orderId=${encodeURIComponent(orderId)}`
          : nextRoute;
      if (window.location.pathname + window.location.search !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
      setTrackedOrderQueryId(orderId || '');
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [admin]
  );

  const openCollection = (cat: CategoryRecord) => {
    navigate(`/collection/${cat.slug}`);
  };

  const handleOpenSearch = () => {
    if (
      route !== '/collections' &&
      route !== '/men' &&
      !route.startsWith('/collection/')
    ) {
      navigate('/collections');
    }
    setTimeout(() => searchInputRef.current?.focus(), 120);
  };

  const activeCollectionSlug = route.startsWith('/collection/')
    ? route.replace('/collection/', '')
    : null;

  const activeCollectionCategory = useMemo(
    () =>
      activeCollectionSlug
        ? categories.find((c) => c.slug === activeCollectionSlug) || null
        : null,
    [activeCollectionSlug, categories]
  );

  const scopedGender: ProductGender | null = useMemo(() => {
    if (route === '/men') return 'MEN';
    if (activeCollectionCategory && activeCollectionCategory.gender !== 'UNISEX') {
      return activeCollectionCategory.gender;
    }
    return null;
  }, [route, activeCollectionCategory]);

  const baseCatalogProducts = useMemo(() => {
    let list = [...products];
    if (route === '/men') {
      list = list.filter((p) => p.gender === 'MEN');
    } else if (route === '/new-arrivals') {
      list = list.filter((p) => p.isNewArrival);
    } else if (route === '/offers') {
      list = list.filter(
        (p) =>
          p.discountPercent > 0 ||
          p.isTodaysOffer ||
          p.isBestDeal ||
          p.isSpecialDiscount
      );
      if (offerFilterTab === 'todays') {
        list = list.filter((p) => p.isTodaysOffer);
      } else if (offerFilterTab === 'best-deals') {
        list = list.filter((p) => p.isBestDeal);
      } else if (offerFilterTab === 'special') {
        list = list.filter((p) => p.isSpecialDiscount);
      }
    } else if (activeCollectionCategory) {
      const childIds = categories
        .filter((c) => c.parentId === activeCollectionCategory.id)
        .map((c) => c.id);
      list = list.filter((p) => {
        const matchesCat =
          p.categoryId === activeCollectionCategory.id ||
          (p.categoryId !== null && childIds.includes(p.categoryId)) ||
          p.category.toLowerCase() ===
            activeCollectionCategory.name.toLowerCase();
        if (activeCollectionCategory.gender === 'UNISEX') {
          return matchesCat;
        }
        return matchesCat && p.gender === activeCollectionCategory.gender;
      });
    }
    return list;
  }, [products, categories, route, activeCollectionCategory, offerFilterTab]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = baseCatalogProducts.filter((p) => {
      if (q) {
        const hay = `${p.name} ${p.category} ${p.sku} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterSize && !p.sizes.includes(filterSize)) return false;
      if (
        filterColor &&
        !p.colors.some((c) => c.toLowerCase() === filterColor.toLowerCase())
      ) {
        return false;
      }
      if (filterMaxPrice !== '' && p.sellingPriceInr > Number(filterMaxPrice)) {
        return false;
      }
      if (filterMinDiscount > 0 && p.discountPercent < filterMinDiscount) {
        return false;
      }
      if (inStockOnly && p.stockCount <= 0) return false;
      return true;
    });

    if (sortBy === 'price-asc') {
      list.sort((a, b) => a.sellingPriceInr - b.sellingPriceInr);
    } else if (sortBy === 'price-desc') {
      list.sort((a, b) => b.sellingPriceInr - a.sellingPriceInr);
    }
    return list;
  }, [
    baseCatalogProducts,
    searchQuery,
    filterSize,
    filterColor,
    filterMaxPrice,
    filterMinDiscount,
    inStockOnly,
    sortBy,
  ]);

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    baseCatalogProducts.forEach((p) => p.sizes.forEach((s) => set.add(s)));
    return Array.from(set);
  }, [baseCatalogProducts]);

  const availableColors = useMemo(() => {
    const set = new Set<string>();
    baseCatalogProducts.forEach((p) => p.colors.forEach((c) => set.add(c)));
    return Array.from(set);
  }, [baseCatalogProducts]);

  const menCategories = useMemo(
    () => categories.filter((c) => c.gender === 'MEN'),
    [categories]
  );
  const unisexCategories = useMemo(
    () => categories.filter((c) => c.gender === 'UNISEX'),
    [categories]
  );
  const menProducts = useMemo(
    () => products.filter((p) => p.gender === 'MEN'),
    [products]
  );
  const todaysOfferProducts = useMemo(
    () => products.filter((p) => p.isTodaysOffer),
    [products]
  );
  const bestDealProducts = useMemo(
    () => products.filter((p) => p.isBestDeal),
    [products]
  );
  const specialDiscountProducts = useMemo(
    () => products.filter((p) => p.isSpecialDiscount),
    [products]
  );
  const trendingProducts = useMemo(
    () => products.filter((p) => p.isTrending),
    [products]
  );
  const newArrivalProducts = useMemo(
    () => products.filter((p) => p.isNewArrival),
    [products]
  );
  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is ProductRecord => Boolean(p)),
    [recentlyViewedIds, products]
  );

  const heroBanner = useMemo(
    () => banners.find((b) => b.placement === 'HERO' && b.isActive) || null,
    [banners]
  );
  const promoBanner = useMemo(
    () => banners.find((b) => b.placement === 'PROMO' && b.isActive) || null,
    [banners]
  );

  const resetFilters = () => {
    setSearchQuery('');
    setFilterSize('');
    setFilterColor('');
    setFilterMaxPrice('');
    setFilterMinDiscount(0);
    setInStockOnly(false);
    setSortBy('latest');
  };

  const isCatalogRoute =
    route === '/men' ||
    route === '/collections' ||
    route === '/new-arrivals' ||
    route === '/offers' ||
    route.startsWith('/collection/');

  const isInfoRoute =
    route === '/about' ||
    route === '/contact' ||
    route === '/faqs' ||
    route === '/privacy-policy' ||
    route === '/terms' ||
    route === '/shipping-policy' ||
    route === '/return-policy';

  const mapsUrl = 'https://maps.app.goo.gl/tPwuecmuAxyxRmAPA';
  const whatsappUrl = `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    'Hello Affordable Wears Tenkasi! I would like to enquire about a product.'
  )}`;

  const renderCategoryPillRail = (cats: CategoryRecord[]) => (
    <div className="flex items-center gap-2 overflow-x-auto pb-2">
      {cats.map((cat) => (
        <button
          key={cat.id}
          type="button"
          onClick={() => openCollection(cat)}
          className={`shrink-0 px-4 py-2 text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
            activeCollectionCategory?.id === cat.id
              ? 'bg-red-700 text-white border-red-700'
              : 'bg-white text-zinc-900 border-zinc-300 hover:border-red-700'
          }`}
        >
          {cat.name}
        </button>
      ))}
    </div>
  );

  // Lock authenticated owners inside the private Owner Portal until explicit Sign Out
  if (admin) {
    return (
      <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-950">
        <main className="flex-1">
          <AdminDashboard navigate={navigate} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-950">
      <Navbar
        currentRoute={route}
        navigate={navigate}
        onOpenSearch={handleOpenSearch}
      />

      <main className="flex-1">
        {route === '/admin/login' ? (
          <AdminAuthView navigate={navigate} />
        ) : route === '/admin' ? (
          <AdminDashboard navigate={navigate} />
        ) : route === '/track-order' ? (
          <OrderTrackingView
            navigate={navigate}
            initialOrderId={trackedOrderQueryId}
          />
        ) : route === '/wishlist' ? (
          <CustomerAccountViews
            activeView="wishlist"
            navigate={navigate}
            onTrackOrder={(orderNumber) => navigate('/track-order', orderNumber)}
            onSelectProduct={setSelectedProduct}
          />
        ) : isInfoRoute ? (
          <InfoPagesView
            route={
              route as
                | '/about'
                | '/contact'
                | '/faqs'
                | '/privacy-policy'
                | '/terms'
                | '/shipping-policy'
                | '/return-policy'
            }
            navigate={navigate}
          />
        ) : route === '/combos' ? (
          /* DEDICATED COMBO OFFERS PAGE */
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-red-700 font-bold">
                  Affordable Wear Bundle Deals
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-zinc-950">
                  Combo Offers
                </h1>
                <p className="text-xs text-zinc-600">
                  Value-packed menswear bundles priced lower than single-piece
                  purchases. Flat ₹49 delivery across Tamil Nadu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/collections')}
                className="text-xs font-bold uppercase underline underline-offset-4 text-red-700 cursor-pointer self-start md:self-auto"
              >
                Browse Individual Items →
              </button>
            </div>

            {combos.length === 0 ? (
              <div className="p-12 border border-zinc-200 text-center space-y-3">
                <p className="text-sm text-zinc-600">
                  No active combo bundles right now. Check back soon or explore
                  Today&apos;s Offers.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/offers')}
                  className="px-5 py-2.5 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                >
                  View Special Offers
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {combos.map((combo) => (
                  <ComboOfferCard key={combo.id} combo={combo} />
                ))}
              </div>
            )}
          </section>
        ) : isCatalogRoute ? (
          /* DEDICATED COLLECTION / MEN / OFFERS / NEW ARRIVALS VIEW */
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-red-700 font-bold">
                  {scopedGender
                    ? `${scopedGender} Exclusive Collection`
                    : 'Affordable Wear Dynamic Catalogue'}
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-zinc-950">
                  {route === '/men'
                    ? "Men's Collection"
                    : route === '/new-arrivals'
                      ? 'New Arrivals'
                      : route === '/offers'
                        ? 'Special Offers & Best Deals'
                        : activeCollectionCategory
                          ? `${activeCollectionCategory.gender} · ${activeCollectionCategory.name}`
                          : 'All Collections'}
                </h1>
                <p className="text-xs text-zinc-600">
                  Showing {filteredProducts.length} product
                  {filteredProducts.length === 1 ? '' : 's'} · Flat TN ₹49 /
                  Other States ₹80 delivery
                </p>
              </div>

              {route === '/offers' && (
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Offers' },
                      { id: 'todays', label: "Today's Offers" },
                      { id: 'best-deals', label: 'Best Deals' },
                      { id: 'special', label: 'Special Discounts' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setOfferFilterTab(t.id)}
                      className={`px-3.5 py-2 text-xs font-bold uppercase border cursor-pointer ${
                        offerFilterTab === t.id
                          ? 'bg-red-700 text-white border-red-700'
                          : 'bg-white text-zinc-800 border-zinc-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {route === '/men' && renderCategoryPillRail(menCategories)}
            {route === '/collections' &&
              renderCategoryPillRail([
                ...menCategories,
                ...unisexCategories,
              ])}

            {/* Search & Multi-Facet Filter Bar */}
            <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4 relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search product name, SKU, or category..."
                    className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-zinc-300 focus:outline-none focus:border-red-700"
                  />
                </div>

                <div className="md:col-span-2">
                  <select
                    value={filterSize}
                    onChange={(e) => setFilterSize(e.target.value)}
                    aria-label="Filter by size"
                    className="w-full h-10 px-2.5 text-xs bg-white border border-zinc-300"
                  >
                    <option value="">All Sizes</option>
                    {availableSizes.map((s) => (
                      <option key={s} value={s}>
                        Size {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={filterColor}
                    onChange={(e) => setFilterColor(e.target.value)}
                    aria-label="Filter by colour"
                    className="w-full h-10 px-2.5 text-xs bg-white border border-zinc-300"
                  >
                    <option value="">All Colours</option>
                    {availableColors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={filterMaxPrice}
                    onChange={(e) =>
                      setFilterMaxPrice(
                        e.target.value ? Number(e.target.value) : ''
                      )
                    }
                    aria-label="Filter by price range"
                    className="w-full h-10 px-2.5 text-xs bg-white border border-zinc-300"
                  >
                    <option value="">Any Price</option>
                    <option value="299">Under ₹299</option>
                    <option value="599">Under ₹599</option>
                    <option value="799">Under ₹799</option>
                    <option value="1299">Under ₹1,299</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as 'latest' | 'price-asc' | 'price-desc'
                      )
                    }
                    aria-label="Sort products"
                    className="w-full h-10 px-2.5 text-xs font-semibold bg-white border border-zinc-300"
                  >
                    <option value="latest">Sort: Latest</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-600" />
                    <span className="font-medium text-zinc-700">Discount:</span>
                    <select
                      value={filterMinDiscount}
                      onChange={(e) =>
                        setFilterMinDiscount(Number(e.target.value))
                      }
                      className="h-8 px-2 bg-white border border-zinc-300 text-xs"
                    >
                      <option value={0}>Any</option>
                      <option value={15}>15%+ OFF</option>
                      <option value={25}>25%+ OFF</option>
                      <option value={30}>30%+ OFF</option>
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-1.5 font-medium text-zinc-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                    />
                    <span>In Stock Only</span>
                  </label>
                </div>

                {(searchQuery ||
                  filterSize ||
                  filterColor ||
                  filterMaxPrice !== '' ||
                  filterMinDiscount > 0 ||
                  inStockOnly) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold underline text-red-700 cursor-pointer"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            </div>

            {loadingStorefront ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="aspect-[3/4] bg-zinc-100 animate-pulse" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="p-14 border border-zinc-200 text-center space-y-3">
                <p className="text-base font-semibold text-zinc-950">
                  No products matched your current filter selection
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-5 py-2.5 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={setSelectedProduct}
                    onRequireAuthForWishlist={() => {}}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* HOMEPAGE VIEW (RED + WHITE + BLACK Brand Theme built around Official Logo) */
          <>
            {storefrontError && (
              <div className="max-w-7xl mx-auto px-4 pt-6">
                <div className="p-4 bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-900">
                  <span>{storefrontError}</span>
                  <button
                    type="button"
                    onClick={() => void refreshStorefront()}
                    className="underline font-bold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {/* 1. HERO BANNER */}
            <section className="bg-zinc-950 text-white border-b-4 border-red-700">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <div className="flex items-center gap-3">
                    <img
                      src={OFFICIAL_LOGO_URL}
                      alt="Affordable Wear Official Crest"
                      className="w-14 h-14 object-contain rounded-full border-2 border-red-700 bg-white shrink-0"
                    />
                    <span className="text-xs font-mono uppercase tracking-[0.2em] text-red-400 font-bold">
                      {heroBanner?.badgeText || 'Tenkasi Flagship · Men & Unisex'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold uppercase tracking-tight leading-[1.03]">
                      {heroBanner?.title || (
                        <>
                          Quality Fashion.
                          <br />
                          <span className="text-red-500">Affordable</span> Prices.
                        </>
                      )}
                    </h1>
                  </div>
                  <p className="text-sm sm:text-base text-zinc-300 max-w-xl leading-relaxed">
                    {heroBanner?.subtitle ||
                      'Architectural zip polos, moisture-wicking athletic tees, crisp casual shirts, track pants, and multi-pack combos — direct from Affordable Wear Tenkasi.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        navigate((heroBanner?.ctaRoute as AppRoute) || '/collections')
                      }
                      className="px-7 py-3.5 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-red-600 transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>{heroBanner?.ctaLabel || 'Shop Now'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/men')}
                      className="px-6 py-3.5 bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors cursor-pointer"
                    >
                      Shop Men
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/combos')}
                      className="px-6 py-3.5 border border-zinc-600 text-white text-xs font-bold uppercase tracking-wider hover:border-red-500 transition-colors cursor-pointer"
                    >
                      Combo Offers
                    </button>
                  </div>
                </div>

                {/* Dual Model Editorial Showcase */}
                <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => navigate('/men')}
                    className="group flex flex-col text-left overflow-hidden border border-zinc-800 hover:border-red-600 transition-colors bg-zinc-900 cursor-pointer"
                  >
                    <div className="w-full aspect-[4/5] overflow-hidden bg-zinc-900">
                      <img
                        src={mediaUrl(
                          heroBanner?.imageUrl ||
                            '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg'
                        )}
                        alt="Affordable Wear Men Zip Polo Model"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="w-full bg-zinc-950 border-t border-zinc-800 px-3.5 py-3">
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-red-400">
                        Men&apos;s Drop
                      </span>
                      <span className="font-display text-sm sm:text-base font-bold uppercase text-white">
                        Shop Men →
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/combos')}
                    className="group flex flex-col text-left overflow-hidden border border-zinc-800 hover:border-red-600 transition-colors bg-zinc-900 cursor-pointer"
                  >
                    <div className="w-full aspect-[4/5] overflow-hidden bg-zinc-900">
                      <img
                        src="/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg"
                        alt="Affordable Wear Men Combo Bundles"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="w-full bg-zinc-950 border-t border-zinc-800 px-3.5 py-3">
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-red-400">
                        Shirts ₹199 · T-Shirts ₹99
                      </span>
                      <span className="font-display text-sm sm:text-base font-bold uppercase text-white">
                        Combo Packs →
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            </section>

            {/* 1B. EVERYDAY VALUE STARTING PRICES */}
            <section className="bg-zinc-50 border-b border-zinc-200 py-8 sm:py-10">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-widest text-red-700 font-bold">
                      Factory-Direct Store Pricing · Tenkasi
                    </span>
                    <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-zinc-950">
                      Starting Prices — Everyday Drops
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/offers')}
                    className="text-xs font-bold uppercase underline underline-offset-4 text-red-700 cursor-pointer"
                  >
                    Shop Value Deals →
                  </button>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                  {(
                    [
                      {
                        label: 'Shirt',
                        startingPrice: 199,
                        categoryName: 'Shirts',
                        fallbackSlug: 'men-shirts',
                        fallbackImage:
                          '/src/assets/images/mens_casual_shirt_1795778834494.jpg',
                      },
                      {
                        label: 'T-Shirt',
                        startingPrice: 99,
                        categoryName: 'T-Shirts',
                        fallbackSlug: 'men-t-shirts',
                        fallbackImage:
                          '/assets/aistudio/IMG-20261127-WA0007_bac3e4c7.jpg',
                      },
                      {
                        label: 'Track',
                        startingPrice: 159,
                        categoryName: 'Track Pants',
                        fallbackSlug: 'men-track-pants',
                        fallbackImage:
                          '/src/assets/images/mens_track_pants_1795778834923.jpg',
                      },
                      {
                        label: 'Shorts',
                        startingPrice: 99,
                        categoryName: 'Shorts',
                        fallbackSlug: 'men-shorts',
                        fallbackImage:
                          '/src/assets/images/mens_cotton_shorts_1795778834839.jpg',
                      },
                    ] as const
                  ).map((spot) => {
                    const matchingCat = categories.find(
                      (c) =>
                        c.name.toLowerCase() === spot.categoryName.toLowerCase()
                    );
                    const matchingProducts = products
                      .filter(
                        (p) =>
                          p.category.toLowerCase() ===
                          spot.categoryName.toLowerCase()
                      )
                      .sort((a, b) => a.sellingPriceInr - b.sellingPriceInr);
                    const lowestProd = matchingProducts[0] || null;
                    const displayPrice = lowestProd
                      ? Math.min(lowestProd.sellingPriceInr, spot.startingPrice)
                      : spot.startingPrice;
                    const cardImg = lowestProd?.imageUrl || spot.fallbackImage;

                    return (
                      <button
                        key={spot.label}
                        type="button"
                        onClick={() => {
                          if (lowestProd) {
                            setSelectedProduct(lowestProd);
                          } else if (matchingCat) {
                            openCollection(matchingCat);
                          } else {
                            navigate(`/collection/${spot.fallbackSlug}`);
                          }
                        }}
                        className="group bg-white border border-zinc-200 hover:border-red-700 transition-colors text-left overflow-hidden flex flex-col cursor-pointer"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                          <img
                            src={mediaUrl(cardImg)}
                            alt={`${spot.label} starting at ₹${displayPrice}`}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute top-2.5 left-2.5 bg-red-700 text-white px-2.5 py-1 text-xs font-mono font-bold">
                            ₹{displayPrice}
                          </div>
                        </div>
                        <div className="p-3.5 sm:p-4 flex items-center justify-between gap-2">
                          <div>
                            <span className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                              Starting At
                            </span>
                            <span className="font-display text-base sm:text-lg font-bold uppercase text-zinc-950">
                              {spot.label} — ₹{displayPrice}
                            </span>
                          </div>
                          <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-red-700 shrink-0 transition-colors" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 2. MEN'S COLLECTIONS & CATEGORIES */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-4">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-red-700 font-bold">
                    Curated Store Collections
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-zinc-950">
                    Shop Men&apos;s Collections
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/men')}
                  className="text-xs font-bold uppercase underline underline-offset-4 text-red-700 cursor-pointer self-start sm:self-auto"
                >
                  View All Men →
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                {menCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => openCollection(cat)}
                    className="p-3 bg-zinc-50 border border-zinc-200 hover:border-red-700 hover:bg-red-700 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <span className="block text-[10px] font-mono uppercase opacity-70">
                      {cat.gender}
                    </span>
                    <span className="block text-xs font-bold mt-0.5 truncate">
                      {cat.name}
                    </span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 pt-2">
                {menProducts.slice(0, 4).map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={setSelectedProduct}
                    onRequireAuthForWishlist={() => {}}
                  />
                ))}
              </div>
            </section>

            {/* 2B. COMBO OFFERS SECTION */}
            {combos.length > 0 && (
              <section className="bg-zinc-950 text-white py-12 border-y border-zinc-800">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-400">
                        <Layers className="w-4 h-4" /> Bundle &amp; Save More
                      </span>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white mt-1">
                        Combo Offers
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/combos')}
                      className="text-xs font-bold uppercase underline underline-offset-4 text-red-400 hover:text-white cursor-pointer"
                    >
                      View All Combos →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-zinc-950">
                    {combos.slice(0, 3).map((combo) => (
                      <ComboOfferCard key={combo.id} combo={combo} />
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* PROMO BANNER STRIP (Admin-editable) */}
            {promoBanner && (
              <section className="bg-red-700 text-white py-6">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    {promoBanner.badgeText && (
                      <span className="text-[10px] font-mono uppercase tracking-widest bg-zinc-950 px-2 py-0.5">
                        {promoBanner.badgeText}
                      </span>
                    )}
                    <h2 className="font-display text-xl sm:text-2xl font-bold uppercase">
                      {promoBanner.title}
                    </h2>
                    {promoBanner.subtitle && (
                      <p className="text-xs text-red-100">{promoBanner.subtitle}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate((promoBanner.ctaRoute as AppRoute) || '/offers')
                    }
                    className="px-6 py-3 bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 hover:text-white transition-colors cursor-pointer"
                  >
                    {promoBanner.ctaLabel || 'Explore Now'}
                  </button>
                </div>
              </section>
            )}

            {/* 3. TODAY'S OFFERS & BEST DEALS */}
            {(todaysOfferProducts.length > 0 || bestDealProducts.length > 0) && (
              <section className="bg-zinc-50 border-b border-zinc-200 py-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-700">
                        <Flame className="w-4 h-4" /> Genuine Store Markdowns
                      </span>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-zinc-950 mt-1">
                        Today&apos;s Offers &amp; Best Deals
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/offers')}
                      className="text-xs font-bold uppercase underline underline-offset-4 text-red-700 cursor-pointer"
                    >
                      Explore All Offers →
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
                    {(todaysOfferProducts.length > 0
                      ? todaysOfferProducts
                      : bestDealProducts
                    )
                      .slice(0, 4)
                      .map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          onSelect={setSelectedProduct}
                          onRequireAuthForWishlist={() => {}}
                        />
                      ))}
                  </div>

                  {specialDiscountProducts.length > 0 && (
                    <div className="pt-6 border-t border-zinc-200 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-lg font-bold uppercase text-zinc-950">
                          Special Discounts
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setOfferFilterTab('special');
                            navigate('/offers');
                          }}
                          className="text-xs font-semibold underline text-red-700 cursor-pointer"
                        >
                          See All Special Discounts
                        </button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
                        {specialDiscountProducts.slice(0, 4).map((product) => (
                          <ProductCard
                            key={product.id}
                            product={product}
                            onSelect={setSelectedProduct}
                            onRequireAuthForWishlist={() => {}}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 4. NEW ARRIVALS, TRENDING & RECENTLY VIEWED */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
              {newArrivalProducts.length > 0 && (
                <div className="space-y-5">
                  <div className="flex items-end justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-700">
                        <Sparkles className="w-3.5 h-3.5" /> Fresh Stock
                      </span>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-zinc-950">
                        New Arrivals
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/new-arrivals')}
                      className="text-xs font-bold uppercase underline underline-offset-4 text-red-700 cursor-pointer"
                    >
                      View All New Arrivals →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
                    {newArrivalProducts.slice(0, 4).map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onSelect={setSelectedProduct}
                        onRequireAuthForWishlist={() => {}}
                      />
                    ))}
                  </div>
                </div>
              )}

              {trendingProducts.length > 0 && (
                <div className="space-y-5 pt-6 border-t border-zinc-200">
                  <div className="flex items-end justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-700">
                        <TrendingUp className="w-3.5 h-3.5" /> Most Requested
                      </span>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-zinc-950">
                        Trending Products
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/collections')}
                      className="text-xs font-bold uppercase underline underline-offset-4 text-red-700 cursor-pointer"
                    >
                      Shop Full Catalogue →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
                    {trendingProducts.slice(0, 4).map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onSelect={setSelectedProduct}
                        onRequireAuthForWishlist={() => {}}
                      />
                    ))}
                  </div>
                </div>
              )}

              {recentlyViewedProducts.length > 0 && (
                <div className="space-y-5 pt-6 border-t border-zinc-200">
                  <div className="flex items-end justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
                        <History className="w-3.5 h-3.5 text-red-700" /> Browsing
                        History
                      </span>
                      <h2 className="font-display text-2xl font-bold uppercase text-zinc-950">
                        Recently Viewed Products
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
                    {recentlyViewedProducts.slice(0, 4).map((product) => (
                      <ProductCard
                        key={`rv-${product.id}`}
                        product={product}
                        onSelect={setSelectedProduct}
                        onRequireAuthForWishlist={() => {}}
                      />
                    ))}
                  </div>
                </div>
              )}

              {unisexCategories.length > 0 && (
                <div className="pt-6 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-4">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                    Also Browse Unisex Drops:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {unisexCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => openCollection(cat)}
                        className="px-4 py-2 border border-zinc-300 text-xs font-bold uppercase hover:bg-red-700 hover:text-white hover:border-red-700 cursor-pointer"
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 5. PHYSICAL STORE — TENKASI FLAGSHIP & OFFLINE SHOPPING INFO */}
            <section className="bg-zinc-950 text-white py-12 border-t-4 border-red-700">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-red-400">
                    <Store className="w-4 h-4" />
                    <span>Online + Offline Store · Live Synced Inventory</span>
                  </div>
                  <h2 className="font-display text-3xl font-bold uppercase tracking-tight">
                    Visit Affordable Wear in Tenkasi
                  </h2>
                  <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
                    Try our fabrics in person, explore Men&apos;s &amp; Unisex
                    drops at factory-direct prices, or order online with ₹49 TN
                    flat delivery &amp; verified UPI checkout.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs text-zinc-200">
                    <div className="p-4 border border-zinc-800 bg-zinc-900/60 space-y-1.5">
                      <span className="flex items-center gap-1.5 font-bold uppercase text-white">
                        <MapPin className="w-4 h-4 text-red-500" /> Store Address
                      </span>
                      <p>{settings.storeAddress}</p>
                    </div>
                    <div className="p-4 border border-zinc-800 bg-zinc-900/60 space-y-1.5">
                      <span className="flex items-center gap-1.5 font-bold uppercase text-white">
                        <Clock className="w-4 h-4 text-red-500" /> Store Hours &amp;
                        Contact
                      </span>
                      <p>{settings.storeHours}</p>
                      <p className="font-mono text-white">
                        {settings.storePhone}
                      </p>
                      <p className="text-zinc-400">{settings.businessEmail}</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-3">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="h-12 px-6 bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:bg-zinc-200 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-red-700" /> Get Google
                      Maps Directions
                    </span>
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="h-12 px-6 bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:bg-emerald-500 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <MessageCircle className="w-4 h-4" /> WhatsApp Store Support
                    </span>
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <a
                    href={settings.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="h-12 px-6 bg-red-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:bg-red-600 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Instagram className="w-4 h-4" /> Follow @affordable_wear.s
                    </span>
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <a
                    href={`tel:${settings.storePhone.replace(/\s+/g, '')}`}
                    className="h-12 px-6 border border-zinc-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:border-red-600 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-red-500" /> Call Tenkasi
                      Flagship
                    </span>
                    <span className="font-mono">{settings.storePhone}</span>
                  </a>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Rich Footer with Official Logo & Policy/Info Routes */}
      <footer className="bg-zinc-950 text-zinc-400 border-t border-zinc-800 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="Affordable Wear Logo"
                  className="w-11 h-11 object-contain rounded-full border border-zinc-700 bg-white shrink-0"
                />
                <div>
                  <span className="font-display font-bold text-white uppercase tracking-wider block">
                    Affordable Wear
                  </span>
                  <span className="text-[10px] font-mono text-red-400 uppercase">
                    Quality Fashion. Affordable Prices.
                  </span>
                </div>
              </div>
              <p className="leading-relaxed text-zinc-400">
                {settings.storeAddress}
              </p>
              <div className="flex items-center gap-3 pt-1">
                <a
                  href={`mailto:${settings.businessEmail}`}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <Mail className="w-3.5 h-3.5 text-red-500" />
                  {settings.businessEmail}
                </a>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-white uppercase tracking-wider">
                Shop
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/men')}
                    className="hover:text-white cursor-pointer"
                  >
                    Men&apos;s Drops
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/combos')}
                    className="hover:text-white cursor-pointer"
                  >
                    Combo Offers
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/new-arrivals')}
                    className="hover:text-white cursor-pointer"
                  >
                    New Arrivals
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/offers')}
                    className="hover:text-white cursor-pointer"
                  >
                    Special Offers
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-white uppercase tracking-wider">
                Customer Info &amp; Policies
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/about')}
                    className="hover:text-white cursor-pointer"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/contact')}
                    className="hover:text-white cursor-pointer"
                  >
                    Contact &amp; Tenkasi Store
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/shipping-policy')}
                    className="hover:text-white cursor-pointer"
                  >
                    Shipping Policy (TN ₹49 / Other ₹80)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/track-order')}
                    className="hover:text-white cursor-pointer"
                  >
                    Track Your Order
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/return-policy')}
                    className="hover:text-white cursor-pointer"
                  >
                    Returns &amp; Size Exchange
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-white uppercase tracking-wider">
                Support &amp; Legal
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/faqs')}
                    className="hover:text-white cursor-pointer"
                  >
                    FAQs
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/privacy-policy')}
                    className="hover:text-white cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/terms')}
                    className="hover:text-white cursor-pointer"
                  >
                    Terms &amp; Conditions
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <span>
              © {new Date().getFullYear()} Affordable Wear · Kuthukalvalasai,
              Tenkasi · {settings.storePhone}
            </span>
            <span className="font-mono text-zinc-500">
              UPI Payments · Flat TN Delivery ₹49
            </span>
          </div>
        </div>
      </footer>

      {/* Global Overlays */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onRequireAuth={() => {}}
      />
      <BagDrawer
        navigate={navigate}
        onTrackOrder={(orderNumber) => navigate('/track-order', orderNumber)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <StorefrontApp />
      </StoreProvider>
    </AuthProvider>
  );
}
