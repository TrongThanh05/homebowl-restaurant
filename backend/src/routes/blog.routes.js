// src/routes/blog.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import {
  listPosts, getMostViewed, getArchive, getPostBySlug, createPost, updatePost, deletePost,
  listBlogCategories, createBlogCategory, updateBlogCategory, deleteBlogCategory,
  listPendingComments, createComment, approveComment, deleteComment, getApprovedComments,
  getPostTranslations, upsertPostTranslation, upsertBlogCategoryTranslation,
} from '../controllers/blog.controller.js';

const router = createRouter();

// Blog posts — static routes before /:slug
router.get('/blog-posts/most-viewed', getMostViewed);
router.get('/blog-posts/archive', getArchive);
router.get('/blog-posts', listPosts);
router.get('/blog-posts/:id/translations', authenticate, requireRole('MANAGER', 'ADMIN'), getPostTranslations);
router.patch('/blog-posts/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertPostTranslation);
router.get('/blog-posts/:slug/comments', getApprovedComments);
router.get('/blog-posts/:slug', getPostBySlug);
router.post('/blog-posts', authenticate, requireRole('MANAGER', 'ADMIN'), createPost);
router.patch('/blog-posts/:id', authenticate, requireRole('MANAGER', 'ADMIN'), updatePost);
router.delete('/blog-posts/:id', authenticate, requireRole('MANAGER', 'ADMIN'), deletePost);

// Blog categories
router.get('/blog-categories', listBlogCategories);
router.post('/blog-categories', authenticate, requireRole('MANAGER', 'ADMIN'), createBlogCategory);
router.patch('/blog-categories/:id', authenticate, requireRole('MANAGER', 'ADMIN'), updateBlogCategory);
router.delete('/blog-categories/:id', authenticate, requireRole('MANAGER', 'ADMIN'), deleteBlogCategory);
router.patch('/blog-categories/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertBlogCategoryTranslation);

// Blog comments
router.get('/blog-comments', authenticate, requireRole('MANAGER', 'ADMIN'), listPendingComments);
router.post('/blog-comments', createComment);
router.patch('/blog-comments/:id/approve', authenticate, requireRole('MANAGER', 'ADMIN'), approveComment);
router.delete('/blog-comments/:id', authenticate, requireRole('MANAGER', 'ADMIN'), deleteComment);

export default router;
