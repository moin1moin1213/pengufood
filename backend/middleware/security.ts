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

/**
 * Global HTTP Security Headers Middleware for Web & Android WebView
 */
export function applySecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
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
