import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { mediaUrl } from '../lib/api';
import {
  calculateStateDeliveryCharge,
  formatInr,
  INDIAN_STATES,
  validateUpiTransactionRef,
} from '../lib/commerce';
import type { AppRoute, OrderRecord } from '../types';

interface BagDrawerProps {
  navigate: (route: AppRoute) => void;
  onTrackOrder?: (orderNumber: string) => void;
}

interface UpiIntentPayload {
  totalInr: number;
  deliveryChargeInr: number;
  merchantUpiId: string;
  payeeName: string;
  upiUri: string;
  qrDataUrl: string;
  referenceId: string;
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

  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingDistrict, setShippingDistrict] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [phone, setPhone] = useState('');

  // UPI Payment Verification State
  const [upiIntent, setUpiIntent] = useState<UpiIntentPayload | null>(null);
  const [loadingUpi, setLoadingUpi] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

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

  // Reset UPI intent whenever cart or state changes so QR always reflects exact payable amount
  useEffect(() => {
    setUpiIntent(null);
  }, [shippingState, pricing.finalTotalInr]);

  if (!isBagOpen) return null;

  const tnRate = calculateStateDeliveryCharge('Tamil Nadu', deliveryRates);
  const otherStateRate = calculateStateDeliveryCharge('Karnataka', deliveryRates);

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

  const handleGenerateUpiQr = async () => {
    setCheckoutError(null);
    if (!customer) {
      setIsBagOpen(false);
      navigate('/login');
      return;
    }
    if (!customer.emailVerified) {
      setCheckoutError(
        'Verify your email address in My Account before making a UPI payment.'
      );
      return;
    }
    if (
      shippingAddress.trim().length < 5 ||
      shippingCity.trim().length < 2 ||
      shippingDistrict.trim().length < 2 ||
      shippingPostalCode.trim().length < 5 ||
      phone.trim().length < 10
    ) {
      setCheckoutError(
        'Enter your complete House Address, City, District, State, PIN Code, and 10-digit Mobile Number first.'
      );
      return;
    }

    setLoadingUpi(true);
    try {
      const res = await customerFetch('/api/customer/orders/upi-intent', {
        method: 'POST',
        body: JSON.stringify({
          shippingState,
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
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Unable to generate UPI QR.');
        return;
      }
      setUpiIntent(data);
    } catch {
      setCheckoutError('Network error generating UPI QR.');
    } finally {
      setLoadingUpi(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!upiIntent) return;
    try {
      await navigator.clipboard.writeText(upiIntent.merchantUpiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard rejection in restricted contexts
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!customer) {
      setIsBagOpen(false);
      navigate('/login');
      return;
    }
    if (!customer.emailVerified) {
      setCheckoutError(
        'Please verify your email address in My Account before placing an order.'
      );
      return;
    }

    const utrCheck = validateUpiTransactionRef(paymentRef);
    if (!utrCheck.valid) {
      setCheckoutError(utrCheck.error || 'Enter a valid UPI UTR reference.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerFetch('/api/customer/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: fullName.trim() || customer.fullName,
          shippingAddress,
          shippingCity,
          shippingDistrict,
          shippingState,
          shippingPostalCode,
          phone,
          paymentMethod: 'UPI',
          paymentRef: utrCheck.normalized,
          expectedTotalInr: upiIntent?.totalInr ?? pricing.finalTotalInr,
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
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not confirm order.');
        return;
      }
      setConfirmedOrder(data.order);
      clearCart();
      setPaymentRef('');
      setUpiIntent(null);
      setStep('confirmed');
      await refreshStorefront();
    } catch {
      setCheckoutError('Network error while confirming order.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setConfirmedOrder(null);
    setCheckoutError(null);
    setUpiIntent(null);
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
                : step === 'checkout'
                  ? 'UPI Checkout'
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

        {/* Transparent Flat State Delivery Banner */}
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
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="space-y-5 py-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Thank you for shopping at Affordable Wear</span>
                </div>
                <p className="text-xs text-emerald-900">
                  Order{' '}
                  <strong className="font-mono">
                    {confirmedOrder.orderNumber}
                  </strong>{' '}
                  status: <strong>{confirmedOrder.status}</strong>. UPI Ref:{' '}
                  <span className="font-mono">{confirmedOrder.paymentRef}</span>
                </p>
              </div>

              <div className="border border-zinc-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Deliver to</span>
                  <span className="font-medium text-zinc-950 text-right">
                    {confirmedOrder.shippingAddress}, {confirmedOrder.shippingCity},{' '}
                    {confirmedOrder.shippingDistrict},{' '}
                    {confirmedOrder.shippingState} -{' '}
                    {confirmedOrder.shippingPostalCode}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-2 border-t border-zinc-100 tabular-nums">
                  <span>Order Total (incl. Delivery)</span>
                  <span>{formatInr(confirmedOrder.totalCents)}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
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
                  Track Your Order
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full h-11 border border-zinc-300 text-zinc-900 text-xs font-bold uppercase tracking-wider hover:border-zinc-950 cursor-pointer"
                >
                  Continue Shopping
                </button>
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
          ) : (
            /* Checkout Form (Full Details + Dynamic State + UPI-Only QR & UTR) */
            <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4">
              {!customer && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <p className="font-semibold">
                    Sign in required to place your order
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsBagOpen(false);
                      navigate('/login');
                    }}
                    className="px-3 py-1.5 bg-red-700 text-white text-xs font-semibold uppercase cursor-pointer"
                  >
                    Customer Sign In / Register
                  </button>
                </div>
              )}

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 text-xs text-red-900 bg-red-50 border border-red-200"
                >
                  {checkoutError}
                </div>
              )}

              {/* Saved Addresses Quick-Select */}
              {customer && customer.savedAddresses.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                    Saved Addresses
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    {customer.savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setFullName(addr.recipientName || customer.fullName);
                          setShippingAddress(addr.addressLine);
                          setShippingCity(addr.city);
                          if (addr.district) setShippingDistrict(addr.district);
                          if (addr.state) setShippingState(addr.state);
                          setShippingPostalCode(addr.postalCode);
                          if (addr.phone) setPhone(addr.phone);
                        }}
                        className="text-left p-2.5 border border-zinc-300 hover:border-red-700 text-xs cursor-pointer"
                      >
                        <strong className="uppercase">{addr.label}</strong> —{' '}
                        {addr.addressLine}, {addr.city}
                        {addr.state ? `, ${addr.state}` : ''} ({addr.postalCode})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Recipient name"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                </div>

                {customer && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Order Email
                    </label>
                    <input
                      type="email"
                      readOnly
                      value={customer.email}
                      className="w-full h-9 px-3 text-xs bg-zinc-50 text-zinc-600 border border-zinc-200"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    House No, Street &amp; Landmark
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Door No, Street, Landmark"
                    className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      City / Town
                    </label>
                    <input
                      type="text"
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      placeholder="Tenkasi"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      District
                    </label>
                    <input
                      type="text"
                      required
                      value={shippingDistrict}
                      onChange={(e) => setShippingDistrict(e.target.value)}
                      placeholder="Tenkasi"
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
                      required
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
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      PIN Code
                    </label>
                    <input
                      type="text"
                      required
                      value={shippingPostalCode}
                      onChange={(e) => setShippingPostalCode(e.target.value)}
                      placeholder="627803"
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-red-700"
                    />
                  </div>
                </div>
              </div>

              {/* UPI-ONLY Payment Step */}
              <div className="p-4 bg-zinc-50 border border-zinc-300 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-950">
                    <QrCode className="w-4 h-4 text-red-700" /> UPI Instant Payment
                  </span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-red-700 text-white">
                    UPI Only · Secure
                  </span>
                </div>

                <p className="text-[11px] text-zinc-600 leading-relaxed">
                  Pay securely via GPay, PhonePe, Paytm, or BHIM UPI. Cash on
                  Delivery is disabled. Exact payable amount:{' '}
                  <strong className="text-zinc-950">
                    {formatInr(pricing.finalTotalInr)}
                  </strong>
                  .
                </p>

                {!upiIntent ? (
                  <button
                    type="button"
                    disabled={loadingUpi}
                    onClick={handleGenerateUpiQr}
                    className="w-full h-10 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-red-700 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>
                      {loadingUpi
                        ? 'Generating Live QR...'
                        : `Generate UPI QR Code (${formatInr(pricing.finalTotalInr)})`}
                    </span>
                  </button>
                ) : (
                  <div className="bg-white border border-zinc-200 p-3 space-y-3 text-center">
                    <img
                      src={upiIntent.qrDataUrl}
                      alt="Affordable Wear UPI Payment QR"
                      className="w-44 h-44 mx-auto border border-zinc-200"
                    />
                    <div className="text-xs space-y-1">
                      <p className="font-bold text-zinc-950">
                        Scan &amp; Pay {formatInr(upiIntent.totalInr)}
                      </p>
                      <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-zinc-700">
                        <span>{upiIntent.merchantUpiId}</span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-zinc-300 text-[10px] hover:border-red-700 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedUpi ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <a
                        href={upiIntent.upiUri}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 underline mt-1"
                      >
                        Open UPI App Directly <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                <div className="space-y-1 text-left">
                  <label
                    htmlFor="upi-utr-input"
                    className="block text-[11px] font-bold uppercase text-zinc-800"
                  >
                    Enter 12-Digit UPI UTR / Transaction Reference ID *
                  </label>
                  <input
                    id="upi-utr-input"
                    type="text"
                    required
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. 432918273645"
                    className="w-full h-10 px-3 text-xs font-mono uppercase bg-white border border-zinc-300 focus:outline-none focus:border-red-700"
                  />
                  <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                    <ShieldCheck className="w-3 h-3 text-emerald-700" /> Verified
                    against server amount &amp; UTR format before confirming order.
                  </span>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer Totals & Action */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-3">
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
                onClick={() => setStep('checkout')}
                className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
              >
                Proceed to UPI Checkout
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 h-11 border border-zinc-300 text-xs font-semibold uppercase cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 disabled:bg-zinc-400 cursor-pointer"
                >
                  {submitting
                    ? 'Verifying & Placing...'
                    : `Confirm UPI Order · ${formatInr(pricing.finalTotalInr)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
