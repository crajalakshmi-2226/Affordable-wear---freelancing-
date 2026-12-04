import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  Phone,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { describeBackendUnreachable, apiUrl, mediaUrl } from '../lib/api';
import {
  formatInr,
  getOrderTrackingSummary,
  normalizeOrderTrackingCode,
  OFFICIAL_LOGO_URL,
  ORDER_TRACK_STAGES,
} from '../lib/commerce';
import type { AppRoute, OrderRecord, TrackedOrderInfo } from '../types';
import {
  RECENT_ORDERS_STORAGE_KEY,
  type StoredRecentOrderSummary,
} from './BagDrawer';

interface OrderTrackingViewProps {
  navigate: (route: AppRoute) => void;
  initialOrderId?: string;
}

function readStoredRecentOrders(): StoredRecentOrderSummary[] {
  try {
    const raw = localStorage.getItem(RECENT_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredRecentOrderSummary =>
        Boolean(item) && typeof item.orderNumber === 'string'
    );
  } catch {
    return [];
  }
}

export function OrderTrackingView({
  navigate,
  initialOrderId = '',
}: OrderTrackingViewProps) {
  const { customer, customerFetch } = useAuth();
  const { settings } = useStore();

  const [orderIdInput, setOrderIdInput] = useState(initialOrderId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrderInfo | null>(null);
  const [recentOrders, setRecentOrders] = useState<StoredRecentOrderSummary[]>(
    () => readStoredRecentOrders()
  );

  const lookupOrder = useCallback(
    async (rawCode: string) => {
      const check = normalizeOrderTrackingCode(rawCode);
      if (!check.valid) {
        setError(check.error || 'Enter a valid Order ID.');
        setTrackedOrder(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const url = `/api/orders/track?orderId=${encodeURIComponent(check.normalized)}`;
        const res = customer ? await customerFetch(url) : await fetch(apiUrl(url));
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          setError(describeBackendUnreachable('Order tracking'));
          setTrackedOrder(null);
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Order not found.');
          setTrackedOrder(null);
          return;
        }
        const fetched: TrackedOrderInfo = data.order;
        setTrackedOrder(fetched);
        setOrderIdInput(fetched.orderNumber);

        // Keep browser recent orders status & list synced
        setRecentOrders((prev) => {
          const updated: StoredRecentOrderSummary[] = [
            {
              orderNumber: fetched.orderNumber,
              customerName: fetched.recipientName,
              status: fetched.status,
              totalCents: fetched.totalCents,
              createdAt: fetched.createdAt,
            },
            ...prev.filter((o) => o.orderNumber !== fetched.orderNumber),
          ].slice(0, 8);
          try {
            localStorage.setItem(
              RECENT_ORDERS_STORAGE_KEY,
              JSON.stringify(updated)
            );
          } catch {
            // Ignore storage write error
          }
          return updated;
        });
      } catch {
        setError('Unable to reach order tracking server. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [customer, customerFetch]
  );

  // Sync URL query param (?orderId=...) or initialOrderId prop, or auto-load latest stored order
  useEffect(() => {
    const queryId =
      initialOrderId ||
      new URLSearchParams(window.location.search).get('orderId') ||
      '';
    if (queryId.trim()) {
      setOrderIdInput(queryId.trim().toUpperCase());
      void lookupOrder(queryId.trim());
    } else {
      const stored = readStoredRecentOrders();
      setRecentOrders(stored);
      if (stored[0]?.orderNumber) {
        setOrderIdInput(stored[0].orderNumber);
        void lookupOrder(stored[0].orderNumber);
      }
    }
  }, [initialOrderId, lookupOrder]);

  // Merge signed-in orders if customer session exists
  useEffect(() => {
    if (!customer) return;
    let active = true;
    customerFetch('/api/customer/orders')
      .then((res) => (res.ok ? res.json() : { orders: [] }))
      .then((data) => {
        if (!active) return;
        const apiOrders: OrderRecord[] = data.orders || [];
        if (apiOrders.length === 0) return;
        setRecentOrders((prev) => {
          const merged = [...prev];
          for (const ord of apiOrders) {
            if (!merged.some((m) => m.orderNumber === ord.orderNumber)) {
              merged.push({
                orderNumber: ord.orderNumber,
                customerName: ord.customerName,
                status: ord.status,
                totalCents: ord.totalCents,
                createdAt: ord.createdAt,
              });
            }
          }
          return merged.slice(0, 8);
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [customer, customerFetch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orderIdInput.trim().toUpperCase();
    if (trimmed) {
      const nextUrl = `/track-order?orderId=${encodeURIComponent(trimmed)}`;
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.replaceState({}, '', nextUrl);
      }
    }
    void lookupOrder(orderIdInput);
  };

  const summary = trackedOrder
    ? getOrderTrackingSummary(trackedOrder.status, trackedOrder.shippingState)
    : null;

  const whatsappHelpUrl = trackedOrder
    ? `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
        `Hello Affordable Wear Tenkasi! I need a delivery update for Order ID ${trackedOrder.orderNumber}.`
      )}`
    : `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
        'Hello Affordable Wear Tenkasi! I would like to track my order.'
      )}`;

  const hasPricingBreakdown =
    trackedOrder &&
    typeof trackedOrder.subtotalCents === 'number' &&
    trackedOrder.subtotalCents > 0;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header Banner */}
      <div className="bg-zinc-950 text-white border-b-4 border-red-700 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="Affordable Wear Official Logo"
            className="w-14 h-14 object-contain rounded-full border-2 border-red-700 bg-white shrink-0"
          />
          <div className="space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-red-400 font-bold">
              Live Dispatch &amp; Delivery Status
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight">
              Track Your Order
            </h1>
            <p className="text-xs text-zinc-300">
              Enter your Affordable Wear Order ID (e.g.{' '}
              <span className="font-mono text-white">AW-2026-123456</span>) to view
              complete order details, live progress, and delivery status.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/collections')}
          className="px-4 py-2.5 border border-zinc-700 text-xs font-bold uppercase tracking-wider text-white hover:border-red-600 cursor-pointer shrink-0 self-start sm:self-center"
        >
          Browse Storefront
        </button>
      </div>

      {/* Order ID Search Box */}
      <div className="bg-white border-2 border-zinc-950 p-5 sm:p-6 space-y-4">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="track-order-id-input"
              className="block text-[11px] font-bold uppercase tracking-wider text-zinc-700"
            >
              Order ID
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="track-order-id-input"
                type="text"
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value)}
                placeholder="Enter Order ID e.g. AW-2026-123456"
                className="w-full h-11 pl-10 pr-4 text-sm font-mono uppercase border border-zinc-300 bg-white focus:outline-none focus:border-red-700"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="h-11 px-7 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 disabled:bg-zinc-400 transition-colors cursor-pointer shrink-0"
          >
            {loading ? 'Checking Status...' : 'Track Package'}
          </button>
        </form>

        {/* Browser Remembered Recent Orders for Quick 1-Click Tracking */}
        {recentOrders.length > 0 && (
          <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500 font-semibold">
              Your Recent Orders:
            </span>
            {recentOrders.slice(0, 6).map((o) => (
              <button
                key={o.orderNumber}
                type="button"
                onClick={() => {
                  setOrderIdInput(o.orderNumber);
                  window.history.replaceState(
                    {},
                    '',
                    `/track-order?orderId=${encodeURIComponent(o.orderNumber)}`
                  );
                  void lookupOrder(o.orderNumber);
                }}
                className={`px-2.5 py-1 border font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                  trackedOrder?.orderNumber === o.orderNumber
                    ? 'bg-red-700 text-white border-red-700'
                    : 'bg-zinc-50 text-zinc-900 border-zinc-300 hover:border-red-700'
                }`}
              >
                {o.orderNumber} · {o.status}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Empty Initial State */}
      {!trackedOrder && !error && !loading && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="border border-zinc-200 bg-zinc-50 p-5 space-y-2">
            <Package className="w-5 h-5 text-red-700" />
            <h2 className="font-bold uppercase tracking-wider text-zinc-950">
              1. Find Your Order ID
            </h2>
            <p className="text-zinc-600 leading-relaxed">
              Your Order ID starts with <span className="font-mono font-semibold">AW-</span>{' '}
              and is shown right on your UPI Order Confirmation screen.
            </p>
          </div>
          <div className="border border-zinc-200 bg-zinc-50 p-5 space-y-2">
            <Truck className="w-5 h-5 text-red-700" />
            <h2 className="font-bold uppercase tracking-wider text-zinc-950">
              2. Live Stage Progress
            </h2>
            <p className="text-zinc-600 leading-relaxed">
              See every dispatch milestone from Order Placed and Payment Confirmed
              through Shipped, Out for Delivery, and Delivered.
            </p>
          </div>
          <div className="border border-zinc-200 bg-zinc-50 p-5 space-y-2">
            <ShieldCheck className="w-5 h-5 text-red-700" />
            <h2 className="font-bold uppercase tracking-wider text-zinc-950">
              3. Verified Delivery Details
            </h2>
            <p className="text-zinc-600 leading-relaxed">
              Tamil Nadu orders ship at flat ₹49 (2–4 days) and interstate
              orders across India ship at flat ₹80 (4–7 days).
            </p>
          </div>
        </div>
      )}

      {/* Tracked Order Result */}
      {trackedOrder && summary && (
        <div className="space-y-6">
          {/* Status & Progress Bar Card */}
          <div className="border-2 border-zinc-950 bg-white p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-200">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-lg sm:text-xl font-bold text-zinc-950">
                    {trackedOrder.orderNumber}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-zinc-100 border border-zinc-300 text-zinc-700">
                    {trackedOrder.channel === 'OFFLINE'
                      ? 'Tenkasi Store POS'
                      : 'Online Dispatch'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500">
                  Placed on{' '}
                  {new Date(trackedOrder.createdAt).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  · Last updated{' '}
                  {new Date(trackedOrder.updatedAt).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>

              <div className="text-left sm:text-right space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-red-700 text-white">
                  {trackedOrder.status === 'Delivered' ? (
                    <PackageCheck className="w-3.5 h-3.5" />
                  ) : (
                    <Truck className="w-3.5 h-3.5" />
                  )}
                  {trackedOrder.status}
                </span>
                {!summary.isException && (
                  <p className="text-[11px] font-mono text-zinc-600">
                    Package Progress: <strong>{summary.progressPercent}%</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Headline & Progress Indicator */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  {summary.headline}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                  <Clock className="w-3.5 h-3.5 text-red-700" />
                  Est. Timeline: <strong>{summary.deliveryWindow}</strong>
                </span>
              </div>
              <p className="text-xs text-zinc-600">{summary.detail}</p>
            </div>

            {/* 6-Step Horizontal/Grid Progress Bar */}
            {!summary.isException ? (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-1">
                {ORDER_TRACK_STAGES.map((stage, idx) => {
                  const completed = idx <= summary.stageIndex;
                  const current = idx === summary.stageIndex;
                  return (
                    <div
                      key={stage}
                      className={`p-3 border transition-colors ${
                        current
                          ? 'border-red-700 bg-red-50'
                          : completed
                            ? 'border-zinc-950 bg-zinc-50'
                            : 'border-zinc-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                            completed
                              ? 'bg-red-700 text-white'
                              : 'bg-zinc-200 text-zinc-500'
                          }`}
                        >
                          {completed ? '✓' : idx + 1}
                        </span>
                        {current && (
                          <span className="text-[9px] font-mono font-bold uppercase text-red-700">
                            Current
                          </span>
                        )}
                      </div>
                      <span
                        className={`block text-[11px] font-bold uppercase tracking-wide leading-tight ${
                          completed ? 'text-zinc-950' : 'text-zinc-400'
                        }`}
                      >
                        {stage}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                <p className="font-bold uppercase tracking-wider">
                  Status Notice: {trackedOrder.status}
                </p>
                {trackedOrder.returnReason && (
                  <p>Reason recorded: {trackedOrder.returnReason}</p>
                )}
              </div>
            )}
          </div>

          {/* Delivery Details & Payment Summary Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-zinc-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                <h3 className="font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-red-700" /> Customer &amp;
                  Delivery Details
                </h3>
              </div>
              <div className="space-y-1.5 text-zinc-700">
                <p>
                  <span className="text-zinc-500">Customer Name:</span>{' '}
                  <strong className="text-zinc-950">
                    {trackedOrder.recipientName}
                  </strong>
                </p>
                {trackedOrder.phone && (
                  <p>
                    <span className="text-zinc-500">Mobile Number:</span>{' '}
                    <strong className="font-mono text-zinc-950">
                      {trackedOrder.phone}
                    </strong>
                  </p>
                )}
                <p>
                  <span className="text-zinc-500">Delivery Address:</span>{' '}
                  <span className="text-zinc-900 font-medium">
                    {trackedOrder.shippingAddress}
                  </span>
                </p>
                <p>
                  <span className="text-zinc-500">City / District:</span>{' '}
                  {trackedOrder.shippingCity}
                  {trackedOrder.shippingDistrict &&
                  trackedOrder.shippingDistrict.trim().toLowerCase() !==
                    trackedOrder.shippingCity.trim().toLowerCase()
                    ? `, ${trackedOrder.shippingDistrict}`
                    : ''}
                </p>
                <p>
                  <span className="text-zinc-500">State &amp; PIN:</span>{' '}
                  <strong>{trackedOrder.shippingState}</strong> –{' '}
                  <span className="font-mono font-semibold text-zinc-950">
                    {trackedOrder.shippingPostalCode}
                  </span>
                </p>
              </div>
            </div>

            <div className="border border-zinc-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                <h3 className="font-bold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-red-700" /> Payment &amp;
                  Billing Summary
                </h3>
                <span className="font-mono text-[10px] font-bold uppercase text-emerald-700">
                  {trackedOrder.paymentStatus}
                </span>
              </div>
              <div className="space-y-2 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Payment Method</span>
                  <span className="font-semibold text-zinc-950">
                    {trackedOrder.paymentMethod}
                  </span>
                </div>
                {trackedOrder.paymentRef && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Payment Reference</span>
                    <span className="font-mono font-bold text-zinc-950">
                      {trackedOrder.paymentRef}
                    </span>
                  </div>
                )}
                {trackedOrder.paymentScreenshotUrl && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-zinc-500">Payment Screenshot</span>
                    <span className="inline-flex items-center gap-2 text-emerald-700 font-semibold">
                      <img
                        src={mediaUrl(trackedOrder.paymentScreenshotUrl)}
                        alt="Payment proof"
                        className="w-8 h-8 object-cover border border-emerald-300"
                      />
                      Attached ✓
                    </span>
                  </div>
                )}
                {hasPricingBreakdown && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Items MRP Total</span>
                    <span>{formatInr(trackedOrder.subtotalCents || 0)}</span>
                  </div>
                )}
                {typeof trackedOrder.discountTotalCents === 'number' &&
                  trackedOrder.discountTotalCents > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Product / Combo Savings</span>
                      <span>-{formatInr(trackedOrder.discountTotalCents)}</span>
                    </div>
                  )}
                {typeof trackedOrder.couponDiscountInr === 'number' &&
                  trackedOrder.couponDiscountInr > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>
                        Coupon{' '}
                        {trackedOrder.couponCode
                          ? `(${trackedOrder.couponCode})`
                          : ''}
                      </span>
                      <span>-{formatInr(trackedOrder.couponDiscountInr)}</span>
                    </div>
                  )}
                <div className="flex justify-between">
                  <span className="text-zinc-500">
                    Delivery Charge ({trackedOrder.shippingState})
                  </span>
                  <span className="font-semibold">
                    {formatInr(trackedOrder.deliveryChargeInr)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-zinc-100 text-sm font-bold text-zinc-950">
                  <span>Total Paid</span>
                  <span className="text-red-700">
                    {formatInr(trackedOrder.totalCents)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Items Inside Package */}
          <div className="border border-zinc-200 bg-white p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-950 pb-2 border-b border-zinc-100">
              Items in This Order ({trackedOrder.items.length})
            </h3>
            <div className="divide-y divide-zinc-100">
              {trackedOrder.items.map((item) => (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={mediaUrl(item.productImageUrl)}
                      alt={item.productName}
                      className="w-12 h-14 object-cover border border-zinc-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-950 truncate">
                        {item.productName}
                      </p>
                      <p className="text-zinc-500 mt-0.5">
                        Size {item.selectedSize} · {item.selectedColor} · Qty{' '}
                        {item.quantity} · Unit {formatInr(item.unitPriceCents)}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold text-zinc-950 tabular-nums shrink-0">
                    {formatInr(item.lineTotalCents)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Direct Store Support Bar */}
          <div className="bg-zinc-50 border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-zinc-700">
              Need help with dispatch or delivery timing? Our Tenkasi team is ready
              to assist.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={whatsappHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-700 text-white font-bold uppercase tracking-wider hover:bg-zinc-950"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Support
              </a>
              <a
                href={`tel:${settings.storePhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-300 bg-white text-zinc-950 font-bold uppercase tracking-wider hover:border-zinc-950"
              >
                <Phone className="w-3.5 h-3.5 text-red-700" /> {settings.storePhone}
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
