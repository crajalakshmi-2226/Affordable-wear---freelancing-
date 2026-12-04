import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPaymentUri,
  calculateCartPricing,
  calculateStateDeliveryCharge,
  computeDiscountPercent,
  formatInr,
  isValidImageUrl,
  isValidOrderStatus,
  OFFICIAL_UPI_PAYEE_NAME,
  OFFICIAL_UPI_SCANNER_URL,
  PAYMENT_METHODS,
  slugifyText,
  validateEmailFormat,
  validatePasswordStrength,
  validateProductPayload,
  validateUpiTransactionRef,
} from './commerce';

test('computeDiscountPercent calculates actual owner discount percentage', () => {
  assert.equal(computeDiscountPercent(999, 699), 30);
  assert.equal(computeDiscountPercent(1200, 1200), 0);
  assert.equal(computeDiscountPercent(800, 400), 50);
});

test('calculateStateDeliveryCharge returns flat ₹49 for Tamil Nadu and ₹80 for other states', () => {
  assert.equal(calculateStateDeliveryCharge('Tamil Nadu'), 49);
  assert.equal(calculateStateDeliveryCharge('tamil nadu '), 49);
  assert.equal(calculateStateDeliveryCharge('Maharashtra'), 80);
  assert.equal(calculateStateDeliveryCharge('Karnataka'), 80);
  assert.equal(calculateStateDeliveryCharge('Kerala'), 80);

  const customRates = [
    { id: 1, stateName: 'Tamil Nadu', chargeInr: 49, isDefaultOther: false, isActive: true },
    { id: 2, stateName: 'Kerala', chargeInr: 80, isDefaultOther: false, isActive: true },
    { id: 3, stateName: 'Other States (India)', chargeInr: 80, isDefaultOther: true, isActive: true },
  ];
  assert.equal(calculateStateDeliveryCharge('Tamil Nadu', customRates), 49);
  assert.equal(calculateStateDeliveryCharge('Delhi', customRates), 80);
});

test('calculateCartPricing computes MRP savings, coupons, and flat state delivery without free waiver or double charging', () => {
  const tnOrder = calculateCartPricing({
    items: [{ originalPriceInr: 999, sellingPriceInr: 699, quantity: 1 }],
    couponDiscountPercent: 10,
    shippingState: 'Tamil Nadu',
  });
  assert.equal(tnOrder.mrpTotalInr, 999);
  assert.equal(tnOrder.sellingSubtotalInr, 699);
  assert.equal(tnOrder.productSavingsInr, 300);
  assert.equal(tnOrder.couponDiscountInr, 70);
  assert.equal(tnOrder.deliveryChargeInr, 49);
  assert.equal(tnOrder.finalTotalInr, 678);

  const highValueOutsideTn = calculateCartPricing({
    items: [{ originalPriceInr: 2999, sellingPriceInr: 1999, quantity: 2 }],
    couponDiscountPercent: 0,
    shippingState: 'Karnataka',
  });
  assert.equal(highValueOutsideTn.deliveryChargeInr, 80);
  assert.equal(highValueOutsideTn.finalTotalInr, 4078);

  const emptyCart = calculateCartPricing({
    items: [],
    shippingState: 'Tamil Nadu',
  });
  assert.equal(emptyCart.deliveryChargeInr, 0);
  assert.equal(emptyCart.finalTotalInr, 0);
});

