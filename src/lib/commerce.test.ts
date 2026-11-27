import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartPricing,
  computeDiscountPercent,
  formatInr,
  isValidImageUrl,
  isValidOrderStatus,
  slugifyText,
  validateEmailFormat,
  validatePasswordStrength,
  validateProductPayload,
} from './commerce';

test('computeDiscountPercent calculates actual owner discount percentage', () => {
  assert.equal(computeDiscountPercent(999, 699), 30);
  assert.equal(computeDiscountPercent(1200, 1200), 0);
  assert.equal(computeDiscountPercent(800, 400), 50);
});

test('calculateCartPricing computes MRP savings, coupons, and free shipping threshold', () => {
  const underThreshold = calculateCartPricing({
    items: [{ originalPriceInr: 999, sellingPriceInr: 699, quantity: 1 }],
    couponDiscountPercent: 10,
    freeShippingThresholdInr: 999,
    deliveryChargeInr: 79,
  });
  assert.equal(underThreshold.mrpTotalInr, 999);
  assert.equal(underThreshold.sellingSubtotalInr, 699);
  assert.equal(underThreshold.productSavingsInr, 300);
  assert.equal(underThreshold.couponDiscountInr, 70);
  assert.equal(underThreshold.deliveryChargeInr, 79);
  assert.equal(underThreshold.finalTotalInr, 708);

  const freeShipping = calculateCartPricing({
    items: [{ originalPriceInr: 1499, sellingPriceInr: 1099, quantity: 1 }],
    couponDiscountPercent: 0,
    freeShippingThresholdInr: 999,
    deliveryChargeInr: 79,
  });
  assert.equal(freeShipping.deliveryChargeInr, 0);
  assert.equal(freeShipping.finalTotalInr, 1099);
});

test('formatInr formats Indian Rupee currency cleanly', () => {
  assert.equal(formatInr(999), '₹999');
  assert.equal(formatInr(1499), '₹1,499');
});

test('validateProductPayload enforces MEN/UNISEX gender, pricing, and multi-image rules', () => {
  const invalid = validateProductPayload({
    name: 'Test',
    gender: 'INVALID',
    category: 'Polo T-Shirts',
    description: 'Too short',
    originalPriceInr: 500,
    sellingPriceInr: 900,
    sizes: [],
    colors: [],
    stockCount: -1,
    imageUrl: 'javascript:alert(1)',
  });
  assert.equal(invalid.valid, false);

  const valid = validateProductPayload({
    name: 'Jacquard Zip Polo — Dusty Rose',
    gender: 'MEN',
    category: 'Polo T-Shirts',
    description: 'Textured jacquard zip polo with metal ring puller.',
    fabricInfo: 'Textured Jacquard Polyester Blend',
    originalPriceInr: 999,
    sellingPriceInr: 699,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Dusty Rose'],
    images: [
      { url: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg', label: 'Full Model & Details' },
    ],
    stockCount: 15,
    isNewArrival: true,
    imageUrl: '/assets/aistudio/IMG-20261127-WA0001_fe0a9e6b.jpg',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data?.discountPercent, 30);
  assert.equal(valid.data?.gender, 'MEN');
});

test('validation helpers check email, passwords, URLs, slugs, and order statuses', () => {
  assert.equal(isValidImageUrl('/assets/aistudio/sample.jpg'), true);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(validateEmailFormat('shop@affordablewear.in'), true);
  assert.equal(validatePasswordStrength('Tenkasi2026'), null);
  assert.equal(slugifyText('Baggy Pants!'), 'baggy-pants');
  assert.equal(isValidOrderStatus('Return Requested'), true);
  assert.equal(isValidOrderStatus('Unknown'), false);
});
