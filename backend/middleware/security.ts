import type { NextFunction, Request, Response } from 'express';
import { verifyAdminSessionToken } from '../services/adminVault.ts';

// Brute-Force Rate Limiter (Blocks attackers after 5 failed attempts for 2 minutes)
export const loginAttempts = new Map<string, { count: number; lockUntil: number }>();
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 2 * 60 * 1000;

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown-ip';
}

const STATIC_ALLOWED_HOSTS = new Set([
  'pengufood.com',
  'www.pengufood.com',
  'admin.pengufood.com',
  'partner.pengufood.com',
  'rider.pengufood.com',
  'localhost',
  '127.0.0.1',
]);

export function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return false;
  const trimmed = origin.trim();
  if (trimmed === 'capacitor://localhost' || trimmed === 'ionic://localhost') return true;
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (envOrigins.includes(trimmed)) return true;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (STATIC_ALLOWED_HOSTS.has(host)) return true;
    if (host.endsWith('.pengufood.com')) return true;
    if (host.endsWith('.vercel.app') || host.endsWith('.run.app')) return true;
  } catch {
    return false;
  }
  return false;
}

/**
 * Global HTTP Security Headers Middleware for Web & Android WebView
 */
export function applySecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (isAllowedCorsOrigin(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Portal-Source');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=()');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

/**
 * Extracts and verifies the Admin HMAC Bearer token from request headers
 */
export function isRequestAdminAuthorized(req: Request): boolean {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return verifyAdminSessionToken(bearerToken);
}

/**
 * Express middleware that blocks unauthenticated requests to administrative routes
 */
export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isRequestAdminAuthorized(req)) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Valid Administrator Session Token Required.',
    });
    return;
  }
  next();
}
