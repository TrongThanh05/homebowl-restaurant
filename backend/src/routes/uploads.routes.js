// src/routes/uploads.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import { uploadImage } from '../controllers/uploads.controller.js';

const router = createRouter();

router.post('/uploads', authenticate, requireRole('MANAGER', 'ADMIN'), uploadImage);

export default router;