test('UPI-only enforcement and UTR validation reject empty/invalid refs and build valid UPI URI', () => {
  assert.deepEqual(PAYMENT_METHODS, ['UPI']);
  assert.equal(validateUpiTransactionRef('').valid, false);
  assert.equal(validateUpiTransactionRef('12345').valid, false);
  assert.equal(validateUpiTransactionRef('412345678901').valid, true);
  assert.equal(validateUpiTransactionRef('412345678901').normalized, '412345678901');
  assert.equal(validateUpiTransactionRef('4123-4567-8901').valid, true);
  assert.equal(validateUpiTransactionRef('4123-4567-8901').normalized, '412345678901');

  const uri = buildUpiPaymentUri({
    upiId: 'awtenkasi@okicici',
    payeeName: 'Affordable Wear',
    amountInr: 748,
    transactionNote: 'Affordable Wear Order',
    trRef: 'AW12345',
  });
  assert.equal(uri.startsWith('upi://pay?'), true);
  assert.equal(uri.includes('pa=awtenkasi%40okicici'), true);
  assert.equal(uri.includes('am=748.00'), true);
  assert.equal(uri.includes('cu=INR'), true);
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
  assert.equal(isValidOrderStatus('Order Placed'), true);
  assert.equal(isValidOrderStatus('Payment Confirmed'), true);
  assert.equal(isValidOrderStatus('Out for Delivery'), true);
  assert.equal(isValidOrderStatus('Return Requested'), true);
  assert.equal(isValidOrderStatus('Unknown'), false);
});

import {
  getOrderTrackingSummary,
  isAllowedCorsOrigin,
  maskRecipientName,
  maskStreetAddress,
  normalizeOrderTrackingCode,
  PRIMARY_OWNER_EMAIL,
  resolveOrderStageIndex,
} from './commerce';

test('order tracking helpers normalize Order ID, resolve progress stages, and mask public PII', () => {
  assert.equal(normalizeOrderTrackingCode('').valid, false);
  assert.equal(normalizeOrderTrackingCode('AW<script>').valid, false);
  assert.deepEqual(normalizeOrderTrackingCode(' #aw-2026-104522 '), {
    valid: true,
    normalized: 'AW-2026-104522',
  });

  assert.equal(resolveOrderStageIndex('Pending'), 0);
  assert.equal(resolveOrderStageIndex('Confirmed'), 1);
  assert.equal(resolveOrderStageIndex('Packed'), 2);
  assert.equal(resolveOrderStageIndex('Shipped'), 3);
  assert.equal(resolveOrderStageIndex('Delivered'), 5);

  const shippedTn = getOrderTrackingSummary('Shipped', 'Tamil Nadu');
  assert.equal(shippedTn.stageIndex, 3);
  assert.equal(shippedTn.progressPercent, 67);
  assert.equal(shippedTn.isException, false);
  assert.equal(shippedTn.deliveryWindow.includes('Tamil Nadu'), true);

  const cancelled = getOrderTrackingSummary('Cancelled', 'Karnataka');
  assert.equal(cancelled.isException, true);
  assert.equal(cancelled.progressPercent, 0);

  assert.equal(maskRecipientName('Karthik Raja'), 'Ka**** Ra**');
  assert.equal(maskStreetAddress('42 South Car Street').startsWith('*** '), true);
});

test('isAllowedCorsOrigin allows Vercel, Cloud Run, localhost, and configured origins while rejecting wildcards and unknown sites', () => {
  assert.equal(PRIMARY_OWNER_EMAIL, 'awtenkasi@gmail.com');
  assert.equal(isAllowedCorsOrigin('https://affordable-wear.vercel.app'), true);
  assert.equal(
    isAllowedCorsOrigin('https://ais-pre-abc-123.asia-east1.run.app'),
    true
  );
  assert.equal(isAllowedCorsOrigin('http://localhost:3000'), true);
  assert.equal(
    isAllowedCorsOrigin(
      'https://shop.affordablewear.in',
      'https://shop.affordablewear.in, https://admin.affordablewear.in'
    ),
    true
  );
  assert.equal(isAllowedCorsOrigin('*'), false);
  assert.equal(isAllowedCorsOrigin('https://evil-phish.example.com'), false);
  assert.equal(isAllowedCorsOrigin('http://insecure-vercel.vercel.app'), false);
});

import { sanitizeApiBaseUrl } from './api';
import { isValidPostgresConnectionString } from '../db/index';

