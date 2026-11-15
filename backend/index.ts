import { Router } from 'express';
import { applySecurityHeaders } from './middleware/security.ts';
import { adminAuthRouter } from './routes/adminAuthRoutes.ts';
import { customerAuthRouter } from './routes/customerAuthRoutes.ts';
import { hubRouter } from './routes/hubRoutes.ts';
import { paymentRouter } from './routes/paymentRoutes.ts';
import { seoMediaRouter } from './routes/seoMediaRoutes.ts';
import { supabaseProxyRouter } from './routes/supabaseProxyRoutes.ts';
import { supportRouter } from './routes/supportRoutes.ts';
import { syncVaultWithDatabase } from './services/adminVault.ts';

/**
 * Dedicated Backend API Service Router (/backend/index.ts)
 *
 * Completely isolated from the frontend client code (/src).
 * Hosts all Supabase connections, server-side environment variables,
 * Scrypt/HMAC administrative security, and Role-Based Access Control (RBAC).
 */

syncVaultWithDatabase();

export const backendApiRouter = Router();

// Apply strict security headers to all backend routes
backendApiRouter.use(applySecurityHeaders);

// 1. Administrative Authentication & Password Vault Routes (/api/admin/*)
backendApiRouter.use('/admin', adminAuthRouter);

// 1b. Customer Authentication, One-Way Scrypt Vault & SMS OTP Routes (/api/customer/*)
backendApiRouter.use('/customer', customerAuthRouter);

// 2. Central 4-Website Synchronization Hub (/api/hub/*)
backendApiRouter.use('/hub', hubRouter);

// 2b. Unified ZiniPay Payment & Pre-order Reservation Routes (/api/payments/*)
backendApiRouter.use('/payments', paymentRouter);

// 3. Real-Time Live Support Chat Routes (/api/support/*)
backendApiRouter.use('/support', supportRouter);

// 4. Supabase RBAC Database & Storage Proxy Routes (/api/supabase/*, /api/v1/catalog, /api/security/*)
backendApiRouter.use('/', supabaseProxyRouter);

// 5. Dynamic Social OpenGraph & SEO Media Routes (/api/seo-sync, /api/og-media/*)
backendApiRouter.use('/', seoMediaRouter);


