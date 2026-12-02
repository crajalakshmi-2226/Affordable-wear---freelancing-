import {
  CheckCircle2,
  Heart,
  LogOut,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  Trash2,
  User,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { mediaUrl } from '../lib/api';
import {
  formatInr,
  INDIAN_STATES,
  ORDER_TRACK_STAGES,
  resolveOrderStageIndex,
} from '../lib/commerce';
import type {
  AppRoute,
  OrderRecord,
  ProductRecord,
  SavedAddress,
} from '../types';
import { ProductCard } from './ProductCard';

interface CustomerAccountViewsProps {
  activeView: 'account' | 'wishlist' | 'orders';
  navigate: (route: AppRoute) => void;
  onTrackOrder?: (orderNumber: string) => void;
  onSelectProduct: (product: ProductRecord) => void;
}

export function CustomerAccountViews({
  activeView,
  navigate,
  onTrackOrder,
  onSelectProduct,
}: CustomerAccountViewsProps) {
  const {
    customer,
    customerFetch,
    updateCustomerProfile,
    verifyCustomerEmail,
    pendingVerificationToken,
    logoutCustomer,
  } = useAuth();
  const { wishlistProducts } = useStore();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Profile state
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [verifyTokenInput, setVerifyTokenInput] = useState('');

  // New Address state
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('Tenkasi');
  const [addrDistrict, setAddrDistrict] = useState('Tenkasi');
  const [addrState, setAddrState] = useState('Tamil Nadu');
  const [addrPostal, setAddrPostal] = useState('');

  // Return / Exchange modal state
  const [returnOrder, setReturnOrder] = useState<OrderRecord | null>(null);
  const [returnType, setReturnType] = useState<
    'Return Requested' | 'Exchange Requested'
  >('Exchange Requested');
  const [returnReason, setReturnReason] = useState('');
  const [returnMsg, setReturnMsg] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!customer) return;
    setLoadingOrders(true);
    try {
      const res = await customerFetch('/api/customer/orders');
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, [customer, customerFetch]);

  useEffect(() => {
    if (customer) {
      setProfileName(customer.fullName);
      setProfilePhone(customer.phone || '');
      setAddrRecipient(customer.fullName);
      setAddrPhone(customer.phone || '');
      if (pendingVerificationToken) {
        setVerifyTokenInput(pendingVerificationToken);
      }
      void loadOrders();
    }
  }, [customer, pendingVerificationToken, loadOrders]);

  useEffect(() => {
    if (!customer && activeView !== 'wishlist') {
      navigate(activeView === 'orders' ? '/track-order' : '/');
    }
  }, [customer, activeView, navigate]);

  if (!customer && activeView === 'wishlist') {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-zinc-200">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
              Saved Wishlist ({wishlistProducts.length})
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Save your favourite styles and add them to your cart anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/collections')}
            className="px-5 py-2.5 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
          >
            Browse Collections
          </button>
        </div>

        {wishlistProducts.length === 0 ? (
          <div className="p-12 border border-zinc-200 text-center space-y-3">
            <p className="text-sm text-zinc-600">
              No items saved to your wishlist yet.
            </p>
            <button
              type="button"
              onClick={() => navigate('/collections')}
              className="px-5 py-2.5 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
            >
              Explore Products
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {wishlistProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
                onRequireAuthForWishlist={() => {}}
              />
            ))}
          </div>
        )}
      </section>
    );
  }

  if (!customer) {
    return null;
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSavedMsg(null);
    const res = await updateCustomerProfile({
      fullName: profileName,
      phone: profilePhone,
    });
    if (!res.error) setProfileSavedMsg('Profile updated.');
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const newAddr: SavedAddress = {
      id: `addr-${Date.now()}`,
      label: addrLabel || 'Home',
      recipientName: addrRecipient || customer.fullName,
      phone: addrPhone || customer.phone || '',
      addressLine: addrLine,
      city: addrCity,
      district: addrDistrict,
      state: addrState,
      postalCode: addrPostal,
    };
    const nextList = [...(customer.savedAddresses || []), newAddr];
    const res = await updateCustomerProfile({ savedAddresses: nextList });
    if (!res.error) {
      setAddrLine('');
      setAddrPostal('');
      setProfileSavedMsg('Delivery address saved.');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const nextList = (customer.savedAddresses || []).filter((a) => a.id !== id);
    await updateCustomerProfile({ savedAddresses: nextList });
  };

  const handleReturnExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnOrder) return;
    setReturnMsg(null);
    const res = await customerFetch(
      `/api/customer/orders/${returnOrder.id}/return-exchange`,
      {
        method: 'POST',
        body: JSON.stringify({ type: returnType, reason: returnReason }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setReturnMsg(data.error || 'Could not submit request.');
      return;
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === data.order.id ? data.order : o))
    );
    setReturnOrder(null);
    setReturnReason('');
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
            Welcome, {customer.fullName}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {customer.email} ·{' '}
            {customer.emailVerified ? (
              <span className="text-emerald-700 font-semibold">
                Verified Customer
              </span>
            ) : (
              <span className="text-amber-700 font-semibold">
                Email Pending Verification
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/account')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
              activeView === 'account'
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-zinc-800 border-zinc-300'
            }`}
          >
            <User className="w-3.5 h-3.5" /> Profile &amp; Addresses
          </button>
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
              activeView === 'orders'
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-zinc-800 border-zinc-300'
            }`}
          >
            <Package className="w-3.5 h-3.5" /> Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => navigate('/wishlist')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
              activeView === 'wishlist'
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-zinc-800 border-zinc-300'
            }`}
          >
            <Heart className="w-3.5 h-3.5" /> Wishlist ({wishlistProducts.length})
          </button>
          <button
            type="button"
            onClick={() => {
              logoutCustomer();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-zinc-300 text-zinc-700 hover:border-zinc-950 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Email verification reminder banner */}
      {!customer.emailVerified && (
        <div className="p-4 bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-amber-900">
            Verify your email token to enable UPI checkout:
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={verifyTokenInput}
              onChange={(e) => setVerifyTokenInput(e.target.value)}
              placeholder="Verification token"
              className="h-9 px-3 text-xs font-mono border border-amber-300 bg-white"
            />
            <button
              type="button"
              onClick={() => void verifyCustomerEmail(verifyTokenInput)}
              className="px-4 h-9 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
            >
              Verify
            </button>
          </div>
        </div>
      )}

      {/* WISHLIST TAB */}
      {activeView === 'wishlist' && (
        <div className="space-y-6">
          <h2 className="font-display text-xl font-bold text-zinc-950">
            Saved Wishlist
          </h2>
          {wishlistProducts.length === 0 ? (
            <div className="p-12 border border-zinc-200 text-center space-y-3">
              <p className="text-sm text-zinc-600">
                No items saved to your wishlist yet.
              </p>
              <button
                type="button"
                onClick={() => navigate('/collections')}
                className="px-5 py-2.5 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
              >
                Explore Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {wishlistProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onSelect={onSelectProduct}
                  onRequireAuthForWishlist={() => {}}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ORDERS TAB */}
      {activeView === 'orders' && (
        <div className="space-y-6">
          <h2 className="font-display text-xl font-bold text-zinc-950">
            Order History &amp; Live Tracking
          </h2>
          {loadingOrders ? (
            <p className="text-xs text-zinc-500">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="p-12 border border-zinc-200 text-center space-y-3">
              <p className="text-sm text-zinc-600">
                You have not placed any orders yet.
              </p>
              <button
                type="button"
                onClick={() => navigate('/collections')}
                className="px-5 py-2.5 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
              >
                Start Shopping
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {orders.map((order) => {
                const orderIdx = resolveOrderStageIndex(order.status);
                return (
                  <div
                    key={order.id}
                    className="border border-zinc-200 bg-white p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                      <div>
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {order.orderNumber}
                        </span>
                        <span className="text-xs text-zinc-500 ml-3">
                          {new Date(order.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 bg-red-50 text-red-800 border border-red-200">
                          {order.status}
                        </span>
                        <span className="text-sm font-bold text-zinc-950 tabular-nums">
                          {formatInr(order.totalCents)}
                        </span>
                      </div>
                    </div>

                    {/* Visual 6-Step Delivery Tracker */}
                    {order.status !== 'Cancelled' &&
                      !order.status.includes('Return') &&
                      !order.status.includes('Exchange') && (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[10px] font-semibold uppercase tracking-wider">
                          {ORDER_TRACK_STAGES.map((stage, i) => {
                            const done = i <= orderIdx;
                            return (
                              <div key={stage} className="space-y-1">
                                <div
                                  className={`h-1.5 ${
                                    done ? 'bg-red-700' : 'bg-zinc-200'
                                  }`}
                                />
                                <span
                                  className={`block truncate ${
                                    done ? 'text-zinc-950' : 'text-zinc-400'
                                  }`}
                                >
                                  {stage}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                    <div className="space-y-2.5">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <img
                              src={mediaUrl(item.productImageUrl)}
                              alt={item.productName}
                              className="w-11 h-14 object-cover border border-zinc-200"
                            />
                            <div>
                              <p className="font-semibold text-zinc-950">
                                {item.productName}
                              </p>
                              <p className="text-zinc-500">
                                Size {item.selectedSize} · {item.selectedColor} · Qty{' '}
                                {item.quantity}
                              </p>
                            </div>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {formatInr(item.lineTotalCents)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100 text-xs text-zinc-600">
                      <div className="space-y-0.5">
                        <p>
                          Deliver to: {order.shippingAddress}, {order.shippingCity}
                          {order.shippingDistrict ? `, ${order.shippingDistrict}` : ''}
                          {order.shippingState ? `, ${order.shippingState}` : ''} -{' '}
                          {order.shippingPostalCode}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          Payment: {order.paymentMethod}
                          {order.paymentRef ? ` · UTR/Ref: ${order.paymentRef}` : ''} ·
                          Delivery: {formatInr(order.deliveryChargeInr)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {onTrackOrder && (
                          <button
                            type="button"
                            onClick={() => onTrackOrder(order.orderNumber)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-950 text-white font-semibold hover:bg-red-700 cursor-pointer"
                          >
                            Track Package
                          </button>
                        )}
                        {order.status !== 'Cancelled' &&
                          order.status !== 'Return Requested' &&
                          order.status !== 'Exchange Requested' &&
                          order.status !== 'Returned' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnOrder(order);
                                setReturnMsg(null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-300 text-zinc-900 font-semibold hover:border-red-700 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Return / Exchange
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PROFILE & SAVED ADDRESSES TAB */}
      {activeView === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form
            onSubmit={handleSaveProfile}
            className="border border-zinc-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Customer Profile
            </h2>
            {profileSavedMsg && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> {profileSavedMsg}
              </div>
            )}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                Full Name
              </label>
              <input
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-zinc-300"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                Mobile Number
              </label>
              <input
                type="tel"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder="Enter 10-digit mobile number"
                className="w-full h-10 px-3 text-sm border border-zinc-300"
              />
            </div>
            <button
              type="submit"
              className="px-5 h-10 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <div className="border border-zinc-200 bg-white p-6 space-y-5">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-red-700" />
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Saved Delivery Addresses
              </h2>
            </div>

            {customer.savedAddresses && customer.savedAddresses.length > 0 && (
              <div className="space-y-2">
                {customer.savedAddresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="p-3 bg-zinc-50 border border-zinc-200 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-bold uppercase text-zinc-950">
                        {addr.label}
                      </span>
                      <p className="text-zinc-700 mt-0.5">
                        {addr.recipientName} · {addr.phone}
                      </p>
                      <p className="text-zinc-600">
                        {addr.addressLine}, {addr.city}
                        {addr.district ? `, ${addr.district}` : ''}
                        {addr.state ? `, ${addr.state}` : ''} - {addr.postalCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(addr.id)}
                      className="text-zinc-400 hover:text-red-700 cursor-pointer"
                      aria-label="Delete saved address"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleAddAddress}
              className="space-y-3 pt-3 border-t border-zinc-100"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700 flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add New Address
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  placeholder="Label (Home / Office)"
                  className="h-9 px-3 text-xs border border-zinc-300"
                />
                <input
                  type="tel"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  placeholder="10-digit Mobile"
                  className="h-9 px-3 text-xs border border-zinc-300"
                />
              </div>
              <input
                type="text"
                required
                value={addrLine}
                onChange={(e) => setAddrLine(e.target.value)}
                placeholder="House No, Street, Landmark"
                className="w-full h-9 px-3 text-xs border border-zinc-300"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  placeholder="City"
                  className="h-9 px-3 text-xs border border-zinc-300"
                />
                <input
                  type="text"
                  required
                  value={addrDistrict}
                  onChange={(e) => setAddrDistrict(e.target.value)}
                  placeholder="District"
                  className="h-9 px-3 text-xs border border-zinc-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={addrState}
                  onChange={(e) => setAddrState(e.target.value)}
                  className="h-9 px-2 text-xs border border-zinc-300 bg-white"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={addrPostal}
                  onChange={(e) => setAddrPostal(e.target.value)}
                  placeholder="PIN Code"
                  className="h-9 px-3 text-xs border border-zinc-300"
                />
              </div>
              <button
                type="submit"
                className="px-4 h-9 bg-zinc-950 text-white text-xs font-bold uppercase hover:bg-red-700 cursor-pointer"
              >
                Save Address
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Return / Exchange Modal */}
      {returnOrder && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/60 flex items-center justify-center p-4"
          onClick={() => setReturnOrder(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleReturnExchange}
            className="bg-white border border-zinc-200 max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-zinc-950">
              Return or Exchange — {returnOrder.orderNumber}
            </h3>
            {returnMsg && <p className="text-xs text-red-700">{returnMsg}</p>}
            <select
              value={returnType}
              onChange={(e) =>
                setReturnType(
                  e.target.value as 'Return Requested' | 'Exchange Requested'
                )
              }
              className="w-full h-10 px-3 text-xs border border-zinc-300"
            >
              <option value="Exchange Requested">Request Size / Colour Exchange</option>
              <option value="Return Requested">Request Return &amp; Refund</option>
            </select>
            <textarea
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Explain size change or return reason..."
              className="w-full p-3 text-xs border border-zinc-300"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnOrder(null)}
                className="px-4 h-9 border border-zinc-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 h-9 bg-red-700 text-white text-xs font-bold uppercase cursor-pointer"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
