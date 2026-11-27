import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  createEmailVerificationToken,
  hashPassword,
  hashVerificationToken,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
} from './src/lib/authCrypto.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  isValidGender,
  isValidOrderStatus,
  PAYMENT_METHODS,
  validateEmailFormat,
  validatePasswordStrength,
  validateProductPayload,
} from './src/lib/commerce.ts';
import {
  addCustomerWishlistItem,
  addProductReview,
  createAdminProduct,
  createCategory,
  createCoupon,
  createCustomerAccount,
  createCustomerOrder,
  createFirstAdminAccount,
  deleteAdminProduct,
  deleteCategory,
  deleteCoupon,
  getAdminAccountCount,
  getAdminAnalytics,
  getAdminByEmail,
  getCustomerByEmail,
  getCustomerById,
  getCustomerOrderById,
  getCustomerOrders,
  getCustomerWishlist,
  getProductById,
  getProductReviews,
  getStoreSettings,
  listAllAdminOrders,
  listAllAdminProducts,
  listCategories,
  listCoupons,
  listPublicProducts,
  recordOfflineStoreSale,
  removeCustomerWishlistItem,
  requestCustomerReturnOrExchange,
  toggleCouponStatus,
  updateAdminProduct,
  updateCategory,
  updateCustomerProfile,
  updateCustomerVerificationToken,
  updateOrderStatusByAdmin,
  updateStoreSettings,
  upsertGoogleCustomer,
  validateCouponByCode,
  verifyCustomerByTokenHash,
} from './src/db/repository.ts';
import {
  AdminRequest,
  CustomerRequest,
  requireAdmin,
  requireCustomer,
  requireVerifiedCustomer,
} from './src/middleware/auth.ts';

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_ROOT = path.resolve(process.cwd(), 'public_uploads');

