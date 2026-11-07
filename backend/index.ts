import { Router } from 'express';
import { applySecurityHeaders } from './middleware/security';
import { adminAuthRouter } from './routes/adminAuthRoutes';
import { seoMediaRouter } from './routes/seoMediaRoutes';
import { supabaseProxyRouter } from './routes/supabaseProxyRoutes';
import { syncVaultWithDatabase } from './services/adminVault';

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

// 2. Supabase RBAC Database & Storage Proxy Routes (/api/supabase/*, /api/v1/catalog, /api/security/*)
backendApiRouter.use('/', supabaseProxyRouter);

// 3. Dynamic Social OpenGraph & SEO Media Routes (/api/seo-sync, /api/og-media/*)
backendApiRouter.use('/', seoMediaRouter);
