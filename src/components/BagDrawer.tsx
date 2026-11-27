import {
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatInr } from '../lib/commerce';
import type { AppRoute, OrderRecord, PaymentMethod } from '../types';

interface BagDrawerProps {
  navigate: (route: AppRoute) => void;
}

export function BagDrawer({ navigate }: BagDrawerProps) {
  const { customer, customerFetch } = useAuth();
  const {
    cart,
    isBagOpen,
    setIsBagOpen,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    pricing,
    settings,
    coupons,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    refreshStorefront,
  } = useStore();

  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [paymentRef, setPaymentRef] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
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
      setShippingPostalCode(first.postalCode);
      if (first.phone) setPhone(first.phone);
    }
  }, [customer, phone, shippingAddress]);

  if (!isBagOpen) return null;

  const freeShippingRemaining = Math.max(
    0,
    settings.freeShippingThresholdInr -
      (pricing.sellingSubtotalInr - pricing.couponDiscountInr)
  );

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
    if (paymentMethod === 'COD' && !settings.codEnabled) {
      setCheckoutError('Cash on Delivery is currently unavailable.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerFetch('/api/customer/orders', {
        method: 'POST',
        body: JSON.stringify({
          shippingAddress,
          shippingCity,
          shippingPostalCode,
          phone,
          paymentMethod,
          paymentRef:
            paymentMethod === 'COD'
              ? 'Cash on Delivery'
              : paymentRef || `${paymentMethod}-${Date.now().toString(36).toUpperCase()}`,
          couponCode: appliedCoupon?.code || '',
          items: cart.map((item) => ({
            productId: item.productId,
            selectedSize: item.selectedSize,
            selectedColor: item.selectedColor,
            quantity: item.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not place order.');
        return;
      }
      setConfirmedOrder(data.order);
      clearCart();
      setStep('confirmed');
      await refreshStorefront();
    } catch {
      setCheckoutError('Network error while placing order.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setConfirmedOrder(null);
    setCheckoutError(null);
    setIsBagOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[1px] flex justify-end"
      onClick={resetAndClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Cart"
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-zinc-950" />
            <h2 className="font-display text-base font-bold uppercase tracking-wider text-zinc-950">
              {step === 'confirmed'
                ? 'Order Confirmed'
                : step === 'checkout'
                  ? 'Secure Checkout'
                  : `Your Cart (${pricing.totalUnits})`}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 text-zinc-600 hover:text-zinc-950 cursor-pointer"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Delivery Progress Bar */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="px-6 py-2.5 bg-zinc-50 border-b border-zinc-200 flex items-center gap-2 text-xs text-zinc-700">
            <Truck className="w-4 h-4 text-zinc-950 shrink-0" />
            {freeShippingRemaining === 0 ? (
              <span className="font-semibold text-emerald-700">
                Free Express Delivery unlocked on your order.
              </span>
            ) : (
              <span>
                Add{' '}
                <strong className="tabular-nums">
                  {formatInr(freeShippingRemaining)}
                </strong>{' '}
                more for Free Delivery
              </span>
            )}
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
                  is placed ({confirmedOrder.status}). Payment:{' '}
                  {confirmedOrder.paymentMethod} ({confirmedOrder.paymentStatus}).
                </p>
              </div>

              <div className="border border-zinc-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Deliver to</span>
                  <span className="font-medium text-zinc-950 text-right">
                    {confirmedOrder.shippingAddress}, {confirmedOrder.shippingCity}{' '}
                    - {confirmedOrder.shippingPostalCode}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-2 border-t border-zinc-100 tabular-nums">
                  <span>Order Total</span>
                  <span>{formatInr(confirmedOrder.totalCents)}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    navigate('/orders');
                  }}
                  className="w-full h-11 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 cursor-pointer"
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
                  Explore our Men&apos;s Drops, Everyday Value, and New Arrivals.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetAndClose();
                  navigate('/collections');
                }}
                className="px-6 py-3 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 cursor-pointer"
              >
                Browse Collections
              </button>
            </div>
          ) : step === 'cart' ? (
            <>
              <div className="space-y-4">
                {cart.map((item) => (
                  <div
                    key={`${item.productId}-${item.selectedSize}-${item.selectedColor}`}
                    className="flex gap-3.5 pb-4 border-b border-zinc-100"
                  >
                    <img
                      src={item.imageUrl}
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
                              item.productId,
                              item.selectedSize,
                              item.selectedColor
                            )
                          }
                          aria-label={`Remove ${item.name}`}
                          className="text-zinc-400 hover:text-red-600 cursor-pointer"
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
                                item.productId,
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
                                item.productId,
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

              {/* Coupon Input */}
              <div className="p-3.5 bg-zinc-50 border border-zinc-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-zinc-800">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" /> Apply Coupon
                  </span>
                  {coupons.length > 0 && !appliedCoupon && (
                    <span className="text-[11px] font-mono text-zinc-500">
                      Try: {coupons.map((c) => c.code).join(', ')}
                    </span>
                  )}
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
                      className="flex-1 h-9 px-3 text-xs uppercase border border-zinc-300 bg-white focus:outline-none focus:border-zinc-950"
                    />
                    <button
                      type="submit"
                      className="px-4 h-9 bg-zinc-950 text-white text-xs font-semibold uppercase hover:bg-zinc-800 cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                )}
                {couponError && (
                  <p className="text-[11px] text-red-600">{couponError}</p>
                )}
              </div>
            </>
          ) : (
            /* Checkout Form */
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
                    className="px-3 py-1.5 bg-zinc-950 text-white text-xs font-semibold uppercase cursor-pointer"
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
                          setShippingAddress(addr.addressLine);
                          setShippingCity(addr.city);
                          setShippingPostalCode(addr.postalCode);
                          if (addr.phone) setPhone(addr.phone);
                        }}
                        className="text-left p-2.5 border border-zinc-300 hover:border-zinc-950 text-xs cursor-pointer"
                      >
                        <strong className="uppercase">{addr.label}</strong> —{' '}
                        {addr.addressLine}, {addr.city} ({addr.postalCode})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Delivery Address
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="House No, Street, Landmark"
                    className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-zinc-950"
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
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-zinc-950"
                    />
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
                      className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-zinc-950"
                    />
                  </div>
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
                    placeholder="Enter 10-digit mobile number"
                    className="w-full h-10 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2 pt-2 border-t border-zinc-200">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-800">
                  <CreditCard className="w-3.5 h-3.5" /> Payment Method
                </span>

                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 p-2.5 border border-zinc-300 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'UPI'}
                      onChange={() => setPaymentMethod('UPI')}
                    />
                    <span className="font-semibold">
                      UPI (GPay / PhonePe / Paytm)
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 border border-zinc-300 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'RAZORPAY'}
                      onChange={() => setPaymentMethod('RAZORPAY')}
                    />
                    <span className="font-semibold">
                      Cards / NetBanking (Razorpay Gateway)
                    </span>
                  </label>

                  {settings.codEnabled && (
                    <label className="flex items-center gap-2.5 p-2.5 border border-zinc-300 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'COD'}
                        onChange={() => setPaymentMethod('COD')}
                      />
                      <span className="font-semibold">Cash on Delivery (COD)</span>
                    </label>
                  )}
                </div>

                {paymentMethod !== 'COD' && (
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Optional UPI / Transaction Reference ID"
                    className="w-full h-9 px-3 text-xs border border-zinc-300 focus:outline-none focus:border-zinc-950"
                  />
                )}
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
                  <span>Offer Discount</span>
                  <span>-{formatInr(pricing.productSavingsInr)}</span>
                </div>
              )}
              {pricing.couponDiscountInr > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>-{formatInr(pricing.couponDiscountInr)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Delivery</span>
                <span>
                  {pricing.deliveryChargeInr === 0
                    ? 'FREE'
                    : formatInr(pricing.deliveryChargeInr)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-zinc-950 pt-2 border-t border-zinc-200">
                <span>Payable Total</span>
                <span>{formatInr(pricing.finalTotalInr)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full h-11 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 cursor-pointer"
              >
                Proceed to Checkout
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
                  className="flex-1 h-11 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 disabled:bg-zinc-400 cursor-pointer"
                >
                  {submitting
                    ? 'Confirming Order...'
                    : `Place Order · ${formatInr(pricing.finalTotalInr)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