test('sanitizeApiBaseUrl accepts valid http(s) origins and rejects non-http or credential-bearing URLs', () => {
  assert.equal(
    sanitizeApiBaseUrl('https://api.affordablewear.in/'),
    'https://api.affordablewear.in'
  );
  assert.equal(
    sanitizeApiBaseUrl('http://localhost:3000'),
    'http://localhost:3000'
  );
  assert.equal(
    sanitizeApiBaseUrl('postgresql://user:pass@ep-sweet.neon.tech/neondb'),
    ''
  );
  assert.equal(sanitizeApiBaseUrl('https://user:pass@api.example.com'), '');
  assert.equal(sanitizeApiBaseUrl(''), '');
});

test('isValidPostgresConnectionString accepts postgres(ql) URIs and rejects website URLs', () => {
  assert.equal(
    isValidPostgresConnectionString(
      'postgresql://neondb_owner:pass@ep-sweet.neon.tech/neondb?sslmode=require'
    ),
    true
  );
  assert.equal(
    isValidPostgresConnectionString('https://affordable-wear.vercel.app'),
    false
  );
  assert.equal(isValidPostgresConnectionString(''), false);
});

import { normalizeVercelApiUrl } from '../vercelEntry';

test('normalizeVercelApiUrl preserves and reconstructs multi-segment /api/* routes from Vercel rewrites', () => {
  assert.equal(
    normalizeVercelApiUrl('/api/index?__aw_path=storefront/bootstrap'),
    '/api/storefront/bootstrap'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__aw_path=orders/track&orderId=AW-101'),
    '/api/orders/track?orderId=AW-101'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/admin/auth/status?__aw_path=admin/auth/status'),
    '/api/admin/auth/status'
  );
  assert.equal(normalizeVercelApiUrl('/api/health'), '/api/health');
});

test('official PhonePe UPI scanner configuration points exclusively to DHANASEKARAN QR image', () => {
  assert.equal(
    OFFICIAL_UPI_SCANNER_URL,
    '/assets/aistudio/IMG-20261202-WA0001_37dcdf59.jpg'
  );
  assert.equal(OFFICIAL_UPI_PAYEE_NAME, 'DHANASEKARAN');
});

import {
  computeUnreadOrderIds,
  decodePaymentProofField,
  encodePaymentProofField,
  validatePaymentScreenshot,
} from './commerce';

test('validatePaymentScreenshot enforces valid image data URLs or safe local image paths and blocks invalid payloads', () => {
  assert.equal(validatePaymentScreenshot('').valid, false);
  assert.equal(validatePaymentScreenshot('data:image/svg+xml;base64,PHN2Zz4=').valid, false);
  assert.equal(validatePaymentScreenshot('javascript:alert(1)').valid, false);
  assert.equal(validatePaymentScreenshot('https://evil.example.com/x.png').valid, false);

  const validPng = validatePaymentScreenshot(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  );
  assert.equal(validPng.valid, true);
  assert.equal(
    validatePaymentScreenshot('/uploads/payment-proof-123.jpg').valid,
    true
  );
});

test('encodePaymentProofField and decodePaymentProofField preserve payment ref and screenshot without altering legacy refs', () => {
  const sampleProof =
    'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';
  const encoded = encodePaymentProofField('412345678901', sampleProof);
  assert.deepEqual(decodePaymentProofField(encoded), {
    paymentRef: '412345678901',
    paymentScreenshotUrl: sampleProof,
  });

  const encodedBlankRef = encodePaymentProofField('', sampleProof);
  assert.deepEqual(decodePaymentProofField(encodedBlankRef), {
    paymentRef: 'SCREENSHOT-ATTACHED',
    paymentScreenshotUrl: sampleProof,
  });

  assert.deepEqual(decodePaymentProofField('Tenkasi Store POS'), {
    paymentRef: 'Tenkasi Store POS',
    paymentScreenshotUrl: '',
  });
});

test('computeUnreadOrderIds filters unread online orders against acknowledged IDs', () => {
  const orders = [
    { id: 101, channel: 'ONLINE' },
    { id: 102, channel: 'OFFLINE' },
    { id: 103, channel: 'ONLINE' },
  ];
  assert.deepEqual(computeUnreadOrderIds(orders, [101]), [103]);
  assert.deepEqual(computeUnreadOrderIds(orders, [101, 103]), []);
});





