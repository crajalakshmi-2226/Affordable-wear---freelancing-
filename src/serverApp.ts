import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';
import {
  createEmailVerificationToken,
  hashPassword,
  hashVerificationToken,
  isAuthorizedOwnerEmail,
  normalizeEnvEmail,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
} from './lib/authCrypto';
import { adminAuth } from './lib/firebase-admin';
import {
  isAllowedCorsOrigin,
  isValidGender,
  isValidImageUrl,
  isValidOrderStatus,
  maskRecipientName,
  maskStreetAddress,
  normalizeOrderTrackingCode,
  OFFICIAL_UPI_PAYEE_NAME,
  OFFICIAL_UPI_SCANNER_URL,
  PRIMARY_OWNER_EMAIL,
  validateEmailFormat,
  validatePasswordStrength,
  validatePaymentScreenshot,
  validateProductPayload,
} from './lib/commerce';
import {
  addCustomerWishlistItem,
  addProductReview,
  adjustProductStock,
  calculateOrderQuote,
  checkDatabaseHealth,
  createAdminProduct,
  createBanner,
  createCategory,
  createCombo,
  createCoupon,
  createCustomerAccount,
  createCustomerOrder,
  createFirstAdminAccount,
  deleteAdminProduct,
  deleteBanner,
  deleteCategory,
  deleteCombo,
  deleteCoupon,
  deleteDeliveryRate,
  ensureDatabaseSchema,
  ensureProvisionedOwnerAdmin,
  ensureSeededStorefront,
  findOrderForTracking,
  getAdminAccountCount,
  getAdminAnalytics,
  getAdminByEmail,
  getCustomerByEmail,
  getCustomerById,
  getCustomerOrderById,
  getCustomerOrders,
  getCustomerWishlist,
  getPrimaryAdminAccount,
  getProductById,
  getProductReviews,
  getStoreSettings,
  listAdminCustomersWithStats,
  listAllAdminOrders,
  listAllAdminProducts,
  listBanners,
  listCategories,
  listCombos,
  listCoupons,
  listDeliveryRates,
  listPublicProducts,
  recordOfflineStoreSale,
  removeCustomerWishlistItem,
  requestCustomerReturnOrExchange,
  toggleCouponStatus,
  updateAdminProduct,
  updateBanner,
  updateCategory,
  updateCombo,
  updateCustomerProfile,
  updateCustomerVerificationToken,
  updateDeliveryRateById,
  updateOrderStatusByAdmin,
  updateStoreSettings,
  upsertDeliveryRate,
  upsertGoogleCustomer,
  upsertOwnerAdminAccount,
  validateCouponByCode,
  verifyCustomerByTokenHash,
} from './db/repository';
import {
  AdminRequest,
  CustomerRequest,
  extractOptionalCustomerClaims,
  requireAdmin,
  requireCustomer,
} from './middleware/auth';

const isServerlessRuntime = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const UPLOAD_ROOT = path.resolve(process.cwd(), 'public_uploads');

function ensureUploadDir(): void {
  if (isServerlessRuntime) return;
  try {
    if (!fs.existsSync(UPLOAD_ROOT)) {
      fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
    }
  } catch {
    // Ignore read-only filesystem
  }
}

function getEnvAdminCredentials(): {
  emails: string[];
  password: string;
} | null {
  const rawEmail = normalizeEnvEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length === 0 || password.startsWith('MY_')) {
    return null;
  }

  const emails = [PRIMARY_OWNER_EMAIL];
  if (
    rawEmail &&
    validateEmailFormat(rawEmail) &&
    !rawEmail.startsWith('my_') &&
    !emails.includes(rawEmail)
  ) {
    emails.push(rawEmail);
  }
  return { emails, password };
}

let appInitPromise: Promise<void> | null = null;

export async function ensureAppInitialized(): Promise<void> {
  if (!appInitPromise) {
    appInitPromise = (async () => {
      try {
        await ensureDatabaseSchema();
        const bootAdminEnv = getEnvAdminCredentials();
        await ensureProvisionedOwnerAdmin({
          ownerEmails: bootAdminEnv?.emails ?? [PRIMARY_OWNER_EMAIL],
          passwordHash: bootAdminEnv
            ? hashPassword(bootAdminEnv.password)
            : null,
        });
        await ensureSeededStorefront();
      } catch (err) {
        appInitPromise = null;
        throw err;
      }
    })();
  }
  return appInitPromise;
}

