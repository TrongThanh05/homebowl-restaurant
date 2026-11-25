// src/app.js
// Request pipeline: security, CORS, routing, error handling

import http   from 'http';
import path   from 'path';
import fs     from 'fs';
import { env } from './config/env.js';
import { securityMiddleware } from './middlewares/security.js';
import { createApiRouter } from './routes/index.js';
import { sendError } from './utils/http.js';
import { notFound, HttpError } from './utils/errors.js';

export function createApp() {
  const router = createApiRouter();

  // Thư mục uploads (avatar): serve static files tại /uploads/...
  const UPLOAD_ROOT = path.resolve('uploads');

  const server = http.createServer(async (req, res) => {
    // 0. Serve static uploads (avatar images)
    if (req.method === 'GET' && req.url.startsWith('/uploads/')) {
      const relPath  = decodeURIComponent(req.url.split('?')[0]);
      const filePath = path.join(UPLOAD_ROOT, relPath.replace(/^\/uploads/, ''));
      // Chặn path traversal
      if (!filePath.startsWith(UPLOAD_ROOT)) {
        sendError(res, new HttpError(400, 'Đường dẫn không hợp lệ', 'BAD_REQUEST'));
        return;
      }
      if (!fs.existsSync(filePath)) {
        sendError(res, notFound('File không tồn tại'));
        return;
      }
      const ext  = path.extname(filePath).toLowerCase();
      const mime = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[ext] || 'application/octet-stream';
      const data = fs.readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': mime, 'Content-Length': data.length, 'Cache-Control': 'public, max-age=86400' });
      res.end(data);
      return;
    }

    // 1. Security & CORS middleware
    let preflightHandled = false;
    await new Promise((resolve) => {
      securityMiddleware(req, res, () => resolve());
      if (req.method === 'OPTIONS') {
        preflightHandled = true;
        resolve();
      }
    });

    if (preflightHandled || res.writableEnded) {
      return;
    }

    // 2. Validate Content-Length if present
    const contentLength = parseInt(req.headers['content-length'] || '0', 10);
    if (contentLength > env.MAX_BODY_BYTES) {
      sendError(res, new HttpError(413, 'Request body quá lớn', 'PAYLOAD_TOO_LARGE'));
      return;
    }

    // 3. Dispatch to router
    try {
      const matched = await router.handle(req, res);
      if (!matched && !res.writableEnded) {
        sendError(res, notFound(`Route không tồn tại: ${req.method} ${req.url}`));
      }
    } catch (err) {
      if (!res.writableEnded) {
        sendError(res, err);
      }
    }
  });

  return server;
}

export default createApp;
