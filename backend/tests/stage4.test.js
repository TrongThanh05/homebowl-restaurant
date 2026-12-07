// tests/stage4.test.js
// Tests for Stage 4: magic bytes image detection, upload RBAC, blog/gallery categories,
// blog comments moderation, reviews delete/translations, employee/table translations,
// website_menu_items, and newsletter CSV export.

import test from 'node:test';
import assert from 'node:assert/strict';

import { detectImageType } from '../src/utils/imageMagic.js';
import uploadsRouter from '../src/routes/uploads.routes.js';
import blogRouter from '../src/routes/blog.routes.js';
import galleryRouter from '../src/routes/gallery.routes.js';
import reviewsRouter from '../src/routes/reviews.routes.js';
import employeesRouter from '../src/routes/employees.routes.js';
import tablesRouter from '../src/routes/tables.routes.js';
import menuRouter from '../src/routes/menu.routes.js';
import newsletterRouter from '../src/routes/newsletter.routes.js';
import { sendError } from '../src/utils/http.js';

function createMockRes() {
  const headers = {};
  let body = '';
  return {
    headers,
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    writeHead(code, head) {
      this.statusCode = code;
      if (head) for (const [k, v] of Object.entries(head)) headers[k.toLowerCase()] = v;
    },
    write(chunk) { body += chunk; },
    end(chunk) { if (chunk) body += chunk; this.writableEnded = true; },
    get json() { try { return JSON.parse(body); } catch { return body; } },
  };
}

async function dispatch(router, req, res) {
  try { await router.handle(req, res); } catch (err) { sendError(res, err); }
}

test('detectImageType validates JPEG, PNG, WEBP magic bytes and rejects invalid buffers', () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.deepEqual(detectImageType(jpg), { ext: '.jpg', mime: 'image/jpeg' });

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  assert.deepEqual(detectImageType(png), { ext: '.png', mime: 'image/png' });

  const webp = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
  assert.deepEqual(detectImageType(webp), { ext: '.webp', mime: 'image/webp' });

  const fakeSvg = Buffer.from('<svg onload=alert(1)>');
  assert.equal(detectImageType(fakeSvg), null);
  assert.equal(detectImageType(Buffer.from([1, 2, 3])), null);
});

test('Stage 4 protected routes return 401 when unauthenticated', async () => {
  const checks = [
    [uploadsRouter, 'POST', '/uploads'],
    [blogRouter, 'POST', '/blog-categories'],
    [blogRouter, 'PATCH', '/blog-categories/1'],
    [blogRouter, 'DELETE', '/blog-categories/1'],
    [blogRouter, 'DELETE', '/blog-comments/1'],
    [galleryRouter, 'POST', '/gallery-categories'],
    [galleryRouter, 'DELETE', '/gallery/1'],
    [galleryRouter, 'PUT', '/gallery/1/categories'],
    [reviewsRouter, 'DELETE', '/reviews/1'],
    [reviewsRouter, 'GET', '/reviews/1/translations'],
    [reviewsRouter, 'PATCH', '/reviews/1/translations/en'],
    [employeesRouter, 'GET', '/employees/1/translations'],
    [employeesRouter, 'PATCH', '/employees/1/translations/en'],
    [tablesRouter, 'GET', '/tables/1/translations'],
    [tablesRouter, 'PATCH', '/tables/1/translations/en'],
    [menuRouter, 'GET', '/website-menu-items'],
    [menuRouter, 'PUT', '/website-menu-items/starters'],
    [newsletterRouter, 'GET', '/newsletter-subscribers/export'],
  ];

  for (const [router, method, url] of checks) {
    const res = createMockRes();
    await dispatch(router, { method, url, headers: {} }, res);
    assert.equal(res.statusCode, 401, `${method} ${url} should return 401`);
  }
});
