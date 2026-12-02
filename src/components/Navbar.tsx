import {
  Heart,
  Menu,
  MoreVertical,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { OFFICIAL_LOGO_URL } from '../lib/commerce';
import type { AppRoute } from '../types';

interface NavbarProps {
  currentRoute: AppRoute;
  navigate: (route: AppRoute) => void;
  onOpenSearch: () => void;
}

export function Navbar({
  currentRoute,
  navigate,
  onOpenSearch,
}: NavbarProps) {
  const { admin } = useAuth();
  const { settings, pricing, wishlistIds, setIsBagOpen } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen]);

  const navItems: Array<{ label: string; route: AppRoute; accent?: boolean }> = [
    { label: 'Home', route: '/' },
    { label: 'Men', route: '/men' },
    { label: 'Collections', route: '/collections' },
    { label: 'New Arrivals', route: '/new-arrivals' },
    { label: 'Combo Offers', route: '/combos', accent: true },
    { label: 'Special Offers', route: '/offers', accent: true },
    { label: 'Track Order', route: '/track-order' },
  ];

  const handleNav = (route: AppRoute) => {
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
    navigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b-2 border-zinc-950 shadow-xs">
      {/* Promotional Announcement Bar — Official Crimson Red */}
      <div className="bg-red-700 text-white text-[11px] font-semibold tracking-wide py-2 px-4 text-center">
        <p className="truncate max-w-6xl mx-auto">
          {settings.announcementText}
        </p>
      </div>

      {/* Main Single-Row Header */}
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-1 sm:gap-3 xl:gap-5">
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="xl:hidden p-1 sm:p-1.5 text-zinc-950 hover:bg-zinc-100 cursor-pointer shrink-0"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-1 sm:gap-2 text-left cursor-pointer group shrink-0"
            aria-label="Affordable Wear Home"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Affordable Wear Official Logo"
              className="w-7 h-7 sm:w-10 sm:h-10 object-contain rounded-full border border-zinc-200 bg-white shrink-0"
            />
            <div className="leading-none">
              <span className="block font-display text-[11px] sm:text-base font-extrabold tracking-tight uppercase text-zinc-950 whitespace-nowrap">
                Affordable <span className="text-red-700">Wear</span>
              </span>
              <span className="hidden sm:block text-[9px] font-mono uppercase tracking-[0.16em] text-zinc-500 mt-0.5 whitespace-nowrap">
                Tenkasi Flagship
              </span>
            </div>
          </button>
        </div>

        {/* Desktop Nav Links */}
        <nav
          aria-label="Primary Storefront Navigation"
          className="hidden xl:flex items-center justify-center gap-3 2xl:gap-4 min-w-0"
        >
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === '/collections' &&
                currentRoute.startsWith('/collection/'));
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors py-1.5 border-b-2 cursor-pointer ${
                  active
                    ? 'text-red-700 border-red-700'
                    : item.accent
                      ? 'text-red-700 border-transparent hover:border-red-700'
                      : 'text-zinc-700 border-transparent hover:text-zinc-950 hover:border-zinc-950'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Action Cluster */}
        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-1 p-1 sm:px-2 sm:py-2 text-xs font-semibold text-zinc-800 hover:text-red-700 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
            aria-label="Search products"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('/wishlist')}
            className="relative flex items-center gap-1 p-1 sm:px-2 sm:py-2 text-xs font-semibold text-zinc-800 hover:text-red-700 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
            aria-label="Wishlist"
          >
            <Heart className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Wishlist</span>
            {wishlistIds.length > 0 && (
              <span className="text-[11px] font-bold text-red-700 tabular-nums">
                ({wishlistIds.length})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsBagOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 sm:py-2 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 transition-colors whitespace-nowrap cursor-pointer"
            aria-label={`Cart (${pricing.totalUnits} items)`}
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="tabular-nums">({pricing.totalUnits})</span>
          </button>

          {/* Top-right Three-Dot Menu */}
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="More options menu"
              aria-haspopup="menu"
              aria-expanded={moreMenuOpen}
              className="p-1 sm:p-2 text-zinc-800 hover:text-red-700 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" aria-hidden="true" />
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                aria-label="Storefront options"
                className="absolute right-0 mt-2 w-48 bg-white border-2 border-zinc-950 shadow-xl py-1 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNav('/track-order')}
                  className="w-full text-left px-4 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 hover:text-red-700 cursor-pointer"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNav('/contact')}
                  className="w-full text-left px-4 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 hover:text-red-700 cursor-pointer"
                >
                  Tenkasi Store
                </button>
                <div className="my-1 border-t border-zinc-200" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNav(admin ? '/admin' : '/admin/login')}
                  className="w-full text-left px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-950 hover:bg-zinc-950 hover:text-white cursor-pointer"
                >
                  Owner Access
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-zinc-200 bg-white px-4 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`w-full text-left px-3 py-2.5 text-sm font-bold uppercase tracking-wider ${
                currentRoute === item.route
                  ? 'bg-red-700 text-white'
                  : item.accent
                    ? 'text-red-700 hover:bg-red-50'
                    : 'text-zinc-950 hover:bg-zinc-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 mt-2 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600 px-3">
            <button
              type="button"
              onClick={() => handleNav('/track-order')}
              className="py-2 font-semibold hover:text-red-700"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => handleNav('/contact')}
              className="py-2 font-semibold hover:text-red-700"
            >
              Tenkasi Store
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
