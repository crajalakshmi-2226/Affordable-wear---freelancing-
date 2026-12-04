import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Maximize2,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { describeBackendUnreachable, mediaUrl } from '../lib/api';
import {
  calculateStateDeliveryCharge,
  formatInr,
  INDIAN_STATES,
  OFFICIAL_LOGO_URL,
  OFFICIAL_UPI_PAYEE_NAME,
  OFFICIAL_UPI_SCANNER_URL,
  validateUpiTransactionRef,
} from '../lib/commerce';
import type { AppRoute, OrderRecord } from '../types';

export const RECENT_ORDERS_STORAGE_KEY = 'aw_recent_orders_v1';

export interface StoredRecentOrderSummary {
  orderNumber: string;
  customerName: string;
  status: string;
  totalCents: number;
  createdAt: string;
}

function saveRecentOrderToStorage(order: OrderRecord) {
  try {
    const raw = localStorage.getItem(RECENT_ORDERS_STORAGE_KEY);
    const parsed: StoredRecentOrderSummary[] = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const next: StoredRecentOrderSummary[] = [
      {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        status: order.status,
        totalCents: order.totalCents,
        createdAt: order.createdAt || new Date().toISOString(),
      },
      ...list.filter((item) => item?.orderNumber !== order.orderNumber),
    ].slice(0, 8);
    localStorage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write failure
  }
}

