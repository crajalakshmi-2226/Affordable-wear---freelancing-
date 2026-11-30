import { Heart } from 'lucide-react';
import React, { useState } from 'react';
import { mediaUrl } from '../lib/api';
import { formatInr } from '../lib/commerce';
import { useStore } from '../context/StoreContext';
import type { ProductRecord } from '../types';

interface ProductCardProps {
  product: ProductRecord;
  onSelect: (product: ProductRecord) => void;
  onRequireAuthForWishlist: () => void;
}

export function ProductCard({
  product,
  onSelect,
  onRequireAuthForWishlist,
}: ProductCardProps) {
  const { wishlistIds, toggleWishlist } = useStore();
  const [activeColorUrl, setActiveColorUrl] = useState<string | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  const isWishlisted = wishlistIds.includes(product.id);
  const outOfStock = product.stockCount <= 0;
  const displayUrl =
    activeColorUrl || product.imageUrl || product.images?.[0]?.url || '';

  const handleWishlist = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await toggleWishlist(product.id);
    if (res.requiresAuth) {
      onRequireAuthForWishlist();
    }
  };

  return (
    <article
      onClick={() => onSelect(product)}
      className="group bg-white border border-zinc-200 hover:border-red-700 transition-all duration-200 flex flex-col cursor-pointer"
    >
      {/* Image Container — 3:4 portrait aspect matching uploaded model & detail frames */}
      <div className="relative aspect-[3/4] bg-zinc-100 overflow-hidden">
        {!imgBroken && displayUrl ? (
          <img
            src={mediaUrl(displayUrl)}
            alt={product.name}
            loading="lazy"
            onError={() => setImgBroken(true)}
            className={`w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] ${
              outOfStock ? 'opacity-60 grayscale-[35%]' : ''
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-zinc-500">
            <span className="text-xs font-mono uppercase">{product.sku}</span>
            <span className="text-sm font-medium text-zinc-800 mt-1">
              {product.name}
            </span>
          </div>
        )}

        {/* Crisp corner tag */}
        {outOfStock ? (
          <span className="absolute top-2.5 left-2.5 bg-zinc-950 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1">
            Out of Stock
          </span>
        ) : product.discountPercent > 0 ? (
          <span className="absolute top-2.5 left-2.5 bg-red-700 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 tabular-nums">
            {product.discountPercent}% OFF
          </span>
        ) : product.isNewArrival ? (
          <span className="absolute top-2.5 left-2.5 bg-zinc-950 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1">
            New Arrival
          </span>
        ) : null}

        {/* Wishlist Action */}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className="absolute top-2.5 right-2.5 w-8 h-8 bg-white/95 border border-zinc-200 flex items-center justify-center text-zinc-950 hover:bg-red-700 hover:text-white hover:border-red-700 transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? 'fill-red-700 text-red-700 group-hover:text-white' : ''}`}
          />
        </button>
      </div>

      {/* Product Card Body */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-zinc-500">
            <span className="truncate">
              {product.gender} · {product.category}
            </span>
            <span className="font-mono text-[10px] text-zinc-400 shrink-0">
              {product.sku}
            </span>
          </div>

          <h3 className="text-sm font-semibold text-zinc-950 leading-snug line-clamp-2 group-hover:text-red-700 transition-colors">
            {product.name}
          </h3>
        </div>

        <div className="space-y-2.5">
          {/* Interactive Color Swatches */}
          {product.colorOptions && product.colorOptions.length > 0 && (
            <div className="flex items-center gap-1.5">
              {product.colorOptions.slice(0, 6).map((c) => (
                <button
                  key={c.name}
                  type="button"
                  title={c.name}
                  aria-label={`Preview ${c.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (c.imageUrl) setActiveColorUrl(c.imageUrl);
                  }}
                  style={{ backgroundColor: c.hex }}
                  className="w-4 h-4 border border-zinc-300 hover:scale-110 transition-transform cursor-pointer"
                />
              ))}
              {product.colorOptions.length > 6 && (
                <span className="text-[11px] text-zinc-500">
                  +{product.colorOptions.length - 6}
                </span>
              )}
            </div>
          )}

          {/* Price Row */}
          <div className="flex items-baseline justify-between gap-2 pt-1.5 border-t border-zinc-100">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-base font-bold text-zinc-950">
                {formatInr(product.sellingPriceInr)}
              </span>
              {product.originalPriceInr > product.sellingPriceInr && (
                <span className="text-xs text-zinc-400 line-through">
                  {formatInr(product.originalPriceInr)}
                </span>
              )}
            </div>

            <span className="text-[11px] font-medium text-zinc-500">
              {product.sizes.slice(0, 4).join(' · ')}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