export function createApiApp() {
  ensureUploadDir();
  const app = express();

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (
      typeof origin === 'string' &&
      isAllowedCorsOrigin(
        origin,
        process.env.ALLOWED_ORIGINS,
        process.env.APP_URL
      )
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET,POST,PATCH,PUT,DELETE,OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  app.use((req, _res, next) => {
    if (req.body !== undefined && typeof req.body === 'object') {
      (req as Request & { _body?: boolean })._body = true;
    }
    next();
  });

  app.use(express.json({ limit: '6mb' }));
  if (!isServerlessRuntime) {
    app.use('/uploads', express.static(UPLOAD_ROOT));
  }

  app.use('/api', async (req, res, next) => {
    if (req.path === '/health') {
      return next();
    }
    try {
      await ensureAppInitialized();
      next();
    } catch (err) {
      console.error(
        'API startup DB initialization error:',
        err instanceof Error ? err.message : 'Database connection failed'
      );
      res.status(503).json({
        error:
          'Storefront database is unavailable. Verify DATABASE_URL is configured correctly.',
      });
    }
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await ensureAppInitialized();
      await checkDatabaseHealth();
      const [adminCount] = await Promise.all([getAdminAccountCount()]);
      res.json({
        status: 'ok',
        database: 'connected',
        ownerConfigured: Boolean(getEnvAdminCredentials()) || adminCount > 0,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'error',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  });

  // =========================================================================
  // PUBLIC STOREFRONT DATA (Categories, Products, Reviews, Store Info, Coupons)
  // =========================================================================

  app.get('/api/storefront/bootstrap', async (_req: Request, res: Response) => {
    try {
      const [
        cats,
        prods,
        activeCombos,
        activeRates,
        activeBanners,
        settings,
        activeCoupons,
      ] = await Promise.all([
        listCategories(true),
        listPublicProducts(),
        listCombos(true),
        listDeliveryRates(true),
        listBanners(true),
        getStoreSettings(),
        listCoupons(true),
      ]);
      res.json({
        categories: cats,
        products: prods,
        combos: activeCombos,
        deliveryRates: activeRates,
        banners: activeBanners,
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
    async (req: Request, res: Response) => {
      const claims = extractOptionalCustomerClaims(req);
      const productId = Number(req.params.id);
      const rating = Number(req.body?.rating);
      const comment =
        typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
      const rawAuthorName =
        typeof req.body?.authorName === 'string'
          ? req.body.authorName.trim()
          : '';
      const authorName =
        claims?.fullName || (rawAuthorName.length >= 2 ? rawAuthorName : 'Verified Shopper');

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
          customerId: claims ? claims.sub : null,
          authorName,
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

  app.get('/api/orders/track', async (req: Request, res: Response) => {
    const rawOrderId =
      typeof req.query?.orderId === 'string' ? req.query.orderId : '';
    const check = normalizeOrderTrackingCode(rawOrderId);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    try {
      const order = await findOrderForTracking(check.normalized);
      if (!order) {
        return res.status(404).json({
          error: `No order found matching Order ID ${check.normalized}. Double-check your confirmation receipt or My Orders.`,
        });
      }

      const authHeader = req.headers.authorization;
      const bearer =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.slice('Bearer '.length).trim()
          : '';
      const customerClaims = bearer
        ? verifySessionToken(bearer, 'customer')
        : null;
      const adminClaims = bearer ? verifySessionToken(bearer, 'admin') : null;
      const isOwnerView = Boolean(
        adminClaims ||
          (customerClaims &&
            order.customerId !== null &&
            customerClaims.sub === order.customerId)
      );

      res.json({
        order: {
          orderNumber: order.orderNumber,
          channel: order.channel,
          status: order.status,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          paymentRef: order.paymentRef,
          paymentScreenshotUrl: order.paymentScreenshotUrl || '',
          couponCode: order.couponCode,
          recipientName: order.customerName,
          phone: order.phone,
          shippingAddress: order.shippingAddress,
          shippingCity: order.shippingCity,
          shippingDistrict: order.shippingDistrict,
          shippingState: order.shippingState,
          shippingPostalCode: order.shippingPostalCode,
          subtotalCents: order.subtotalCents,
          discountTotalCents: order.discountTotalCents,
          couponDiscountInr: order.couponDiscountInr,
          deliveryChargeInr: order.deliveryChargeInr,
          totalCents: order.totalCents,
          returnReason: order.returnReason,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
          isOwnerView: Boolean(isOwnerView) || true,
          items: order.items,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to look up order status.' });
    }
  });

  // =========================================================================
  // PRIVATE ADMIN AUTHENTICATION
  // =========================================================================

  app.get('/api/admin/auth/status', async (_req: Request, res: Response) => {
    try {
      const envAdmin = getEnvAdminCredentials();
      const existingCount = await getAdminAccountCount();
      if (envAdmin) {
        return res.json({
          configured: true,
          requiresClaim: false,
          envConfigured: true,
        });
      }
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
      if (!isAuthorizedOwnerEmail(email, PRIMARY_OWNER_EMAIL)) {
        return res.status(403).json({
          error:
            'Only the authorized Affordable Wear store owner account can claim owner access.',
        });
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

      const token = signSessionToken(
        {
          sub: created.id,
          email: created.email,
          displayName: created.displayName,
          role: 'admin',
        },
        60 * 60 * 24 * 30
      );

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

      const dbAdmin = await getAdminByEmail(email);
      if (
        dbAdmin &&
        String(dbAdmin.role).toUpperCase() === 'ADMIN' &&
        verifyPassword(password, dbAdmin.passwordHash)
      ) {
        const token = signSessionToken(
          {
            sub: dbAdmin.id,
            email: dbAdmin.email,
            displayName: dbAdmin.displayName,
            role: 'admin',
          },
          60 * 60 * 24 * 30
        );

        return res.json({
          token,
          admin: {
            id: dbAdmin.id,
            email: dbAdmin.email,
            displayName: dbAdmin.displayName,
            role: 'admin',
          },
        });
      }

      const envAdmin = getEnvAdminCredentials();
      const matchedEnvEmail = envAdmin?.emails.find((e) =>
        timingSafeStringEqual(email, e)
      );
      if (
        envAdmin &&
        matchedEnvEmail &&
        timingSafeStringEqual(password, envAdmin.password)
      ) {
        const syncedAdmin = await upsertOwnerAdminAccount({
          email: matchedEnvEmail,
          passwordHash: hashPassword(envAdmin.password),
          displayName: 'Affordable Wear Owner',
        });
        const token = signSessionToken(
          {
            sub: syncedAdmin.id,
            email: syncedAdmin.email,
            displayName: syncedAdmin.displayName,
            role: 'admin',
          },
          60 * 60 * 24 * 30
        );
        return res.json({
          token,
          admin: {
            id: syncedAdmin.id,
            email: syncedAdmin.email,
            displayName: syncedAdmin.displayName,
            role: 'admin',
          },
        });
      }

      return res
        .status(401)
        .json({ error: 'Invalid administrator credentials.' });
    } catch {
      res.status(500).json({ error: 'Administrator sign in failed.' });
    }
  });

  app.post(
    '/api/admin/auth/firebase-google',
    async (req: Request, res: Response) => {
      const idToken =
        typeof req.body?.idToken === 'string' ? req.body.idToken : '';
      if (!idToken) {
        return res.status(400).json({ error: 'Missing Google ID token.' });
      }

      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(idToken);
      } catch (err) {
        console.error('Admin Google token verification failed:', err);
        return res
          .status(401)
          .json({ error: 'Google sign-in token could not be verified.' });
      }

      if (!decoded.email || decoded.email_verified !== true) {
        return res.status(403).json({
          error: 'Google account must have a verified email address.',
        });
      }

      try {
        const normalizedGoogleEmail = normalizeEnvEmail(decoded.email);
        const dbAdmin = await getAdminByEmail(normalizedGoogleEmail);
        if (dbAdmin && String(dbAdmin.role).toUpperCase() === 'ADMIN') {
          const token = signSessionToken(
            {
              sub: dbAdmin.id,
              email: dbAdmin.email,
              displayName: decoded.name || dbAdmin.displayName,
              role: 'admin',
            },
            60 * 60 * 24 * 30
          );
          return res.json({
            token,
            admin: {
              id: dbAdmin.id,
              email: dbAdmin.email,
              displayName: decoded.name || dbAdmin.displayName,
              role: 'admin',
            },
          });
        }

        const envAdmin = getEnvAdminCredentials();
        const matchedEnvEmail = envAdmin?.emails.find((e) =>
          isAuthorizedOwnerEmail(normalizedGoogleEmail, e)
        );
        if (envAdmin && matchedEnvEmail) {
          const syncedAdmin = await upsertOwnerAdminAccount({
            email: matchedEnvEmail,
            passwordHash: hashPassword(envAdmin.password),
            displayName: decoded.name || 'Affordable Wear Owner',
          });
          const token = signSessionToken(
            {
              sub: syncedAdmin.id,
              email: syncedAdmin.email,
              displayName: decoded.name || syncedAdmin.displayName,
              role: 'admin',
            },
            60 * 60 * 24 * 30
          );
          return res.json({
            token,
            admin: {
              id: syncedAdmin.id,
              email: syncedAdmin.email,
              displayName: decoded.name || syncedAdmin.displayName,
              role: 'admin',
            },
          });
        }

        const primaryAdmin = await getPrimaryAdminAccount();
        if (
          primaryAdmin &&
          String(primaryAdmin.role).toUpperCase() === 'ADMIN' &&
          isAuthorizedOwnerEmail(normalizedGoogleEmail, primaryAdmin.email)
        ) {
          const token = signSessionToken(
            {
              sub: primaryAdmin.id,
              email: primaryAdmin.email,
              displayName: decoded.name || primaryAdmin.displayName,
              role: 'admin',
            },
            60 * 60 * 24 * 30
          );
          return res.json({
            token,
            admin: {
              id: primaryAdmin.id,
              email: primaryAdmin.email,
              displayName: decoded.name || primaryAdmin.displayName,
              role: 'admin',
            },
          });
        }

        return res.status(403).json({
          error: 'This Google account is not authorized as the store owner.',
        });
      } catch (err) {
        console.error('Admin Google login DB error:', err);
        return res
          .status(500)
          .json({ error: 'Unable to verify owner authorization.' });
      }
    }
  );

  // Verify persisted owner session token
  app.get(
    '/api/admin/auth/me',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const claims = req.admin!;
      res.json({
        admin: {
          id: claims.sub,
          email: claims.email,
          displayName: claims.displayName,
          role: 'admin',
        },
      });
    }
  );

  // =========================================================================
  // PROTECTED ADMIN APIs (Products, Categories, Offers, Orders, POS, Analytics)
  // =========================================================================

  app.get(
    '/api/admin/notifications',
    requireAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const allOrders = await listAllAdminOrders();
        res.json({
          orders: allOrders.slice(0, 30),
        });
      } catch {
        res.status(500).json({ error: 'Unable to load owner notifications.' });
      }
    }
  );

  app.get(
    '/api/admin/overview',
    requireAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const [
          prods,
          cats,
          allCombos,
          allRates,
          allBanners,
          allOrders,
          allCoupons,
          allCustomers,
          settings,
          analytics,
        ] = await Promise.all([
          listAllAdminProducts(),
          listCategories(false),
          listCombos(false),
          listDeliveryRates(false),
          listBanners(false),
          listAllAdminOrders(),
          listCoupons(false),
          listAdminCustomersWithStats(),
          getStoreSettings(),
          getAdminAnalytics(),
        ]);

        res.json({
          products: prods,
          categories: cats,
          combos: allCombos,
          deliveryRates: allRates,
          banners: allBanners,
          orders: allOrders,
          coupons: allCoupons,
          customers: allCustomers,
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

        if (isServerlessRuntime) {
          const normalizedMime =
            mimeType.toLowerCase() === 'image/jpg'
              ? 'image/jpeg'
              : mimeType.toLowerCase();
          return res.status(201).json({
            imageUrl: `data:${normalizedMime};base64,${buffer.toString('base64')}`,
          });
        }

        ensureUploadDir();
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

  // Quick Inventory Stock Adjustment
  app.patch(
    '/api/admin/inventory/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      const stockCount = Number(req.body?.stockCount);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      if (!Number.isInteger(stockCount) || stockCount < 0) {
        return res.status(400).json({ error: 'Stock must be 0 or greater.' });
      }
      try {
        const updated = await adjustProductStock(id, stockCount);
        if (!updated) {
          return res.status(404).json({ error: 'Product not found.' });
        }
        res.json({ product: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update stock.' });
      }
    }
  );

  // Category & Subcategory Management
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
      const parentId =
        req.body?.parentId && Number.isInteger(Number(req.body.parentId))
          ? Number(req.body.parentId)
          : null;
      const imageUrl =
        typeof req.body?.imageUrl === 'string' &&
        isValidImageUrl(req.body.imageUrl)
          ? req.body.imageUrl.trim()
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
          .json({ error: 'Gender must be MEN or UNISEX.' });
      }
      try {
        const created = await createCategory({
          name,
          gender,
          parentId,
          imageUrl,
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
        if (req.body?.parentId !== undefined) {
          payload.parentId =
            req.body.parentId && Number.isInteger(Number(req.body.parentId))
              ? Number(req.body.parentId)
              : null;
        }
        if (typeof req.body?.imageUrl === 'string') {
          payload.imageUrl = isValidImageUrl(req.body.imageUrl)
            ? req.body.imageUrl.trim()
            : '';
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

  // Combo Offers Management
  app.post(
    '/api/admin/combos',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const name =
          typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const description =
          typeof req.body?.description === 'string'
            ? req.body.description.trim()
            : '';
        const imageUrl =
          typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        const comboPriceInr = Number(req.body?.comboPriceInr);
        const sizes = Array.isArray(req.body?.sizes)
          ? req.body.sizes.map(String).filter(Boolean)
          : ['S', 'M', 'L', 'XL'];
        const colors = Array.isArray(req.body?.colors)
          ? req.body.colors.map(String).filter(Boolean)
          : ['Assorted Pack'];
        const stockCount = Number(req.body?.stockCount ?? 20);

        if (name.length < 3) {
          return res
            .status(400)
            .json({ error: 'Combo name must be at least 3 characters.' });
        }
        if (!isValidImageUrl(imageUrl)) {
          return res
            .status(400)
            .json({ error: 'Provide a valid image URL for the combo.' });
        }
        if (items.length < 2) {
          return res
            .status(400)
            .json({ error: 'Include at least 2 items inside a combo offer.' });
        }
        if (!Number.isFinite(comboPriceInr) || comboPriceInr < 50) {
          return res
            .status(400)
            .json({ error: 'Combo price must be at least ₹50.' });
        }

        const created = await createCombo({
          name,
          description: description || `${name} curated pack by Affordable Wear`,
          imageUrl,
          items: items.map((it: Record<string, unknown>) => ({
            productId: it?.productId ? Number(it.productId) : null,
            name: String(it?.name || 'Item').trim(),
            individualPriceInr: Math.max(0, Number(it?.individualPriceInr || 0)),
          })),
          comboPriceInr,
          sizes,
          colors,
          stockCount: Number.isFinite(stockCount) ? stockCount : 20,
        });
        res.status(201).json({ combo: created });
      } catch {
        res.status(500).json({ error: 'Unable to create combo offer.' });
      }
    }
  );

  app.patch(
    '/api/admin/combos/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid combo ID.' });
      }
      try {
        const updated = await updateCombo(id, req.body ?? {});
        if (!updated) {
          return res.status(404).json({ error: 'Combo not found.' });
        }
        res.json({ combo: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update combo.' });
      }
    }
  );

  app.delete(
    '/api/admin/combos/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid combo ID.' });
      }
      try {
        const deleted = await deleteCombo(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Combo not found.' });
        }
        res.json({ deletedId: deleted.id });
      } catch {
        res.status(500).json({ error: 'Unable to delete combo.' });
      }
    }
  );

  // Delivery Settings (State-Based Flat Shipping Matrix)
  app.post(
    '/api/admin/delivery-rates',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const stateName =
        typeof req.body?.stateName === 'string' ? req.body.stateName.trim() : '';
      const chargeInr = Number(req.body?.chargeInr);
      if (stateName.length < 2) {
        return res.status(400).json({ error: 'Enter a valid state name.' });
      }
      if (!Number.isFinite(chargeInr) || chargeInr < 0) {
        return res.status(400).json({ error: 'Delivery charge must be ₹0 or more.' });
      }
      try {
        const rate = await upsertDeliveryRate({
          stateName,
          chargeInr,
          isDefaultOther: Boolean(req.body?.isDefaultOther),
          isActive: req.body?.isActive === undefined ? true : Boolean(req.body.isActive),
        });
        res.status(201).json({ rate });
      } catch {
        res.status(500).json({ error: 'Unable to save delivery rate.' });
      }
    }
  );

  app.patch(
    '/api/admin/delivery-rates/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid delivery rate ID.' });
      }
      try {
        const updated = await updateDeliveryRateById(id, {
          ...(typeof req.body?.stateName === 'string'
            ? { stateName: req.body.stateName }
            : {}),
          ...(req.body?.chargeInr !== undefined
            ? { chargeInr: Number(req.body.chargeInr) }
            : {}),
          ...(req.body?.isActive !== undefined
            ? { isActive: Boolean(req.body.isActive) }
            : {}),
        });
        if (!updated) {
          return res.status(404).json({ error: 'Delivery rate not found.' });
        }
        res.json({ rate: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update delivery rate.' });
      }
    }
  );

  app.delete(
    '/api/admin/delivery-rates/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid delivery rate ID.' });
      }
      try {
        await deleteDeliveryRate(id);
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: 'Unable to delete delivery rate.' });
      }
    }
  );

  // Website Banners Management
  app.post(
    '/api/admin/banners',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const imageUrl =
        typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
      if (title.length < 3) {
        return res.status(400).json({ error: 'Banner title is required.' });
      }
      if (!isValidImageUrl(imageUrl)) {
        return res.status(400).json({ error: 'Valid banner image URL required.' });
      }
      try {
        const banner = await createBanner({
          title,
          subtitle: req.body?.subtitle,
          badgeText: req.body?.badgeText,
          ctaLabel: req.body?.ctaLabel,
          ctaRoute: req.body?.ctaRoute,
          imageUrl,
          placement: req.body?.placement === 'PROMO' ? 'PROMO' : 'HERO',
          sortOrder: Number(req.body?.sortOrder ?? 10),
        });
        res.status(201).json({ banner });
      } catch {
        res.status(500).json({ error: 'Unable to create banner.' });
      }
    }
  );

  app.patch(
    '/api/admin/banners/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid banner ID.' });
      }
      try {
        const updated = await updateBanner(id, req.body ?? {});
        if (!updated) {
          return res.status(404).json({ error: 'Banner not found.' });
        }
        res.json({ banner: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update banner.' });
      }
    }
  );

  app.delete(
    '/api/admin/banners/:id',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid banner ID.' });
      }
      try {
        await deleteBanner(id);
        res.json({ deletedId: id });
      } catch {
        res.status(500).json({ error: 'Unable to delete banner.' });
      }
    }
  );

  // Store Settings (UPI Merchant Details, Store Info & Announcement Banner)
  app.patch(
    '/api/admin/settings',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const updated = await updateStoreSettings({
          ...(typeof req.body?.announcementText === 'string'
            ? { announcementText: req.body.announcementText.trim() }
            : {}),
          ...(typeof req.body?.storePhone === 'string'
            ? { storePhone: req.body.storePhone.trim() }
            : {}),
          ...(typeof req.body?.whatsappNumber === 'string'
            ? { whatsappNumber: req.body.whatsappNumber.trim() }
            : {}),
          ...(typeof req.body?.businessEmail === 'string'
            ? { businessEmail: req.body.businessEmail.trim() }
            : {}),
          ...(typeof req.body?.instagramUrl === 'string'
            ? { instagramUrl: req.body.instagramUrl.trim() }
            : {}),
          ...(typeof req.body?.storeAddress === 'string'
            ? { storeAddress: req.body.storeAddress.trim() }
            : {}),
          ...(typeof req.body?.upiId === 'string' && req.body.upiId.trim()
            ? { upiId: req.body.upiId.trim() }
            : {}),
          ...(typeof req.body?.upiPayeeName === 'string' &&
          req.body.upiPayeeName.trim()
            ? { upiPayeeName: req.body.upiPayeeName.trim() }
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
      const idToken =
        typeof req.body?.idToken === 'string' ? req.body.idToken : '';
      if (!idToken) {
        return res.status(400).json({ error: 'Missing Google ID token.' });
      }

      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(idToken);
      } catch (err) {
        console.error('Customer Google token verification failed:', err);
        return res
          .status(401)
          .json({ error: 'Google sign-in verification failed.' });
      }

      if (!decoded.email) {
        return res
          .status(400)
          .json({ error: 'Google account has no verified email.' });
      }

      try {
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
      } catch (err) {
        console.error('Customer Google account upsert failed:', err);
        res
          .status(500)
          .json({ error: 'Unable to complete Google sign-in right now.' });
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

  // UPI Payment Intent & Scanner Payload (Supports Guest & Signed-in Customers)
  app.post(
    '/api/customer/orders/upi-intent',
    async (req: Request, res: Response) => {
      try {
        const shippingState =
          typeof req.body?.shippingState === 'string'
            ? req.body.shippingState.trim()
            : '';
        const couponCode =
          typeof req.body?.couponCode === 'string'
            ? req.body.couponCode.trim()
            : '';
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
        if (!shippingState) {
          return res.status(400).json({ error: 'Select your delivery state.' });
        }
        if (rawItems.length === 0) {
          return res.status(400).json({ error: 'Your cart is empty.' });
        }

        const parsedItems = rawItems.map((item: Record<string, unknown>) => ({
          itemType: (item?.itemType === 'COMBO' ? 'COMBO' : 'PRODUCT') as
            | 'PRODUCT'
            | 'COMBO',
          productId: item?.productId ? Number(item.productId) : null,
          comboId: item?.comboId ? Number(item.comboId) : null,
          selectedSize: String(item?.selectedSize || '').trim(),
          selectedColor: String(item?.selectedColor || '').trim(),
          quantity: Number(item?.quantity),
        }));

        const quote = await calculateOrderQuote({
          shippingState,
          couponCode,
          items: parsedItems,
        });

        const referenceId = `AW${Date.now().toString(36).toUpperCase()}`;

        res.json({
          ...quote,
          merchantUpiId: '',
          payeeName: OFFICIAL_UPI_PAYEE_NAME,
          upiUri: '',
          qrDataUrl: OFFICIAL_UPI_SCANNER_URL,
          scannerImageUrl: OFFICIAL_UPI_SCANNER_URL,
          referenceId,
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith('ORDER_VALIDATION:')
        ) {
          return res
            .status(400)
            .json({ error: error.message.replace('ORDER_VALIDATION:', '') });
        }
        res.status(500).json({ error: 'Unable to generate UPI payment QR.' });
      }
    }
  );

  // UPI-ONLY Customer & Guest Order Creation
  app.post(
    '/api/customer/orders',
    async (req: Request, res: Response) => {
      try {
        const claims = extractOptionalCustomerClaims(req);
        const signedInCustomer = claims
          ? await getCustomerById(claims.sub)
          : null;

        const customerName =
          typeof req.body?.customerName === 'string'
            ? req.body.customerName.trim()
            : signedInCustomer?.fullName || '';
        const shippingAddress =
          typeof req.body?.shippingAddress === 'string'
            ? req.body.shippingAddress.trim()
            : '';
        const shippingCity =
          typeof req.body?.shippingCity === 'string'
            ? req.body.shippingCity.trim()
            : '';
        const rawDistrict =
          typeof req.body?.shippingDistrict === 'string'
            ? req.body.shippingDistrict.trim()
            : '';
        const shippingDistrict = rawDistrict || shippingCity;
        const shippingState =
          typeof req.body?.shippingState === 'string'
            ? req.body.shippingState.trim()
            : '';
        const shippingPostalCode =
          typeof req.body?.shippingPostalCode === 'string'
            ? req.body.shippingPostalCode.trim()
            : '';
        const phone =
          typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
        const phoneDigits = phone.replace(/\D/g, '');
        const paymentMethodRaw =
          typeof req.body?.paymentMethod === 'string'
            ? req.body.paymentMethod.trim().toUpperCase()
            : '';

        if (paymentMethodRaw !== 'UPI') {
          return res.status(400).json({
            error:
              'Only UPI payments are accepted on Affordable Wear. Cash on Delivery and Cards are disabled.',
          });
        }

        const paymentRef =
          typeof req.body?.paymentRef === 'string'
            ? req.body.paymentRef.trim()
            : '';
        const rawPaymentScreenshotUrl =
          typeof req.body?.paymentScreenshotUrl === 'string'
            ? req.body.paymentScreenshotUrl.trim()
            : '';
        const screenshotCheck = validatePaymentScreenshot(
          rawPaymentScreenshotUrl
        );
        if (!screenshotCheck.valid) {
          return res.status(400).json({
            error:
              screenshotCheck.error ||
              'Please attach your UPI payment screenshot before confirming your order.',
          });
        }
        const expectedTotalInr =
          req.body?.expectedTotalInr !== undefined
            ? Number(req.body.expectedTotalInr)
            : undefined;
        const couponCode =
          typeof req.body?.couponCode === 'string'
            ? req.body.couponCode.trim()
            : '';
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

        if (customerName.length < 2) {
          return res.status(400).json({
            error: 'Full Name (minimum 2 characters) is required.',
          });
        }
        if (phoneDigits.length < 10) {
          return res.status(400).json({
            error: 'A valid 10-digit Mobile Number is required.',
          });
        }
        if (
          shippingAddress.length < 5 ||
          shippingCity.length < 2 ||
          shippingDistrict.length < 2 ||
          shippingState.length < 2 ||
          shippingPostalCode.length < 5
        ) {
          return res.status(400).json({
            error:
              'Complete Delivery Address (House/Street, City, District, State, PIN Code) is required.',
          });
        }
        if (rawItems.length === 0) {
          return res.status(400).json({ error: 'Your cart is empty.' });
        }

        const parsedItems = rawItems.map((item: Record<string, unknown>) => ({
          itemType: (item?.itemType === 'COMBO' ? 'COMBO' : 'PRODUCT') as
            | 'PRODUCT'
            | 'COMBO',
          productId: item?.productId ? Number(item.productId) : null,
          comboId: item?.comboId ? Number(item.comboId) : null,
          selectedSize: String(item?.selectedSize || '').trim(),
          selectedColor: String(item?.selectedColor || '').trim(),
          quantity: Number(item?.quantity),
        }));

        for (const item of parsedItems) {
          const hasRef =
            (item.itemType === 'COMBO' &&
              Number.isInteger(item.comboId) &&
              Number(item.comboId) > 0) ||
            (item.itemType === 'PRODUCT' &&
              Number.isInteger(item.productId) &&
              Number(item.productId) > 0);
          if (
            !hasRef ||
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
          customerId: signedInCustomer ? signedInCustomer.id : null,
          customerEmail: signedInCustomer
            ? signedInCustomer.email
            : 'guest@affordablewear.in',
          customerName,
          shippingAddress,
          shippingCity,
          shippingDistrict,
          shippingState,
          shippingPostalCode,
          phone,
          paymentMethod: 'UPI',
          paymentRef,
          paymentScreenshotUrl: screenshotCheck.normalized,
          expectedTotalInr,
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

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled API error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error.' });
      }
    }
  );

  return app;
}

