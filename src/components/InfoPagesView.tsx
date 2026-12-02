import {
  Clock,
  ExternalLink,
  HelpCircle,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import React from 'react';
import { useStore } from '../context/StoreContext';
import { formatInr, OFFICIAL_LOGO_URL } from '../lib/commerce';
import type { AppRoute } from '../types';

interface InfoPagesViewProps {
  route:
    | '/about'
    | '/contact'
    | '/faqs'
    | '/privacy-policy'
    | '/terms'
    | '/shipping-policy'
    | '/return-policy';
  navigate: (route: AppRoute) => void;
}

export function InfoPagesView({ route, navigate }: InfoPagesViewProps) {
  const { settings } = useStore();
  const mapsUrl = 'https://maps.app.goo.gl/tPwuecmuAxyxRmAPA';
  const whatsappUrl = `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    'Hello Affordable Wear Tenkasi! I have a question regarding an order.'
  )}`;

  const infoTabs: Array<{ route: InfoPagesViewProps['route']; label: string }> = [
    { route: '/about', label: 'About Us' },
    { route: '/contact', label: 'Contact & Store' },
    { route: '/shipping-policy', label: 'Shipping Policy' },
    { route: '/return-policy', label: 'Returns & Exchange' },
    { route: '/faqs', label: 'FAQs' },
    { route: '/privacy-policy', label: 'Privacy Policy' },
    { route: '/terms', label: 'Terms & Conditions' },
  ];

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Navigation Strip */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-4">
        {infoTabs.map((t) => (
          <button
            key={t.route}
            type="button"
            onClick={() => navigate(t.route)}
            className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
              route === t.route
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-zinc-800 border-zinc-300 hover:border-zinc-950'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {route === '/about' && (
        <div className="space-y-6 bg-white border border-zinc-200 p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-4 border-b border-zinc-100 pb-6">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Affordable Wear Logo"
              className="w-16 h-16 object-contain rounded-full border border-zinc-200"
            />
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-red-700 font-bold">
                Tenkasi&apos;s Everyday Menswear Destination
              </span>
              <h1 className="font-display text-3xl font-bold text-zinc-950">
                About Affordable Wear
              </h1>
            </div>
          </div>

          <p className="text-sm text-zinc-700 leading-relaxed">
            Affordable Wear operates out of{' '}
            <strong>{settings.storeAddress}</strong> with one simple mission:
            factory-direct menswear quality without inflated retail markups.
            From crisp everyday shirts starting at ₹199 and dry-fit T-shirts
            starting at ₹99 to textured zip polos, track pants from ₹159, and
            curated multi-pack combos, every piece balances sharp tailoring with
            all-day comfort.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-1">
              <Store className="w-5 h-5 text-red-700" />
              <h2 className="font-display text-base font-bold text-zinc-950">
                Online + Offline Sync
              </h2>
              <p className="text-xs text-zinc-600">
                Browse live stock online or visit our Kuthukalvalasai flagship
                store in Tenkasi.
              </p>
            </div>
            <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-1">
              <Truck className="w-5 h-5 text-red-700" />
              <h2 className="font-display text-base font-bold text-zinc-950">
                Flat State Delivery
              </h2>
              <p className="text-xs text-zinc-600">
                Transparent shipping: ₹49 flat across Tamil Nadu and ₹80 flat
                to all other Indian states.
              </p>
            </div>
            <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-1">
              <ShieldCheck className="w-5 h-5 text-red-700" />
              <h2 className="font-display text-base font-bold text-zinc-950">
                Verified UPI Checkout
              </h2>
              <p className="text-xs text-zinc-600">
                100% digital UPI confirmation with verified UTR reference
                tracking on every online order.
              </p>
            </div>
          </div>
        </div>
      )}

      {route === '/contact' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-zinc-200 p-6 sm:p-8 space-y-5">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-red-700 font-bold">
                Flagship Showroom &amp; Support
              </span>
              <h1 className="font-display text-3xl font-bold text-zinc-950 mt-1">
                Contact Affordable Wear
              </h1>
            </div>

            <div className="space-y-4 text-xs text-zinc-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-zinc-950 uppercase">
                    Physical Store Address
                  </strong>
                  <span>{settings.storeAddress}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-zinc-950 uppercase">
                    Phone / WhatsApp Support
                  </strong>
                  <span className="font-mono">{settings.storePhone}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-zinc-950 uppercase">
                    Official Business Email
                  </strong>
                  <span>{settings.businessEmail}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-zinc-950 uppercase">
                    Store Timings
                  </strong>
                  <span>{settings.storeHours}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-zinc-950 text-white p-6 sm:p-8 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold uppercase">
                Reach Us Directly
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Need sizing help, bulk combo pricing, or Tenkasi showroom
                directions? Connect with our store team immediately.
              </p>
            </div>
            <div className="space-y-3">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="h-11 px-5 bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:bg-zinc-200"
              >
                <span className="inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-red-700" /> Open Google Maps
                </span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="h-11 px-5 bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:bg-emerald-500"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
                </span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="h-11 px-5 bg-red-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-between hover:bg-red-600"
              >
                <span className="inline-flex items-center gap-2">
                  <Instagram className="w-4 h-4" /> @affordable_wear.s
                </span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {route === '/shipping-policy' && (
        <div className="bg-white border border-zinc-200 p-6 sm:p-10 space-y-5 text-xs text-zinc-700 leading-relaxed">
          <div className="flex items-center gap-2 text-red-700 font-bold uppercase tracking-wider">
            <Truck className="w-4 h-4" /> Transparent State-Wise Shipping
          </div>
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            Shipping &amp; Delivery Policy
          </h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
            <div className="p-4 bg-zinc-50 border border-zinc-200">
              <span className="text-[11px] font-mono uppercase text-red-700 font-bold">
                Intra-State Delivery
              </span>
              <h2 className="font-display text-xl font-bold text-zinc-950 mt-1">
                Tamil Nadu — {formatInr(49)} Flat
              </h2>
              <p className="mt-1">
                Flat ₹49 per order across all Tamil Nadu districts, dispatched
                within 24 hours from Tenkasi (estimated delivery: 2–4 business
                days).
              </p>
            </div>
            <div className="p-4 bg-zinc-50 border border-zinc-200">
              <span className="text-[11px] font-mono uppercase text-zinc-600 font-bold">
                Rest of India
              </span>
              <h2 className="font-display text-xl font-bold text-zinc-950 mt-1">
                Other Indian States — {formatInr(80)} Flat
              </h2>
              <p className="mt-1">
                Flat ₹80 per order for all other Indian states &amp; Union
                Territories (estimated delivery: 4–7 business days).
              </p>
            </div>
          </div>
          <p>
            Online orders are accepted via verified UPI payment only and are
            packed with live tracking updates inside <strong>My Orders</strong>.
          </p>
        </div>
      )}

      {route === '/return-policy' && (
        <div className="bg-white border border-zinc-200 p-6 sm:p-10 space-y-4 text-xs text-zinc-700 leading-relaxed">
          <div className="flex items-center gap-2 text-red-700 font-bold uppercase tracking-wider">
            <RotateCcw className="w-4 h-4" /> Hassle-Free Exchange &amp; Returns
          </div>
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            Return &amp; Size Exchange Policy
          </h1>
          <p>
            Unwashed, unworn garments with original tags intact may be requested
            for size/colour exchange or return within 7 days of delivery from your{' '}
            <strong>Orders</strong> dashboard or directly at our Tenkasi flagship
            store.
          </p>
          <p>
            Once verified by our store team, eligible UPI refunds are processed
            back to the original UPI source within 3–5 business days.
          </p>
        </div>
      )}

      {route === '/faqs' && (
        <div className="bg-white border border-zinc-200 p-6 sm:p-10 space-y-5">
          <div className="flex items-center gap-2 text-red-700 font-bold text-xs uppercase tracking-wider">
            <HelpCircle className="w-4 h-4" /> Customer Support
          </div>
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            Frequently Asked Questions
          </h1>
          <div className="divide-y divide-zinc-200 text-xs space-y-4">
            {[
              {
                q: 'What payment methods are supported for online orders?',
                a: 'All online orders use instant UPI payment (PhonePe, GPay, Paytm, BHIM) via our official PhonePe / UPI QR scanner (DHANASEKARAN) and verified UTR reference ID. Cash on Delivery is disabled for online orders.',
              },
              {
                q: 'How much is the delivery charge?',
                a: 'Delivery charges are flat per order based on your delivery state: ₹49 for Tamil Nadu and ₹80 for all other Indian states.',
              },
              {
                q: 'Can I exchange a size at the physical shop?',
                a: 'Yes! Bring your order number and unworn product with tags to Affordable Wears, 4/36 South St, Kuthukalvalasai, Tenkasi for instant size exchange.',
              },
              {
                q: 'How are Combo Offers priced?',
                a: 'Combo packs combine 2 or more apparel pieces at a bundled markdown lower than individual prices.',
              },
            ].map((item) => (
              <div key={item.q} className="pt-4 first:pt-0 space-y-1">
                <h2 className="font-bold text-sm text-zinc-950">{item.q}</h2>
                <p className="text-zinc-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {route === '/privacy-policy' && (
        <div className="bg-white border border-zinc-200 p-6 sm:p-10 space-y-4 text-xs text-zinc-700 leading-relaxed">
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            Privacy Policy
          </h1>
          <p>
            Affordable Wear collects only the customer details necessary to
            fulfil orders and maintain account sessions (name, verified email,
            delivery address, mobile number, and UPI transaction UTR reference).
          </p>
          <p>
            We never sell personal contact information to third parties. Password
            credentials are stored using salted cryptographic hashing and
            customer/admin sessions are strictly separated.
          </p>
        </div>
      )}

      {route === '/terms' && (
        <div className="bg-white border border-zinc-200 p-6 sm:p-10 space-y-4 text-xs text-zinc-700 leading-relaxed">
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            Terms &amp; Conditions
          </h1>
          <p>
            All online prices, combo packs, coupon rules, and stock quantities are
            verified server-side at checkout. Orders are confirmed only upon valid
            UPI UTR submission matching the exact server-calculated order total.
          </p>
          <p>
            For any billing disputes or urgent assistance, reach{' '}
            <strong>{settings.businessEmail}</strong> or{' '}
            <strong>{settings.storePhone}</strong>.
          </p>
        </div>
      )}
    </section>
  );
}
