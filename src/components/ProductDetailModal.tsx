import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Maximize2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatInr } from '../lib/commerce';
import type { ProductImageItem, ProductRecord, ProductReview } from '../types';

interface ProductDetailModalProps {
  product: ProductRecord | null;
  onClose: () => void;
  onRequireAuth: () => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onRequireAuth,
}: ProductDetailModalProps) {
  const { customer, customerFetch } = useAuth();
  const { addToCart, wishlistIds, toggleWishlist, coupons } = useStore();

  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const touchStartX = useRef<number | null>(null);

  const galleryImages = useMemo<ProductImageItem[]>(() => {
    if (!product) return [];
    const items: ProductImageItem[] = [...(product.images || [])];
    if (product.imageUrl && !items.some((i) => i.url === product.imageUrl)) {
      items.unshift({ url: product.imageUrl, label: 'Full Front Model View' });
    }
    for (const c of product.colorOptions || []) {
      if (c.imageUrl && !items.some((i) => i.url === c.imageUrl)) {
        items.push({ url: c.imageUrl, label: `${c.name} Edition` });
      }
    }
    return items.length > 0
      ? items
      : [{ url: product.imageUrl, label: 'Product View' }];
  }, [product]);

  useEffect(() => {
    if (!product) return;
    setSelectedSize(product.sizes[0] || '');
    setSelectedColor(product.colors[0] || '');
    setActiveImageIndex(0);
    setIsZoomed(false);
    setLightboxOpen(false);
    setAddedFeedback(false);
    setReviewError(null);

    let cancelled = false;
    setLoadingReviews(true);
    fetch(`/api/products/${product.id}/reviews`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setReviews(d.reviews || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product]);

  const offerCountdown = useMemo(() => {
    if (!product?.offerExpiresAt) return null;
    const ms = new Date(product.offerExpiresAt).getTime() - Date.now();
    if (ms <= 0) return null;
    const hrs = Math.floor(ms / (1000 * 60 * 60));
    const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    return `${hrs}h ${mins}m left on offer`;
  }, [product?.offerExpiresAt]);

  if (!product) return null;

  const isWishlisted = wishlistIds.includes(product.id);
  const outOfStock = product.stockCount <= 0;
  const activeImage = galleryImages[activeImageIndex] || galleryImages[0];

  const handleSelectColor = (colorName: string) => {
    setSelectedColor(colorName);
    const match = product.colorOptions?.find((c) => c.name === colorName);
    if (match?.imageUrl) {
      const idx = galleryImages.findIndex((img) => img.url === match.imageUrl);
      if (idx >= 0) setActiveImageIndex(idx);
    }
  };

  const handlePrevImage = () => {
    setActiveImageIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length);
  };

  const handleNextImage = () => {
    setActiveImageIndex((i) => (i + 1) % galleryImages.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = endX - touchStartX.current;
    if (Math.abs(diff) > 40) {
      if (diff > 0) handlePrevImage();
      else handleNextImage();
    }
    touchStartX.current = null;
  };

  const handleMouseMoveZoom = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleAddToCart = () => {
    if (outOfStock || !selectedSize || !selectedColor) return;
    addToCart(product, selectedSize, selectedColor, 1);
    setAddedFeedback(true);
    onClose();
  };

  const handleWishlist = async () => {
    const res = await toggleWishlist(product.id);
    if (res.requiresAuth) {
      onClose();
      onRequireAuth();
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) {
      onClose();
      onRequireAuth();
      return;
    }
    setReviewError(null);
    setSubmittingReview(true);
    try {
      const res = await customerFetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Could not submit review.');
      } else {
        setReviews((prev) => [data.review, ...prev]);
        setReviewComment('');
      }
    } catch {
      setReviewError('Network error submitting review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-[2px] flex items-center justify-center p-0 sm:p-4 overflow-y-auto"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={product.name}
          className="bg-white w-full max-w-6xl max-h-screen sm:max-h-[92vh] overflow-y-auto border border-zinc-200 shadow-2xl grid grid-cols-1 lg:grid-cols-12"
        >
          {/* Left: Multi-Image Gallery with Swipe, Zoom & Lightbox */}
          <div className="lg:col-span-7 bg-zinc-50 border-b lg:border-b-0 lg:border-r border-zinc-200 p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-600">
                {activeImage?.label || 'Product View'} ({activeImageIndex + 1}/
                {galleryImages.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsZoomed((z) => !z)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isZoomed ? (
                    <>
                      <ZoomOut className="w-3.5 h-3.5" /> Reset
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5" /> Zoom
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Open full-screen gallery"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="lg:hidden p-1.5 bg-white border border-zinc-200 text-zinc-900 cursor-pointer"
                  aria-label="Close product view"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Primary Viewport with Mobile Touch Swipe + Hover/Click Zoom */}
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onMouseMove={handleMouseMoveZoom}
              onClick={() => setIsZoomed((z) => !z)}
              className="relative aspect-[3/4] max-h-[62vh] mx-auto w-full bg-white border border-zinc-200 overflow-hidden cursor-zoom-in select-none"
            >
              <img
                src={activeImage?.url}
                alt={`${product.name} — ${activeImage?.label}`}
                style={
                  isZoomed
                    ? {
                        transform: 'scale(2)',
                        transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                      }
                    : undefined
                }
                className="w-full h-full object-contain transition-transform duration-150"
              />

              {galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePrevImage();
                    }}
                    aria-label="Previous product image"
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 bg-white/95 border border-zinc-300 flex items-center justify-center text-zinc-900 hover:bg-zinc-950 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNextImage();
                    }}
                    aria-label="Next product image"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 bg-white/95 border border-zinc-300 flex items-center justify-center text-zinc-900 hover:bg-zinc-950 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {galleryImages.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveImageIndex(idx);
                    setIsZoomed(false);
                  }}
                  className={`shrink-0 w-16 h-20 border-2 overflow-hidden bg-white cursor-pointer ${
                    idx === activeImageIndex
                      ? 'border-zinc-950'
                      : 'border-zinc-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.label}
                    className="w-full h-full object-cover object-top"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Right: Complete Specifications, Pricing, Variant Pickers, Reviews */}
          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                  <span>{product.gender}</span>
                  <span>·</span>
                  <span>{product.category}</span>
                  <span>·</span>
                  <span className="font-mono text-zinc-700">ID: {product.sku}</span>
                </div>
                <h2 className="font-display text-2xl font-bold text-zinc-950 leading-tight">
                  {product.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="hidden lg:flex p-2 border border-zinc-200 text-zinc-700 hover:bg-zinc-950 hover:text-white cursor-pointer"
                aria-label="Close product dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Pricing & Limited-Time Offer Block */}
            <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-2">
              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-bold text-zinc-950">
                  {formatInr(product.sellingPriceInr)}
                </span>
                {product.originalPriceInr > product.sellingPriceInr && (
                  <span className="text-sm text-zinc-400 line-through">
                    MRP {formatInr(product.originalPriceInr)}
                  </span>
                )}
                {product.discountPercent > 0 && (
                  <span className="text-xs font-bold uppercase text-red-600">
                    {product.discountPercent}% OFF
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span
                  className={`font-semibold ${
                    outOfStock
                      ? 'text-red-600'
                      : product.stockCount <= 5
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {outOfStock
                    ? 'Out of Stock'
                    : product.stockCount <= 5
                      ? `Only ${product.stockCount} left in stock`
                      : `In Stock (${product.stockCount} units available)`}
                </span>

                {offerCountdown && (
                  <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                    <Clock className="w-3.5 h-3.5" /> {offerCountdown}
                  </span>
                )}
              </div>

              {coupons.length > 0 && (
                <div className="pt-2 border-t border-zinc-200 flex items-center gap-2 text-xs text-zinc-700">
                  <Tag className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
                  <span>
                    Extra savings: Use code{' '}
                    <strong className="font-mono">{coupons[0].code}</strong> for{' '}
                    {coupons[0].discountPercent}% off above{' '}
                    {formatInr(coupons[0].minOrderInr)}
                  </span>
                </div>
              )}
            </div>

            {/* Colour Selector (Switches Gallery View) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-zinc-700">
                  Colour: <strong className="text-zinc-950">{selectedColor}</strong>
                </span>
                <span className="text-zinc-500">
                  {product.colors.length} option{product.colors.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(product.colorOptions && product.colorOptions.length > 0
                  ? product.colorOptions
                  : product.colors.map((c) => ({ name: c, hex: '#18181B' }))
                ).map((c) => {
                  const active = selectedColor === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => handleSelectColor(c.name)}
                      className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border cursor-pointer ${
                        active
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-950'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: c.hex }}
                        className="w-3.5 h-3.5 border border-white/40 shrink-0"
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-700">
                Select Size
              </span>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[48px] h-10 px-3 text-xs font-bold border cursor-pointer ${
                        active
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-300 bg-white text-zinc-900 hover:border-zinc-950'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary CTA Cluster */}
            <div className="flex items-stretch gap-3">
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddToCart}
                className="flex-1 h-12 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-500 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {outOfStock
                    ? 'Out of Stock'
                    : addedFeedback
                      ? 'Added to Cart'
                      : 'Add to Cart'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleWishlist}
                className="w-12 h-12 border border-zinc-300 flex items-center justify-center text-zinc-900 hover:border-zinc-950 cursor-pointer"
                aria-label="Toggle wishlist"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isWishlisted ? 'fill-red-600 text-red-600' : ''
                  }`}
                />
              </button>
            </div>

            {/* Fabric, Stitching & Product Description */}
            <div className="space-y-3 pt-4 border-t border-zinc-200 text-xs text-zinc-700 leading-relaxed">
              <p>{product.description}</p>
              {product.fabricInfo && (
                <div>
                  <span className="font-bold text-zinc-950 uppercase tracking-wider">
                    Fabric Specification:{' '}
                  </span>
                  <span>{product.fabricInfo}</span>
                </div>
              )}
              {product.stitchingDetails && (
                <div>
                  <span className="font-bold text-zinc-950 uppercase tracking-wider">
                    Collar, Sleeve & Stitching Details:{' '}
                  </span>
                  <span>{product.stitchingDetails}</span>
                </div>
              )}
              <div className="flex items-center gap-2 text-zinc-600 pt-1">
                <ShieldCheck className="w-4 h-4 text-zinc-950 shrink-0" />
                <span>
                  Available online &amp; at Affordable Wears, 4/36, South St, Kuthukalvalasai, Tenkasi 627803
                </span>
              </div>
            </div>

            {/* Customer Reviews */}
            <div className="pt-4 border-t border-zinc-200 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                  Customer Reviews ({reviews.length})
                </h3>
              </div>

              {loadingReviews ? (
                <p className="text-xs text-zinc-500">Loading reviews...</p>
              ) : reviews.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No reviews yet. Be the first to review this piece.
                </p>
              ) : (
                <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3 bg-zinc-50 border border-zinc-200 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-950">
                          {rev.authorName}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                          <Star className="w-3 h-3 fill-amber-500" />
                          {rev.rating}/5
                        </span>
                      </div>
                      <p className="text-xs text-zinc-700">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleReviewSubmit} className="space-y-2 pt-2">
                {reviewError && (
                  <p className="text-xs text-red-600">{reviewError}</p>
                )}
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-zinc-700">
                    Your Rating:
                  </label>
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="h-8 px-2 text-xs border border-zinc-300 bg-white"
                  >
                    <option value={5}>5 Stars</option>
                    <option value={4}>4 Stars</option>
                    <option value={3}>3 Stars</option>
                    <option value={2}>2 Stars</option>
                    <option value={1}>1 Star</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={
                      customer
                        ? 'Write your fabric & fit review...'
                        : 'Sign in to write a review'
                    }
                    className="flex-1 h-9 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-zinc-950"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-3 h-9 bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                  >
                    {customer ? 'Post' : 'Sign In'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox Gallery */}
      {lightboxOpen && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[60] bg-zinc-950/95 flex flex-col items-center justify-between p-4 sm:p-8"
        >
          <div className="w-full max-w-5xl flex items-center justify-between text-white">
            <span className="text-xs font-mono uppercase">
              {product.name} — {activeImage?.label}
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="p-2 border border-zinc-700 hover:bg-zinc-800 cursor-pointer"
              aria-label="Close fullscreen gallery"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative flex-1 w-full max-w-4xl flex items-center justify-center my-4 overflow-hidden"
          >
            <img
              src={activeImage?.url}
              alt={activeImage?.label}
              className="max-h-[78vh] w-auto object-contain"
            />
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrevImage}
                  aria-label="Previous image"
                  className="absolute left-2 w-10 h-10 bg-zinc-900/90 text-white border border-zinc-700 flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextImage}
                  aria-label="Next image"
                  className="absolute right-2 w-10 h-10 bg-zinc-900/90 text-white border border-zinc-700 flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-2 overflow-x-auto max-w-full"
          >
            {galleryImages.map((img, idx) => (
              <button
                key={`lb-${idx}`}
                type="button"
                onClick={() => setActiveImageIndex(idx)}
                className={`w-14 h-16 border-2 overflow-hidden cursor-pointer ${
                  idx === activeImageIndex
                    ? 'border-white'
                    : 'border-zinc-700 opacity-60 hover:opacity-100'
                }`}
              >
                <img
                  src={img.url}
                  alt={img.label}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
