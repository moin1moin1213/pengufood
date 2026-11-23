import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { ENV } from './backend/config/env.ts';
import { backendApiRouter } from './backend/index.ts';
import { applySecurityHeaders } from './backend/middleware/security.ts';
import {
  buildDynamicOgHtml,
  serveLlmsTxt,
  serveRobotsTxt,
  serveSitemapXml,
} from './backend/routes/seoMediaRoutes.ts';
import { attachSupportWebSocketServer } from './backend/services/supportChatService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * PenguFood 3-Tier Application Entry Point
 *
 * Tier 1 (Database): Supabase PostgreSQL & Storage
 * Tier 2 (Dedicated Backend): /backend/* (Express API Router, Scrypt/HMAC Auth Vault, RBAC Proxy, Server-Only Env)
 * Tier 3 (Frontend SPA): /src/* (React + Vite Client — zero API keys or secrets in bundle)
 */
async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));
  app.use(applySecurityHeaders);

  // SEO & AI Crawling Endpoints: /robots.txt, /sitemap.xml, & /llms.txt
  app.get('/robots.txt', serveRobotsTxt);
  app.get('/sitemap.xml', serveSitemapXml);
  app.get('/llms.txt', serveLlmsTxt);

  // Popup-safe OAuth callback page for Supabase Google Auth (works inside popup without loading full SPA)
  app.get(['/auth/callback', '/auth/callback/'], (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Signing in with Google — PenguFood</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #F7F7F9; color: #1E293B; }
    .box { background: #fff; padding: 28px 32px; border-radius: 20px; box-shadow: 0 10px 30px rgba(15,23,42,0.08); text-align: center; max-width: 340px; }
    h2 { margin: 0 0 8px; font-size: 17px; }
    p { margin: 0; font-size: 13px; color: #64748B; }
  </style>
</head>
<body>
  <div class="box">
    <h2>Completing Google Sign-In...</h2>
    <p id="status">This window will close automatically.</p>
  </div>
  <script>
    (function () {
      try {
        var hashParams = new URLSearchParams(window.location.hash ? window.location.hash.slice(1) : '');
        var searchParams = new URLSearchParams(window.location.search || '');
        var accessToken = hashParams.get('access_token') || searchParams.get('access_token') || '';
        var error = hashParams.get('error_description') || searchParams.get('error_description') || hashParams.get('error') || searchParams.get('error') || '';
        var payload = { type: 'PENGUFOOD_GOOGLE_OAUTH_RESULT', accessToken: accessToken, error: error };

        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
          setTimeout(function () { window.close(); }, 150);
        } else {
          try {
            sessionStorage.setItem('pengufood_google_oauth_result', JSON.stringify(payload));
          } catch (e) {}
          window.location.replace('/profile?oauth=google');
        }
      } catch (err) {
        var el = document.getElementById('status');
        if (el) el.textContent = 'Sign-in complete. You may close this window.';
      }
    })();
  </script>
</body>
</html>`);
  });

  // Mount the dedicated, isolated Backend API Service under /api
  app.use('/api', backendApiRouter);

  // Catch body-parser / pre-router errors on /api/* as JSON (never HTML)
  app.use('/api', (err: any, _req: Request, res: Response, _next: express.NextFunction) => {
    const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 400;
    res.status(status).json({
      success: false,
      message: err?.message || 'Invalid API request payload',
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', async (req: Request, res: Response) => {
      try {
        const rawHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
        const html = await buildDynamicOgHtml(rawHtml, req);
        res.setHeader('Content-Type', 'text/html');
        res.send(html);
      } catch {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });
  } else {
    process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.get('*', async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) return next();
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const finalHtml = await buildDynamicOgHtml(transformed, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(finalHtml);
      } catch (e) {
        next(e);
      }
    });
  }

  // Attach real-time WebSocket server for Live Customer-Admin Support on same port
  attachSupportWebSocketServer(httpServer);

  const port = ENV.PORT || 3000;
  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`PenguFood 3-Tier Server + Live Support WS running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
