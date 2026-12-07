// src/routes/reviews.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';
import {
  listPublished, listAll, createReview, publishReview, deleteReview,
  getReviewTranslations, upsertReviewTranslation,
} from '../controllers/reviews.controller.js';

const router = createRouter();

const reviewRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Bạn đã gửi quá nhiều đánh giá, vui lòng thử lại sau',
});

router.get('/reviews', listPublished);
router.post('/reviews', reviewRateLimiter, createReview);
router.get('/reviews/all', authenticate, requireRole('MANAGER', 'ADMIN'), listAll);
router.patch('/reviews/:id/publish', authenticate, requireRole('MANAGER', 'ADMIN'), publishReview);
router.delete('/reviews/:id', authenticate, requireRole('MANAGER', 'ADMIN'), deleteReview);
router.get('/reviews/:id/translations', authenticate, requireRole('MANAGER', 'ADMIN'), getReviewTranslations);
router.patch('/reviews/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertReviewTranslation);

export default router;
