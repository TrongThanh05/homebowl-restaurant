// src/routes/gallery.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import {
  listVisible, listCategories, createCategory, updateCategory, deleteCategory,
  upsertCategoryTranslation, listAll, createImage, updateImage, deleteImage,
  setImageCategories, getImageTranslations, upsertImageTranslation,
} from '../controllers/gallery.controller.js';

const router = createRouter();

router.get('/gallery/categories', listCategories);
router.get('/gallery-categories', listCategories);
router.post('/gallery-categories', authenticate, requireRole('MANAGER', 'ADMIN'), createCategory);
router.patch('/gallery-categories/:id', authenticate, requireRole('MANAGER', 'ADMIN'), updateCategory);
router.delete('/gallery-categories/:id', authenticate, requireRole('MANAGER', 'ADMIN'), deleteCategory);
router.patch('/gallery-categories/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertCategoryTranslation);

router.get('/gallery', listVisible);
router.get('/gallery/all', authenticate, requireRole('MANAGER', 'ADMIN'), listAll);
router.get('/gallery/:id/translations', authenticate, requireRole('MANAGER', 'ADMIN'), getImageTranslations);
router.patch('/gallery/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertImageTranslation);
router.put('/gallery/:id/categories', authenticate, requireRole('MANAGER', 'ADMIN'), setImageCategories);
router.post('/gallery', authenticate, requireRole('MANAGER', 'ADMIN'), createImage);
router.patch('/gallery/:id', authenticate, requireRole('MANAGER', 'ADMIN'), updateImage);
router.delete('/gallery/:id', authenticate, requireRole('MANAGER', 'ADMIN'), deleteImage);

export default router;