async function readAndCompressPaymentScreenshot(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('Please upload a PNG, JPG, or WebP payment screenshot.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Screenshot is too large (max 10 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read image file.'));
    };
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  // Resize large phone screenshots cleanly while preserving crisp UPI details
  return await new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxDim = 1080;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || 600) * scale));
      const targetH = Math.max(1, Math.round((img.height || 600) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      try {
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

interface BagDrawerProps {
  navigate: (route: AppRoute) => void;
  onTrackOrder?: (orderNumber: string) => void;
}

export function BagDrawer({ navigate, onTrackOrder }: BagDrawerProps) {
  const { customer, customerFetch } = useAuth();
  const {
    cart,
    isBagOpen,
    setIsBagOpen,
    shippingState,
    setShippingState,
    deliveryRates,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    pricing,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    refreshStorefront,
  } = useStore();

  const [step, setStep] = useState<'cart' | 'details' | 'payment' | 'confirmed'>(
    'cart'
  );
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingDistrict, setShippingDistrict] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');

  // UPI Payment Verification State
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('');
  const [paymentScreenshotName, setPaymentScreenshotName] = useState('');
  const [processingScreenshot, setProcessingScreenshot] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [screenshotZoomOpen, setScreenshotZoomOpen] = useState(false);

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const drawerBodyRef = useRef<HTMLDivElement | null>(null);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (customer?.fullName && !fullName) {
      setFullName(customer.fullName);
    }
    if (customer?.phone && !phone) {
      setPhone(customer.phone);
    }
    if (
      customer?.savedAddresses &&
      customer.savedAddresses.length > 0 &&
      !shippingAddress
    ) {
      const first = customer.savedAddresses[0];
      setShippingAddress(first.addressLine);
      setShippingCity(first.city);
      if (first.district) setShippingDistrict(first.district);
      if (first.state) setShippingState(first.state);
      setShippingPostalCode(first.postalCode);
      if (first.phone) setPhone(first.phone);
    }
  }, [customer, fullName, phone, shippingAddress, setShippingState]);

  // If new items are added after an order confirmation, start cleanly on cart step
  useEffect(() => {
    if (cart.length > 0 && step === 'confirmed') {
      setStep('cart');
      setConfirmedOrder(null);
      setCheckoutError(null);
    }
  }, [cart.length, step]);

  // Scroll drawer to top cleanly on step transitions or error notifications
  useEffect(() => {
    if (drawerBodyRef.current) {
      drawerBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [step]);

  if (!isBagOpen) return null;

  const tnRate = calculateStateDeliveryCharge('Tamil Nadu', deliveryRates);
  const otherStateRate = calculateStateDeliveryCharge('Karnataka', deliveryRates);
  const utrLiveStatus = paymentRef.trim()
    ? validateUpiTransactionRef(paymentRef)
    : null;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    if (!couponInput.trim()) return;
    const res = await applyCouponCode(couponInput.trim());
    if (res.error) {
      setCouponError(res.error);
    } else {
      setCouponInput('');
    }
  };

  const validateDeliveryDetails = (): boolean => {
    setCheckoutError(null);
    const trimmedName = (fullName || customer?.fullName || '').trim();
    const phoneDigits = phone.replace(/\D/g, '');
    const trimmedAddress = shippingAddress.trim();
    const trimmedCity = shippingCity.trim();
    const trimmedPostal = shippingPostalCode.trim();

    if (trimmedName.length < 2) {
      setCheckoutError('Please enter your Full Name (minimum 2 characters).');
      drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    if (phoneDigits.length < 10) {
      setCheckoutError('Please enter a valid 10-digit Mobile Number.');
      drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    if (trimmedAddress.length < 5) {
      setCheckoutError(
        'Please enter your Complete Delivery Address (Door No, Street & Landmark).'
      );
      drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    if (trimmedCity.length < 2) {
      setCheckoutError('Please enter your City / Town.');
      drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    if (!shippingState) {
      setCheckoutError('Please select your Delivery State.');
      drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    if (trimmedPostal.length < 5) {
      setCheckoutError('Please enter your 6-digit PIN Code.');
      drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    return true;
  };

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateDeliveryDetails()) return;
    setCheckoutError(null);
    setStep('payment');
  };

  const handleScreenshotSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCheckoutError(null);
    setProcessingScreenshot(true);
    try {
      const compressed = await readAndCompressPaymentScreenshot(file);
      setPaymentScreenshotUrl(compressed);
      setPaymentScreenshotName(file.name);
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Could not read payment screenshot. Upload PNG, JPG, or WebP.'
      );
      setPaymentScreenshotUrl('');
      setPaymentScreenshotName('');
    } finally {
      setProcessingScreenshot(false);
      e.target.value = '';
    }
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateDeliveryDetails()) {
      setStep('details');
      return;
    }

    if (!paymentScreenshotUrl) {
      setCheckoutError(
        'Please attach your UPI payment screenshot before confirming your order.'
      );
      const proofBox = document.getElementById('upi-screenshot-box');
      proofBox?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const trimmedRef = paymentRef.trim();
    let normalizedUtr = '';
    if (trimmedRef) {
      const utrCheck = validateUpiTransactionRef(trimmedRef);
      if (!utrCheck.valid) {
        setCheckoutError(
          utrCheck.error ||
            'UPI UTR must be 10 to 35 alphanumeric characters, or leave blank if visible in your screenshot.'
        );
        const utrEl = document.getElementById('upi-utr-input');
        utrEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        utrEl?.focus();
        return;
      }
      normalizedUtr = utrCheck.normalized;
    }

    const trimmedName = (fullName || customer?.fullName || '').trim();
    const trimmedAddress = shippingAddress.trim();
    const trimmedCity = shippingCity.trim();
    const resolvedDistrict = shippingDistrict.trim() || trimmedCity;
    const trimmedPostal = shippingPostalCode.trim();

    setSubmitting(true);
    setCheckoutError(null);
    try {
      const res = await customerFetch('/api/customer/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: trimmedName,
          shippingAddress: trimmedAddress,
          shippingCity: trimmedCity,
          shippingDistrict: resolvedDistrict,
          shippingState,
          shippingPostalCode: trimmedPostal,
          phone: phone.trim(),
          paymentMethod: 'UPI',
          paymentRef: normalizedUtr,
          paymentScreenshotUrl,
          expectedTotalInr: pricing.finalTotalInr,
          couponCode: appliedCoupon?.code || '',
          items: cart.map((item) => ({
            itemType: item.itemType,
            productId: item.productId,
            comboId: item.comboId,
            selectedSize: item.selectedSize,
            selectedColor: item.selectedColor,
            quantity: item.quantity,
          })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setCheckoutError(describeBackendUnreachable('Order placement'));
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not confirm order.');
        if (
          typeof data.error === 'string' &&
          data.error.toLowerCase().includes('amount mismatch')
        ) {
          void refreshStorefront();
        }
        return;
      }

      const createdOrder: OrderRecord = data.order;
      saveRecentOrderToStorage(createdOrder);
      setConfirmedOrder(createdOrder);
      clearCart();
      setPaymentRef('');
      setPaymentScreenshotUrl('');
      setPaymentScreenshotName('');
      setQrZoomOpen(false);
      setScreenshotZoomOpen(false);
      setStep('confirmed');
      void refreshStorefront();
    } catch {
      setCheckoutError(
        'Network error while placing order. Check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setConfirmedOrder(null);
    setCheckoutError(null);
    setQrZoomOpen(false);
    setScreenshotZoomOpen(false);
    setIsBagOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[1px] flex justify-end"
      onClick={resetAndClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Cart"
        className="w-full max-w-md bg-white h-full flex flex-col border-l-2 border-zinc-950 shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-red-700" />
            <h2 className="font-display text-base font-bold uppercase tracking-wider text-zinc-950">
              {step === 'confirmed'
                ? 'Order Confirmed'
                : step === 'payment'
                  ? 'Step 2 · UPI Payment'
                  : step === 'details'
                    ? 'Step 1 · Delivery Details'
                    : `Your Cart (${pricing.totalUnits})`}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 text-zinc-600 hover:text-red-700 cursor-pointer"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper / Delivery Bar */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="px-6 py-2.5 bg-zinc-950 text-white border-b border-zinc-800 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <Truck className="w-4 h-4 text-red-500 shrink-0" />
              <span className="truncate">
                Tamil Nadu: <strong>{formatInr(tnRate)}</strong> · Other States:{' '}
                <strong>{formatInr(otherStateRate)}</strong>
              </span>
            </div>
            <span className="font-mono font-bold text-red-400 shrink-0">
              UPI ONLY
            </span>
          </div>
        )}

        {/* Drawer Body */}
        <div ref={drawerBodyRef} className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="space-y-4 py-2">
              <div className="p-4 bg-emerald-50 border-2 border-emerald-600 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>Order Confirmed!</span>
                </div>
                <p className="text-xs text-emerald-950 leading-relaxed">
                  Thank you for shopping at Affordable Wear. Your order has been
                  placed and your UPI payment reference is recorded.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 bg-white border border-emerald-300 font-mono font-bold text-zinc-950">
                    Order ID: {confirmedOrder.orderNumber}
                  </span>
                  <span className="px-2 py-1 bg-emerald-700 text-white font-bold uppercase text-[10px] tracking-wider">
                    {confirmedOrder.status}
                  </span>
                </div>
              </div>

              {/* Payment & Customer Summary */}
              <div className="border border-zinc-200 bg-white p-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Customer</span>
                  <span className="font-semibold text-zinc-950 text-right">
                    {confirmedOrder.customerName} · {confirmedOrder.phone}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500 shrink-0">Deliver to</span>
                  <span className="font-medium text-zinc-950 text-right">
                    {confirmedOrder.shippingAddress}, {confirmedOrder.shippingCity}
                    {confirmedOrder.shippingDistrict &&
                    confirmedOrder.shippingDistrict.trim().toLowerCase() !==
                      confirmedOrder.shippingCity.trim().toLowerCase()
                      ? `, ${confirmedOrder.shippingDistrict}`
                      : ''}
                    , {confirmedOrder.shippingState} -{' '}
                    {confirmedOrder.shippingPostalCode}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Payment Reference</span>
                  <span className="font-mono font-bold text-zinc-950">
                    {confirmedOrder.paymentRef || 'SCREENSHOT-ATTACHED'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Payment Status</span>
                  <span className="font-semibold text-emerald-700">
                    {confirmedOrder.paymentMethod} · {confirmedOrder.paymentStatus}
                  </span>
                </div>
                {confirmedOrder.paymentScreenshotUrl && (
                  <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-3">
                    <span className="text-zinc-500">Attached Proof</span>
                    <div className="flex items-center gap-2">
                      <img
                        src={mediaUrl(confirmedOrder.paymentScreenshotUrl)}
                        alt="Attached UPI payment proof"
                        className="w-10 h-10 object-cover border border-emerald-400"
                      />
                      <span className="text-[11px] font-bold text-emerald-700">
                        Screenshot Verified ✓
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirmed Order Items */}
              {confirmedOrder.items && confirmedOrder.items.length > 0 && (
                <div className="border border-zinc-200 bg-zinc-50 p-4 space-y-2.5 text-xs">
                  <p className="font-bold uppercase tracking-wider text-zinc-950 text-[11px]">
                    Items Ordered ({confirmedOrder.items.length})
                  </p>
                  <div className="divide-y divide-zinc-200">
                    {confirmedOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={mediaUrl(item.productImageUrl)}
                            alt={item.productName}
                            className="w-10 h-12 object-cover border border-zinc-200 shrink-0 bg-white"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-zinc-950 truncate">
                              {item.productName}
                            </p>
                            <p className="text-[11px] text-zinc-600">
                              Size {item.selectedSize} · {item.selectedColor} ×{' '}
                              {item.quantity}
                            </p>
                          </div>
                        </div>
                        <span className="font-bold text-zinc-950 tabular-nums shrink-0">
                          {formatInr(item.lineTotalCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between font-bold text-sm pt-2 border-t border-zinc-200 tabular-nums text-zinc-950">
                    <span>Total Paid (incl. Delivery)</span>
                    <span className="text-red-700">
                      {formatInr(confirmedOrder.totalCents)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const ordNum = confirmedOrder.orderNumber;
                    resetAndClose();
                    if (onTrackOrder) {
                      onTrackOrder(ordNum);
                    } else {
                      navigate('/track-order');
                    }
                  }}
                  className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
                >
                  Track Your Order ({confirmedOrder.orderNumber})
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full h-11 border border-zinc-300 text-zinc-900 text-xs font-bold uppercase tracking-wider hover:border-zinc-950 cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>

              {/* Subtle Bottom Animated Celebration Card */}
              <div
                data-testid="aw-thank-you-animation"
                className="aw-thankyou-card relative overflow-hidden bg-zinc-950 text-white border-2 border-red-700 p-4 mt-2 flex items-center gap-3.5"
              >
                <div
                  aria-hidden="true"
                  className="aw-thankyou-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                />
                <div className="aw-thankyou-badge relative shrink-0 w-11 h-11 rounded-full bg-white border-2 border-red-600 p-1 flex items-center justify-center">
                  <img
                    src={OFFICIAL_LOGO_URL}
                    alt="Affordable Wears"
                    className="w-full h-full object-contain rounded-full"
                  />
                </div>
                <div className="relative min-w-0 flex-1">
                  <p className="font-display text-sm font-bold uppercase tracking-wider flex items-center gap-1.5 text-white">
                    <Sparkles className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span>Affordable Wears — Thank You!</span>
                  </p>
                  <p className="text-[11px] text-zinc-300 leading-snug mt-0.5">
                    Your order &amp; payment screenshot have been sent straight to our Tenkasi store team.
                  </p>
                </div>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-4">
              <ShoppingBag className="w-10 h-10 text-zinc-300" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-zinc-950">
                  Your cart is empty
                </p>
                <p className="text-xs text-zinc-500">
                  Explore Men&apos;s Drops, Combo Offers, and Everyday Value.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetAndClose();
                  navigate('/collections');
                }}
                className="px-6 py-3 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
              >
                Browse Collections
              </button>
            </div>
          ) : step === 'cart' ? (
            <>
              <div className="space-y-4">
                {cart.map((item) => (
                  <div
                    key={`${item.itemType}-${item.productId ?? 'c'}-${item.comboId ?? 'p'}-${item.selectedSize}-${item.selectedColor}`}
                    className="flex gap-3.5 pb-4 border-b border-zinc-100"
                  >
                    <img
                      src={mediaUrl(item.imageUrl)}
                      alt={item.name}
                      className="w-20 h-24 object-cover object-top border border-zinc-200 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xs font-semibold text-zinc-950 leading-snug line-clamp-2">
                          {item.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            removeFromCart(
                              item.itemType,
                              item.productId,
                              item.comboId,
                              item.selectedSize,
                              item.selectedColor
                            )
                          }
                          aria-label={`Remove ${item.name}`}
                          className="text-zinc-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[11px] text-zinc-500">
                        Size: <strong>{item.selectedSize}</strong> · Colour:{' '}
                        <strong>{item.selectedColor}</strong>
                      </p>

                      <div className="flex items-center justify-between pt-1">
                        <div className="inline-flex items-center border border-zinc-300">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(
                                item.itemType,
                                item.productId,
                                item.comboId,
                                item.selectedSize,
                                item.selectedColor,
                                -1
                              )
                            }
                            aria-label="Decrease quantity"
                            className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(
                                item.itemType,
                                item.productId,
                                item.comboId,
                                item.selectedSize,
                                item.selectedColor,
                                1
                              )
                            }
                            aria-label="Increase quantity"
                            className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="text-right tabular-nums">
                          <span className="text-sm font-bold text-zinc-950">
                            {formatInr(item.sellingPriceInr * item.quantity)}
                          </span>
                          {item.originalPriceInr > item.sellingPriceInr && (
                            <span className="block text-[10px] text-zinc-400 line-through">
                              {formatInr(item.originalPriceInr * item.quantity)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Delivery State Estimator inside Cart */}
              <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-1.5 text-xs">
                <label
                  htmlFor="cart-state-select"
                  className="block font-semibold text-zinc-800"
                >
                  Delivery State (Flat Delivery Charge)
                </label>
                <select
                  id="cart-state-select"
                  value={shippingState}
                  onChange={(e) => setShippingState(e.target.value)}
                  className="w-full h-9 px-2.5 border border-zinc-300 bg-white text-xs font-medium"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-zinc-600">
                  Shipping to <strong>{shippingState}</strong>:{' '}
                  <strong className="text-zinc-950">
                    {formatInr(pricing.deliveryChargeInr)} flat
                  </strong>
                </p>
              </div>

              {/* Coupon Input */}
              <div className="p-3.5 bg-zinc-50 border border-zinc-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-zinc-800">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-red-700" /> Have a Promo
                    Code?
                  </span>
                </div>

                {appliedCoupon ? (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                    <span className="text-emerald-800 font-semibold">
                      {appliedCoupon.code} ({appliedCoupon.discountPercent}% OFF)
                      applied
                    </span>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="text-emerald-900 underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Enter coupon code"
                      className="flex-1 h-9 px-3 text-xs uppercase border border-zinc-300 bg-white focus:outline-none focus:border-red-700"
                    />
                    <button
                      type="submit"
                      className="px-4 h-9 bg-zinc-950 text-white text-xs font-semibold uppercase hover:bg-red-700 cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                )}
                {couponError && (
                  <p className="text-[11px] text-red-700">{couponError}</p>
                )}
              </div>
            </>
          ) : step === 'details' ? (
            /* STEP 1: GUEST DELIVERY DETAILS FORM */
            <form
              id="checkout-details-form"
              noValidate
              onSubmit={handleProceedToPayment}
              className="space-y-4"
            >
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-600">
                <span className="px-2 py-0.5 bg-red-700 text-white font-bold">
                  1. Delivery Details
                </span>
                <span>→</span>
                <span className="px-2 py-0.5 bg-zinc-100 text-zinc-600">
                  2. Scan &amp; Pay UPI
                </span>
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 text-xs text-red-900 bg-red-50 border border-red-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="checkout-full-name"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="checkout-full-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (checkoutError) setCheckoutError(null);
                      }}
                      placeholder="Your full name"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      Mobile Number *
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (checkoutError) setCheckoutError(null);
                      }}
                      placeholder="10-digit mobile number"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-address"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    House No, Street &amp; Landmark *
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => {
                      setShippingAddress(e.target.value);
                      if (checkoutError) setCheckoutError(null);
                    }}
                    placeholder="Door No, Street Name, Near Landmark"
                    className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="checkout-city"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      City / Town *
                    </label>
                    <input
                      id="checkout-city"
                      type="text"
                      value={shippingCity}
                      onChange={(e) => {
                        setShippingCity(e.target.value);
                        if (checkoutError) setCheckoutError(null);
                      }}
                      placeholder="Tenkasi"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-district"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      District (Optional)
                    </label>
                    <input
                      id="checkout-district"
                      type="text"
                      value={shippingDistrict}
                      onChange={(e) => setShippingDistrict(e.target.value)}
                      placeholder="Same as city if blank"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="checkout-state-select"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      State ({formatInr(pricing.deliveryChargeInr)} Delivery)
                    </label>
                    <select
                      id="checkout-state-select"
                      value={shippingState}
                      onChange={(e) => setShippingState(e.target.value)}
                      className="w-full h-10 px-2 text-xs border border-zinc-300 bg-white focus:outline-none focus:border-red-700"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-pin"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      PIN Code *
                    </label>
                    <input
                      id="checkout-pin"
                      type="text"
                      inputMode="numeric"
                      value={shippingPostalCode}
                      onChange={(e) => {
                        setShippingPostalCode(e.target.value);
                        if (checkoutError) setCheckoutError(null);
                      }}
                      placeholder="627803"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                </div>
              </div>
            </form>
          ) : (
            /* STEP 2: OFFICIAL PHONEPE UPI SCANNER + UTR SUBMISSION */
            <form
              id="checkout-payment-form"
              noValidate
              onSubmit={handleConfirmOrder}
              className="space-y-4"
            >
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-600">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutError(null);
                    setStep('details');
                  }}
                  className="px-2 py-0.5 bg-zinc-200 text-zinc-900 font-bold hover:bg-zinc-300 cursor-pointer"
                >
                  ✓ 1. Delivery Details
                </button>
                <span>→</span>
                <span className="px-2 py-0.5 bg-red-700 text-white font-bold">
                  2. Scan &amp; Pay UPI
                </span>
              </div>

              {/* Delivery Recipient Preview */}
              <div className="p-3 bg-zinc-50 border border-zinc-200 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold text-zinc-950 truncate">
                    {fullName.trim()} · {phone.trim()}
                  </p>
                  <p className="text-[11px] text-zinc-600 leading-snug">
                    {shippingAddress.trim()}, {shippingCity.trim()}
                    {shippingDistrict.trim() &&
                    shippingDistrict.trim().toLowerCase() !==
                      shippingCity.trim().toLowerCase()
                      ? `, ${shippingDistrict.trim()}`
                      : ''}
                    , {shippingState} - {shippingPostalCode.trim()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutError(null);
                    setStep('details');
                  }}
                  className="text-[11px] font-bold uppercase text-red-700 underline shrink-0 cursor-pointer"
                >
                  Edit
                </button>
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 text-xs text-red-900 bg-red-50 border border-red-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* Official PhonePe UPI Scanner */}
              <div className="p-3.5 bg-zinc-50 border-2 border-zinc-950 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-950">
                    <QrCode className="w-4 h-4 text-red-700" /> Scan &amp; Pay via
                    PhonePe / UPI
                  </span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-red-700 text-white shrink-0">
                    Pay Exact {formatInr(pricing.finalTotalInr)}
                  </span>
                </div>

                <div className="bg-white border border-zinc-200 p-3 flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => setQrZoomOpen(true)}
                    className="group relative shrink-0 cursor-zoom-in text-center"
                    aria-label="Enlarge PhonePe UPI QR Scanner"
                  >
                    <img
                      src={OFFICIAL_UPI_SCANNER_URL}
                      alt={`Official PhonePe UPI Payment Scanner — ${OFFICIAL_UPI_PAYEE_NAME}`}
                      className="w-32 sm:w-36 border border-zinc-200 object-contain"
                    />
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-500 group-hover:text-red-700">
                      <Maximize2 className="w-3 h-3" /> Tap to Enlarge
                    </span>
                  </button>

                  <div className="flex-1 min-w-0 space-y-2 text-xs">
                    <div>
                      <p className="font-bold text-zinc-950 text-sm">
                        Amount: {formatInr(pricing.finalTotalInr)}
                      </p>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-700">
                        Payee: {OFFICIAL_UPI_PAYEE_NAME}
                      </p>
                    </div>
                    <ol className="text-[11px] text-zinc-700 space-y-0.5 list-decimal list-inside">
                      <li>Scan with PhonePe / GPay / Paytm.</li>
                      <li>
                        Pay exact <strong>{formatInr(pricing.finalTotalInr)}</strong>.
                      </li>
                      <li>Attach payment screenshot below.</li>
                    </ol>
                    <a
                      href={OFFICIAL_UPI_SCANNER_URL}
                      download="affordable-wear-phonepe-upi-qr.jpg"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-zinc-300 bg-zinc-50 text-[11px] font-semibold text-zinc-900 hover:border-red-700 hover:text-red-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save QR</span>
                    </a>
                  </div>
                </div>

                {/* Mandatory Payment Screenshot Upload */}
                <div
                  id="upi-screenshot-box"
                  className={`p-3 border-2 space-y-2.5 bg-white ${
                    paymentScreenshotUrl
                      ? 'border-emerald-600'
                      : 'border-dashed border-red-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="upi-screenshot-input"
                      className="text-[11px] font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5 text-red-700" />
                      Attach Payment Screenshot *
                    </label>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 ${
                        paymentScreenshotUrl
                          ? 'bg-emerald-700 text-white'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {paymentScreenshotUrl ? 'Attached ✓' : 'Required'}
                    </span>
                  </div>

                  <input
                    ref={screenshotInputRef}
                    id="upi-screenshot-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleScreenshotSelected(e)}
                    className="sr-only"
                  />

                  {!paymentScreenshotUrl ? (
                    <button
                      type="button"
                      disabled={processingScreenshot}
                      onClick={() => screenshotInputRef.current?.click()}
                      className="w-full py-4 px-3 border border-zinc-300 bg-zinc-50 hover:border-red-700 hover:bg-red-50/40 transition-colors flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
                    >
                      <Upload className="w-5 h-5 text-red-700" />
                      <span className="text-xs font-bold text-zinc-950">
                        {processingScreenshot
                          ? 'Processing Screenshot...'
                          : 'Upload UPI Payment Screenshot'}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        PNG, JPG, or WebP from PhonePe / GPay / Paytm. Order confirms only after attaching proof.
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 p-2 bg-emerald-50/70 border border-emerald-200">
                      <button
                        type="button"
                        onClick={() => setScreenshotZoomOpen(true)}
                        className="shrink-0 cursor-zoom-in border border-emerald-400 bg-white"
                        aria-label="Preview uploaded payment screenshot"
                      >
                        <img
                          src={paymentScreenshotUrl}
                          alt="Uploaded UPI Payment Screenshot"
                          className="w-16 h-16 object-cover"
                        />
                      </button>
                      <div className="flex-1 min-w-0 space-y-1 text-xs">
                        <p className="font-bold text-emerald-900 flex items-center gap-1">
                          <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {paymentScreenshotName || 'Payment Screenshot'}
                          </span>
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          Ready to attach with your order for owner verification.
                        </p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => screenshotInputRef.current?.click()}
                            className="text-[11px] font-bold uppercase text-zinc-800 underline cursor-pointer"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentScreenshotUrl('');
                              setPaymentScreenshotName('');
                            }}
                            className="text-[11px] font-bold uppercase text-red-700 underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 text-left">
                  <label
                    htmlFor="upi-utr-input"
                    className="block text-[11px] font-bold uppercase text-zinc-800"
                  >
                    UPI UTR / Transaction ID (Optional if shown in screenshot)
                  </label>
                  <input
                    id="upi-utr-input"
                    type="text"
                    value={paymentRef}
                    onChange={(e) => {
                      setPaymentRef(e.target.value);
                      if (checkoutError) setCheckoutError(null);
                    }}
                    placeholder="e.g. 432918273645 (optional)"
                    className="w-full h-10 px-3 text-xs font-mono uppercase bg-white border border-zinc-300 focus:outline-none focus:border-red-700"
                  />
                  {utrLiveStatus ? (
                    utrLiveStatus.valid ? (
                      <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> UTR recorded:{' '}
                        {utrLiveStatus.normalized}
                      </p>
                    ) : (
                      <p className="text-[11px] text-amber-700">
                        {utrLiveStatus.error}
                      </p>
                    )
                  ) : (
                    <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                      <ShieldCheck className="w-3 h-3 text-emerald-700" />{' '}
                      Your screenshot &amp; order details go directly to the store owner.
                    </span>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Sticky Footer Totals & Primary CTA */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-3">
            {checkoutError && (step === 'details' || step === 'payment') && (
              <div
                role="status"
                className="p-2.5 text-[11px] font-semibold text-red-900 bg-red-50 border border-red-300"
              >
                {checkoutError}
              </div>
            )}

            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-zinc-600">
                <span>Total MRP</span>
                <span>{formatInr(pricing.mrpTotalInr)}</span>
              </div>
              {pricing.productSavingsInr > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Product &amp; Combo Savings</span>
                  <span>-{formatInr(pricing.productSavingsInr)}</span>
                </div>
              )}
              {pricing.couponDiscountInr > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>-{formatInr(pricing.couponDiscountInr)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-700">
                <span>Delivery ({shippingState})</span>
                <span className="font-semibold">
                  {formatInr(pricing.deliveryChargeInr)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-zinc-950 pt-2 border-t border-zinc-200">
                <span>Payable Total</span>
                <span className="text-red-700">
                  {formatInr(pricing.finalTotalInr)}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => {
                  setCheckoutError(null);
                  setStep('details');
                }}
                className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
              >
                Proceed to Checkout
              </button>
            ) : step === 'details' ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutError(null);
                    setStep('cart');
                  }}
                  className="px-4 h-11 border border-zinc-300 text-xs font-semibold uppercase cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-details-form"
                  className="flex-1 h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
                >
                  Continue to UPI Payment →
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutError(null);
                    setStep('details');
                  }}
                  className="px-4 h-11 border border-zinc-300 text-xs font-semibold uppercase cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-payment-form"
                  disabled={submitting}
                  className="flex-1 h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 disabled:bg-zinc-400 cursor-pointer"
                >
                  {submitting
                    ? 'Placing Order...'
                    : `Confirm UPI Order · ${formatInr(pricing.finalTotalInr)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Enlarged QR Modal */}
      {qrZoomOpen && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setQrZoomOpen(false);
          }}
          className="fixed inset-0 z-[60] bg-zinc-950/90 flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white p-6 max-w-sm w-full border-2 border-red-700 text-center space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                Pay {formatInr(pricing.finalTotalInr)} · {OFFICIAL_UPI_PAYEE_NAME}
              </span>
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                className="p-1 text-zinc-600 hover:text-red-700 cursor-pointer"
                aria-label="Close enlarged QR"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={OFFICIAL_UPI_SCANNER_URL}
              alt={`Official PhonePe UPI Payment Scanner — ${OFFICIAL_UPI_PAYEE_NAME}`}
              className="w-full max-w-[280px] mx-auto border border-zinc-200 object-contain"
            />
            <p className="text-xs text-zinc-600">
              Scan with PhonePe, GPay, Paytm, or BHIM and attach your payment
              screenshot in checkout.
            </p>
          </div>
        </div>
      )}

      {/* Enlarged Uploaded Payment Screenshot Modal */}
      {screenshotZoomOpen && paymentScreenshotUrl && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setScreenshotZoomOpen(false);
          }}
          className="fixed inset-0 z-[60] bg-zinc-950/90 flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white p-5 max-w-sm w-full border-2 border-emerald-600 text-center space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                Attached UPI Screenshot
              </span>
              <button
                type="button"
                onClick={() => setScreenshotZoomOpen(false)}
                className="p-1 text-zinc-600 hover:text-red-700 cursor-pointer"
                aria-label="Close payment screenshot preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={paymentScreenshotUrl}
              alt="Enlarged UPI Payment Screenshot"
              className="w-full max-h-[70vh] mx-auto border border-zinc-200 object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
