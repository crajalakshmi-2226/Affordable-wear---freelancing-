import {
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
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
  const { customer } = useAuth();
  const { settings, pricing, wishlistIds, setIsBagOpen } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ label: string; route: AppRoute; accent?: boolean }> = [
    { label: 'Home', route: '/' },
    { label: 'Men', route: '/men' },
    { label: 'Women', route: '/women' },
    { label: 'Collections', route: '/collections' },
    { label: 'New Arrivals', route: '/new-arrivals' },
    { label: 'Offers', route: '/offers', accent: true },
  ];

  const handleNav = (route: AppRoute) => {
    setMobileMenuOpen(false);
    navigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-zinc-200">
      {/* Promotional Announcement Bar (Admin-editable) */}
      <div className="bg-zinc-950 text-white text-[11px] font-medium tracking-wide py-2 px-4 text-center">
        <p className="truncate max-w-6xl mx-auto">
          {settings.announcementText}
        </p>
      </div>

      {/* Main Single-Row Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 -ml-1 text-zinc-900 hover:bg-zinc-100 cursor-pointer shrink-0"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center text-left cursor-pointer group shrink-0"
          >
            <span className="font-display text-sm sm:text-xl font-bold tracking-tight uppercase text-zinc-950 whitespace-nowrap">
              Affordable Wear
            </span>
          </button>
        </div>

        {/* Desktop Nav Links */}
        <nav
          aria-label="Primary Storefront Navigation"
          className="hidden lg:flex items-center gap-6"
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
                className={`text-xs font-semibold uppercase tracking-wider whitespace-nowrap transition-colors py-1 border-b-2 cursor-pointer ${
                  active
                    ? 'text-zinc-950 border-zinc-950'
                    : item.accent
                      ? 'text-red-600 border-transparent hover:border-red-600'
                      : 'text-zinc-600 border-transparent hover:text-zinc-950'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Action Cluster */}
        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-2 text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
            aria-label="Search products"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('/wishlist')}
            className="relative flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-2 text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
            aria-label="Wishlist"
          >
            <Heart className="w-4 h-4" aria-hidden="true" />
            <span className="hidden md:inline">Wishlist</span>
            {wishlistIds.length > 0 && (
              <span className="text-[11px] font-bold text-zinc-950 tabular-nums">
                ({wishlistIds.length})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNav(customer ? '/account' : '/login')}
            className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-2 text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
            aria-label="My Account"
          >
            <User className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">My Account</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBagOpen(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-zinc-950 text-white text-xs font-semibold uppercase tracking-wider hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
            aria-label={`Cart (${pricing.totalUnits} items)`}
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="tabular-nums">({pricing.totalUnits})</span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-zinc-200 bg-white px-4 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`w-full text-left px-3 py-2.5 text-sm font-semibold uppercase tracking-wider ${
                currentRoute === item.route
                  ? 'bg-zinc-950 text-white'
                  : item.accent
                    ? 'text-red-600 hover:bg-zinc-50'
                    : 'text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 mt-2 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600 px-3">
            <button
              type="button"
              onClick={() => handleNav('/orders')}
              className="py-2 font-medium hover:text-zinc-950"
            >
              Track Orders
            </button>
            <button
              type="button"
              onClick={() => handleNav(customer ? '/account' : '/login')}
              className="py-2 font-medium hover:text-zinc-950"
            >
              {customer ? customer.fullName : 'Sign In / Register'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