if (!fs.existsSync(UPLOAD_ROOT)) {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

function getEnvAdminCredentials(): {
  email: string;
  password: string;
} | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (
    email &&
    password &&
    password.length > 0 &&
    !email.startsWith('my_') &&
    !password.startsWith('MY_')
  ) {
    return { email, password };
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));
  app.use('/uploads', express.static(UPLOAD_ROOT));

  // =========================================================================
  // PUBLIC STOREFRONT DATA (Categories, Products, Reviews, Store Info, Coupons)
  // =========================================================================

  app.get('/api/storefront/bootstrap', async (_req: Request, res: Response) => {
    try {
      const [cats, prods, settings, activeCoupons] = await Promise.all([
        listCategories(true),
        listPublicProducts(),
        getStoreSettings(),
        listCoupons(true),
      ]);
      res.json({
        categories: cats,
        products: prods,
        settings,
        coupons: activeCoupons,
      });
    } catch (error) {
      console.error('Storefront bootstrap failed:', error);
      res.status(500).json({ error: 'Unable to load storefront data.' });
    }
  });

  app.get('/api/products', async (_req: Request, res: Response) => {
    try {
      const prods = await listPublicProducts();
      res.json({ products: prods });
    } catch {
      res.status(500).json({ error: 'Unable to load products.' });
    }
  });

  app.get('/api/products/:id/reviews', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    try {
      const reviews = await getProductReviews(id);
      res.json({ reviews });
    } catch {
      res.status(500).json({ error: 'Unable to load reviews.' });
    }
  });

  app.post(
    '/api/products/:id/reviews',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      const productId = Number(req.params.id);
      const rating = Number(req.body?.rating);
      const comment =
        typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Rating must be 1 to 5 stars.' });
      }
      if (comment.length < 4) {
        return res
          .status(400)
          .json({ error: 'Please write a short review comment.' });
      }

      try {
        const review = await addProductReview({
          productId,
          customerId: req.customer!.sub,
          authorName: req.customer!.fullName,
          rating,
          comment,
        });
        res.status(201).json({ review });
      } catch {
        res.status(500).json({ error: 'Unable to submit review.' });
      }
    }
  );

  app.post('/api/coupons/validate', async (req: Request, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const subtotalInr = Number(req.body?.subtotalInr ?? 0);
    if (!code.trim()) {
      return res.status(400).json({ error: 'Enter a coupon code.' });
    }
    try {
      const result = await validateCouponByCode(code, subtotalInr);
      if (!result.valid) {
        return res.status(400).json({ error: result.error });
      }
      res.json({ coupon: result.coupon });
    } catch {
      res.status(500).json({ error: 'Unable to validate coupon.' });
    }
  });

  // =========================================================================
  // PRIVATE ADMIN AUTHENTICATION
  // =========================================================================

  app.get('/api/admin/auth/status', async (_req: Request, res: Response) => {
    try {
      const envAdmin = getEnvAdminCredentials();
      if (envAdmin) {
        return res.json({
          configured: true,
          requiresClaim: false,
          envConfigured: true,
        });
      }
      const existingCount = await getAdminAccountCount();
      return res.json({
        configured: existingCount > 0,
        requiresClaim: existingCount === 0,
        envConfigured: false,
      });
    } catch {
      res.status(500).json({ error: 'Unable to check admin status.' });
    }
  });

  app.post('/api/admin/auth/claim', async (req: Request, res: Response) => {
    try {
      if (getEnvAdminCredentials()) {
        return res.status(403).json({
          error: 'Owner credentials are managed by environment configuration.',
        });
      }
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
      const displayName =
        typeof req.body?.displayName === 'string'
          ? req.body.displayName.trim()
          : 'Affordable Wear Owner';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!validateEmailFormat(email)) {
        return res.status(400).json({ error: 'Enter a valid owner email.' });
      }
      const passwordIssue = validatePasswordStrength(password);
      if (passwordIssue) {
        return res.status(400).json({ error: passwordIssue });
      }

      const created = await createFirstAdminAccount({
        email,
        passwordHash: hashPassword(password),
        displayName: displayName || 'Affordable Wear Owner',
      });

      if (!created) {
        return res.status(403).json({
          error: 'Owner account is already claimed. Please sign in.',
        });
      }

      const token = signSessionToken({
        sub: created.id,
        email: created.email,
        displayName: created.displayName,
        role: 'admin',
      });

      res.status(201).json({
        token,
        admin: {
          id: created.id,
          email: created.email,
          displayName: created.displayName,
          role: 'admin',
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to configure owner account.' });
    }
  });

  app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
    try {
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        return res
          .status(400)
          .json({ error: 'Email and password are required.' });
      }

      const envAdmin = getEnvAdminCredentials();
      if (envAdmin) {
        const ok =
          timingSafeStringEqual(email, envAdmin.email) &&
          timingSafeStringEqual(password, envAdmin.password);
        if (!ok) {
          return res
            .status(401)
            .json({ error: 'Invalid administrator credentials.' });
        }
        const token = signSessionToken({
          sub: 0,
          email: envAdmin.email,
          displayName: 'Store Owner',
          role: 'admin',
        });
        return res.json({
          token,
          admin: {
            id: 0,
            email: envAdmin.email,
            displayName: 'Store Owner',
            role: 'admin',
          },
        });
      }

      const admin = await getAdminByEmail(email);
      if (!admin || !verifyPassword(password, admin.passwordHash)) {
        return res
          .status(401)
          .json({ error: 'Invalid administrator credentials.' });
      }

      const token = signSessionToken({
        sub: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        role: 'admin',
      });

      res.json({
        token,
        admin: {
          id: admin.id,
          email: admin.email,
          displayName: admin.displayName,
          role: 'admin',
        },
      });
    } catch {
      res.status(500).json({ error: 'Administrator sign in failed.' });
    }
  });

  // =========================================================================
  // PROTECTED ADMIN APIs (Products, Categories, Offers, Orders, POS, Analytics)
  // =========================================================================

  app.get(
    '/api/admin/overview',
    requireAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const [
          prods,
          cats,
          allOrders,
          allCoupons,
          settings,
          analytics,
        ] = await Promise.all([
          listAllAdminProducts(),
          listCategories(false),
          listAllAdminOrders(),
          listCoupons(false),
          getStoreSettings(),
          getAdminAnalytics(),
        ]);

        res.json({
          products: prods,
          categories: cats,
          orders: allOrders,
          coupons: allCoupons,
          settings,
          analytics,
        });
      } catch {
        res.status(500).json({ error: 'Unable to load admin workspace.' });
      }
    }
  );

  app.get(
    '/api/admin/products',
    requireAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const prods = await listAllAdminProducts();
        res.json({ products: prods });
      } catch {
        res.status(500).json({ error: 'Unable to load products.' });
      }
    }
  );

  app.post(
    '/api/admin/upload-image',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const mimeType =
          typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
        const base64Data =
          typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';

        const extByMime: Record<string, string> = {
          'image/jpeg': '.jpg',
          'image/jpg': '.jpg',
          'image/png': '.png',
          'image/webp': '.webp',
        };
        const ext = extByMime[mimeType.toLowerCase()];
        if (!ext) {
          return res.status(400).json({
            error: 'Only JPG, PNG, and WebP images are supported.',
          });
        }

        const cleaned = base64Data.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(cleaned, 'base64');
        if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
          return res.status(400).json({
            error: 'Image must be non-empty and under 3 MB.',
          });
        }

        const safeFileName = `${crypto.randomUUID()}${ext}`;
        const resolvedPath = path.resolve(UPLOAD_ROOT, safeFileName);
        if (!resolvedPath.startsWith(UPLOAD_ROOT + path.sep)) {
          return res.status(400).json({ error: 'Invalid upload destination.' });
        }

        await fs.promises.writeFile(resolvedPath, buffer);
        res.status(201).json({ imageUrl: `/uploads/${safeFileName}` });
      } catch {
        res.status(500).json({ error: 'Image upload failed.' });
      }
    }
  );

  app.post(
    '/api/admin/products',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const validation = validateProductPayload(req.body ?? {});
      if (!validation.valid || !validation.data) {
        return res
          .status(400)
          .json({ error: validation.error ?? 'Invalid product payload.' });
      }
      try {
        const created = await createAdminProduct(validation.data);
        res.status(201).json({ product: created });
      } catch {
        res.status(500).json({ error: 'Unable to publish product.' });
      }
    }
  );

  app.patch(
    '/api/admin/products/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      try {
        const existing = await getProductById(id);
        if (!existing) {
          return res.status(404).json({ error: 'Product not found.' });
        }

        const merged = {
          sku: req.body?.sku ?? existing.sku,
          name: req.body?.name ?? existing.name,
          gender: req.body?.gender ?? existing.gender,
          categoryId:
            req.body?.categoryId !== undefined
              ? req.body.categoryId
              : existing.categoryId,
          category: req.body?.category ?? existing.category,
          description: req.body?.description ?? existing.description,
          fabricInfo: req.body?.fabricInfo ?? existing.fabricInfo,
          stitchingDetails:
            req.body?.stitchingDetails ?? existing.stitchingDetails,
          originalPriceInr:
            req.body?.originalPriceInr ?? existing.originalPriceInr,
          sellingPriceInr:
            req.body?.sellingPriceInr ?? existing.sellingPriceInr,
          sizes: req.body?.sizes ?? existing.sizes,
          colors: req.body?.colors ?? existing.colors,
          colorOptions: req.body?.colorOptions ?? existing.colorOptions,
          images: req.body?.images ?? existing.images,
          stockCount: req.body?.stockCount ?? existing.stockCount,
          isNewArrival: req.body?.isNewArrival ?? existing.isNewArrival,
          isBestSeller: req.body?.isBestSeller ?? existing.isBestSeller,
          isTrending: req.body?.isTrending ?? existing.isTrending,
          isTodaysOffer: req.body?.isTodaysOffer ?? existing.isTodaysOffer,
          isBestDeal: req.body?.isBestDeal ?? existing.isBestDeal,
          isSpecialDiscount:
            req.body?.isSpecialDiscount ?? existing.isSpecialDiscount,
          offerLabel: req.body?.offerLabel ?? existing.offerLabel,
          offerExpiresAt:
            req.body?.offerExpiresAt !== undefined
              ? req.body.offerExpiresAt
              : existing.offerExpiresAt,
          isActive: req.body?.isActive ?? existing.isActive,
          imageUrl: req.body?.imageUrl ?? existing.imageUrl,
        };

        const validation = validateProductPayload(merged);
        if (!validation.valid || !validation.data) {
          return res
            .status(400)
            .json({ error: validation.error ?? 'Invalid update payload.' });
        }

        const updated = await updateAdminProduct(id, validation.data);
        res.json({ product: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update product.' });
      }
    }
  );

  app.delete(
    '/api/admin/products/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      try {
        const deleted = await deleteAdminProduct(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Product not found.' });
        }
        res.json({ deletedId: deleted.id });
      } catch {
        res.status(500).json({ error: 'Unable to delete product.' });
      }
    }
  );

  // Category Management
  app.post(
    '/api/admin/categories',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const name =
        typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const gender =
        typeof req.body?.gender === 'string'
          ? req.body.gender.trim().toUpperCase()
          : '';
      const sortOrder = Number(req.body?.sortOrder ?? 50);

      if (name.length < 2) {
        return res
          .status(400)
          .json({ error: 'Category name must be at least 2 characters.' });
      }
      if (!isValidGender(gender)) {
        return res
          .status(400)
          .json({ error: 'Gender must be MEN, WOMEN, or UNISEX.' });
      }
      try {
        const created = await createCategory({
          name,
          gender,
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 50,
        });
        res.status(201).json({ category: created });
      } catch {
        res.status(500).json({ error: 'Unable to create category.' });
      }
    }
  );

  app.patch(
    '/api/admin/categories/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid category ID.' });
      }
      try {
        const payload: Parameters<typeof updateCategory>[1] = {};
        if (typeof req.body?.name === 'string' && req.body.name.trim()) {
          payload.name = req.body.name.trim();
        }
        if (typeof req.body?.gender === 'string') {
          const g = req.body.gender.trim().toUpperCase();
          if (isValidGender(g)) payload.gender = g;
        }
        if (req.body?.sortOrder !== undefined) {
          payload.sortOrder = Number(req.body.sortOrder);
        }
        if (req.body?.isActive !== undefined) {
          payload.isActive = Boolean(req.body.isActive);
        }
        const updated = await updateCategory(id, payload);
        if (!updated) {
          return res.status(404).json({ error: 'Category not found.' });
        }
        res.json({ category: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update category.' });
      }
    }
  );

  app.delete(
    '/api/admin/categories/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid category ID.' });
      }
      try {
        const deleted = await deleteCategory(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Category not found.' });
        }
        res.json({ deletedId: deleted.id });
      } catch {
        res.status(500).json({ error: 'Unable to delete category.' });
      }
    }
  );

  // Store Settings & Offers / Coupons
  app.patch(
    '/api/admin/settings',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const updated = await updateStoreSettings({
          ...(typeof req.body?.announcementText === 'string'
            ? { announcementText: req.body.announcementText.trim() }
            : {}),
          ...(req.body?.codEnabled !== undefined
            ? { codEnabled: Boolean(req.body.codEnabled) }
            : {}),
          ...(req.body?.freeShippingThresholdInr !== undefined
            ? {
                freeShippingThresholdInr: Math.max(
                  0,
                  Math.round(Number(req.body.freeShippingThresholdInr))
                ),
              }
            : {}),
          ...(req.body?.deliveryChargeInr !== undefined
            ? {
                deliveryChargeInr: Math.max(
                  0,
                  Math.round(Number(req.body.deliveryChargeInr))
                ),
              }
            : {}),
          ...(typeof req.body?.storePhone === 'string'
            ? { storePhone: req.body.storePhone.trim() }
            : {}),
          ...(typeof req.body?.whatsappNumber === 'string'
            ? { whatsappNumber: req.body.whatsappNumber.trim() }
            : {}),
          ...(typeof req.body?.storeHours === 'string'
            ? { storeHours: req.body.storeHours.trim() }
            : {}),
        });
        res.json({ settings: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update store settings.' });
      }
    }
  );

  app.post(
    '/api/admin/coupons',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const code =
        typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const discountPercent = Number(req.body?.discountPercent);
      const minOrderInr = Number(req.body?.minOrderInr ?? 0);
      const description =
        typeof req.body?.description === 'string'
          ? req.body.description.trim()
          : '';
      const expiresAt = req.body?.expiresAt
        ? new Date(String(req.body.expiresAt))
        : null;

      if (code.length < 3) {
        return res
          .status(400)
          .json({ error: 'Coupon code must be at least 3 characters.' });
      }
      if (!Number.isFinite(discountPercent) || discountPercent < 1 || discountPercent > 80) {
        return res
          .status(400)
          .json({ error: 'Coupon discount must be 1% to 80%.' });
      }

      try {
        const created = await createCoupon({
          code,
          discountPercent,
          minOrderInr,
          description,
          expiresAt:
            expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
        });
        res.status(201).json({ coupon: created });
      } catch {
        res.status(500).json({ error: 'Unable to create coupon (may already exist).' });
      }
    }
  );

  app.patch(
    '/api/admin/coupons/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid coupon ID.' });
      }
      try {
        const updated = await toggleCouponStatus(id, Boolean(req.body?.isActive));
        res.json({ coupon: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update coupon.' });
      }
    }
  );

  app.delete(
    '/api/admin/coupons/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid coupon ID.' });
      }
      try {
        await deleteCoupon(id);
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: 'Unable to delete coupon.' });
      }
    }
  );

  // Admin Orders & Offline Store POS
  app.get(
    '/api/admin/orders',
    requireAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const allOrders = await listAllAdminOrders();
        res.json({ orders: allOrders });
      } catch {
        res.status(500).json({ error: 'Unable to load orders.' });
      }
    }
  );

  app.patch(
    '/api/admin/orders/:id/status',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      const status =
        typeof req.body?.status === 'string' ? req.body.status.trim() : '';
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid order ID.' });
      }
      if (!isValidOrderStatus(status)) {
        return res.status(400).json({ error: 'Invalid order status.' });
      }
      try {
        const updated = await updateOrderStatusByAdmin(id, status);
        if (!updated) {
          return res.status(404).json({ error: 'Order not found.' });
        }
        res.json({ order: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update order status.' });
      }
    }
  );

  app.post(
    '/api/admin/offline-sale',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const customerName =
          typeof req.body?.customerName === 'string'
            ? req.body.customerName
            : 'Walk-In Customer';
        const phone =
          typeof req.body?.phone === 'string' ? req.body.phone : 'Store Counter';
        const paymentMethod =
          req.body?.paymentMethod === 'STORE_UPI' ? 'STORE_UPI' : 'STORE_CASH';
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        if (items.length === 0) {
          return res.status(400).json({ error: 'Add at least one item.' });
        }
        const order = await recordOfflineStoreSale({
          customerName,
          phone,
          paymentMethod,
          items,
        });
        res.status(201).json({ order });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith('ORDER_VALIDATION:')
        ) {
          return res
            .status(400)
            .json({ error: error.message.replace('ORDER_VALIDATION:', '') });
        }
        res.status(500).json({ error: 'Failed to record offline sale.' });
      }
    }
  );

  // =========================================================================
  // CUSTOMER AUTHENTICATION & ACCOUNT ROUTES
  // =========================================================================

  app.post(
    '/api/customer/auth/register',
    async (req: Request, res: Response) => {
      try {
        const fullName =
          typeof req.body?.fullName === 'string'
            ? req.body.fullName.trim()
            : '';
        const email =
          typeof req.body?.email === 'string'
            ? req.body.email.trim().toLowerCase()
            : '';
        const password =
          typeof req.body?.password === 'string' ? req.body.password : '';

        if (fullName.length < 2) {
          return res
            .status(400)
            .json({ error: 'Please enter your full name.' });
        }
        if (!validateEmailFormat(email)) {
          return res
            .status(400)
            .json({ error: 'Please enter a valid email address.' });
        }
        const passwordIssue = validatePasswordStrength(password);
        if (passwordIssue) {
          return res.status(400).json({ error: passwordIssue });
        }

        const existing = await getCustomerByEmail(email);
        if (existing) {
          return res
            .status(409)
            .json({ error: 'An account with this email already exists.' });
        }

        const { rawToken, tokenHash, expiresAt } =
          createEmailVerificationToken();
        const created = await createCustomerAccount({
          email,
          fullName,
          passwordHash: hashPassword(password),
          verificationTokenHash: tokenHash,
          verificationExpiresAt: expiresAt,
        });

        const token = signSessionToken({
          sub: created.id,
          email: created.email,
          fullName: created.fullName,
          role: 'customer',
        });

        res.status(201).json({
          token,
          customer: {
            id: created.id,
            email: created.email,
            fullName: created.fullName,
            phone: created.phone,
            savedAddresses: created.savedAddresses,
            emailVerified: created.emailVerified,
            role: 'customer',
          },
          verificationToken: rawToken,
        });
      } catch {
        res.status(500).json({ error: 'Registration failed.' });
      }
    }
  );

  app.post('/api/customer/auth/login', async (req: Request, res: Response) => {
    try {
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        return res
          .status(400)
          .json({ error: 'Email and password are required.' });
      }
      const customer = await getCustomerByEmail(email);
      if (
        !customer ||
        !customer.passwordHash ||
        !verifyPassword(password, customer.passwordHash)
      ) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const token = signSessionToken({
        sub: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        role: 'customer',
      });

      res.json({
        token,
        customer: {
          id: customer.id,
          email: customer.email,
          fullName: customer.fullName,
          phone: customer.phone,
          savedAddresses: customer.savedAddresses,
          emailVerified: customer.emailVerified,
          role: 'customer',
        },
      });
    } catch {
      res.status(500).json({ error: 'Sign in failed.' });
    }
  });

  app.post(
    '/api/customer/auth/firebase-google',
    async (req: Request, res: Response) => {
      try {
        const idToken =
          typeof req.body?.idToken === 'string' ? req.body.idToken : '';
        if (!idToken) {
          return res.status(400).json({ error: 'Missing Google ID token.' });
        }
        const decoded = await adminAuth.verifyIdToken(idToken);
        if (!decoded.email) {
          return res
            .status(400)
            .json({ error: 'Google account has no verified email.' });
        }
        const customer = await upsertGoogleCustomer({
          firebaseUid: decoded.uid,
          email: decoded.email,
          fullName: decoded.name || decoded.email.split('@')[0],
        });
        const token = signSessionToken({
          sub: customer.id,
          email: customer.email,
          fullName: customer.fullName,
          role: 'customer',
        });
        res.json({
          token,
          customer: {
            id: customer.id,
            email: customer.email,
            fullName: customer.fullName,
            phone: customer.phone,
            savedAddresses: customer.savedAddresses,
            emailVerified: customer.emailVerified,
            role: 'customer',
          },
        });
      } catch {
        res.status(401).json({ error: 'Google sign-in verification failed.' });
      }
    }
  );

  app.post(
    '/api/customer/auth/verify-email',
    async (req: Request, res: Response) => {
      try {
        const rawToken =
          typeof req.body?.token === 'string' ? req.body.token.trim() : '';
        if (!rawToken) {
          return res
            .status(400)
            .json({ error: 'Verification token is required.' });
        }
        const result = await verifyCustomerByTokenHash(
          hashVerificationToken(rawToken)
        );
        if (result.status !== 'verified') {
          return res
            .status(400)
            .json({ error: 'Invalid or expired verification token.' });
        }
        res.json({
          verified: true,
          customer: {
            id: result.customer.id,
            email: result.customer.email,
            fullName: result.customer.fullName,
            phone: result.customer.phone,
            savedAddresses: result.customer.savedAddresses,
            emailVerified: result.customer.emailVerified,
            role: 'customer',
          },
        });
      } catch {
        res.status(500).json({ error: 'Email verification failed.' });
      }
    }
  );

  app.post(
    '/api/customer/auth/resend-verification',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      try {
        const customer = await getCustomerById(req.customer!.sub);
        if (!customer) {
          return res.status(404).json({ error: 'Customer not found.' });
        }
        if (customer.emailVerified) {
          return res.json({ alreadyVerified: true });
        }
        const { rawToken, tokenHash, expiresAt } =
          createEmailVerificationToken();
        await updateCustomerVerificationToken(customer.id, tokenHash, expiresAt);
        res.json({ verificationToken: rawToken });
      } catch {
        res.status(500).json({ error: 'Unable to resend verification.' });
      }
    }
  );

  app.patch(
    '/api/customer/profile',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      try {
        const updated = await updateCustomerProfile(req.customer!.sub, {
          ...(typeof req.body?.fullName === 'string'
            ? { fullName: req.body.fullName }
            : {}),
          ...(typeof req.body?.phone === 'string'
            ? { phone: req.body.phone }
            : {}),
          ...(Array.isArray(req.body?.savedAddresses)
            ? { savedAddresses: req.body.savedAddresses }
            : {}),
        });
        if (!updated) {
          return res.status(404).json({ error: 'Customer not found.' });
        }
        res.json({
          customer: {
            id: updated.id,
            email: updated.email,
            fullName: updated.fullName,
            phone: updated.phone,
            savedAddresses: updated.savedAddresses,
            emailVerified: updated.emailVerified,
            role: 'customer',
          },
        });
      } catch {
        res.status(500).json({ error: 'Unable to update profile.' });
      }
    }
  );

  // Wishlist
  app.get(
    '/api/customer/wishlist',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      try {
        const items = await getCustomerWishlist(req.customer!.sub);
        res.json({ items });
      } catch {
        res.status(500).json({ error: 'Unable to load wishlist.' });
      }
    }
  );

  app.post(
    '/api/customer/wishlist/:productId',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      try {
        await addCustomerWishlistItem(req.customer!.sub, productId);
        const items = await getCustomerWishlist(req.customer!.sub);
        res.status(201).json({ items });
      } catch {
        res.status(500).json({ error: 'Unable to update wishlist.' });
      }
    }
  );

  app.delete(
    '/api/customer/wishlist/:productId',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      try {
        await removeCustomerWishlistItem(req.customer!.sub, productId);
        const items = await getCustomerWishlist(req.customer!.sub);
        res.json({ items });
      } catch {
        res.status(500).json({ error: 'Unable to update wishlist.' });
      }
    }
  );

  // Customer Orders & Return/Exchange
  app.get(
    '/api/customer/orders',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      try {
        const customerOrders = await getCustomerOrders(req.customer!.sub);
        res.json({ orders: customerOrders });
      } catch {
        res.status(500).json({ error: 'Unable to load orders.' });
      }
    }
  );

  app.get(
    '/api/customer/orders/:id',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid order ID.' });
      }
      try {
        const order = await getCustomerOrderById(req.customer!.sub, id);
        if (!order) {
          return res.status(404).json({ error: 'Order not found.' });
        }
        res.json({ order });
      } catch {
        res.status(500).json({ error: 'Unable to load order.' });
      }
    }
  );

  app.post(
    '/api/customer/orders',
    requireVerifiedCustomer,
    async (req: CustomerRequest, res: Response) => {
      try {
        const shippingAddress =
          typeof req.body?.shippingAddress === 'string'
            ? req.body.shippingAddress.trim()
            : '';
        const shippingCity =
          typeof req.body?.shippingCity === 'string'
            ? req.body.shippingCity.trim()
            : '';
        const shippingPostalCode =
          typeof req.body?.shippingPostalCode === 'string'
            ? req.body.shippingPostalCode.trim()
            : '';
        const phone =
          typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
        const paymentMethodRaw =
          typeof req.body?.paymentMethod === 'string'
            ? req.body.paymentMethod.trim().toUpperCase()
            : 'UPI';
        const paymentMethod = (PAYMENT_METHODS as readonly string[]).includes(
          paymentMethodRaw
        )
          ? (paymentMethodRaw as 'UPI' | 'RAZORPAY' | 'COD')
          : 'UPI';
        const paymentRef =
          typeof req.body?.paymentRef === 'string'
            ? req.body.paymentRef.trim()
            : '';
        const couponCode =
          typeof req.body?.couponCode === 'string'
            ? req.body.couponCode.trim()
            : '';
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

        if (
          shippingAddress.length < 5 ||
          shippingCity.length < 2 ||
          shippingPostalCode.length < 4 ||
          phone.length < 8
        ) {
          return res.status(400).json({
            error:
              'Complete delivery address, city, PIN code, and phone number are required.',
          });
        }
        if (rawItems.length === 0) {
          return res.status(400).json({ error: 'Your cart is empty.' });
        }

        const parsedItems = rawItems.map((item: Record<string, unknown>) => ({
          productId: Number(item?.productId),
          selectedSize: String(item?.selectedSize || '').trim(),
          selectedColor: String(item?.selectedColor || '').trim(),
          quantity: Number(item?.quantity),
        }));

        for (const item of parsedItems) {
          if (
            !Number.isInteger(item.productId) ||
            item.productId <= 0 ||
            !Number.isInteger(item.quantity) ||
            item.quantity <= 0 ||
            !item.selectedSize ||
            !item.selectedColor
          ) {
            return res
              .status(400)
              .json({ error: 'Invalid item in shopping cart.' });
          }
        }

        const order = await createCustomerOrder({
          customerId: req.customer!.sub,
          customerEmail: req.customer!.email,
          customerName: req.customer!.fullName,
          shippingAddress,
          shippingCity,
          shippingPostalCode,
          phone,
          paymentMethod,
          paymentRef,
          couponCode,
          items: parsedItems,
        });

        res.status(201).json({ order });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith('ORDER_VALIDATION:')
        ) {
          return res
            .status(400)
            .json({ error: error.message.replace('ORDER_VALIDATION:', '') });
        }
        res.status(500).json({ error: 'Order placement failed.' });
      }
    }
  );

  app.post(
    '/api/customer/orders/:id/return-exchange',
    requireCustomer,
    async (req: CustomerRequest, res: Response) => {
      const orderId = Number(req.params.id);
      const type =
        req.body?.type === 'Exchange Requested'
          ? 'Exchange Requested'
          : 'Return Requested';
      const reason =
        typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ error: 'Invalid order ID.' });
      }
      if (reason.length < 5) {
        return res
          .status(400)
          .json({ error: 'Please provide a reason for return or exchange.' });
      }

      try {
        const updated = await requestCustomerReturnOrExchange({
          customerId: req.customer!.sub,
          orderId,
          type,
          reason,
        });
        if (!updated) {
          return res.status(404).json({ error: 'Order not found.' });
        }
        res.json({ order: updated });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith('ORDER_VALIDATION:')
        ) {
          return res
            .status(400)
            .json({ error: error.message.replace('ORDER_VALIDATION:', '') });
        }
        res.status(500).json({ error: 'Unable to submit request.' });
      }
    }
  );

  // =========================================================================
  // VITE / STATIC SERVING
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Affordable Wear server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
