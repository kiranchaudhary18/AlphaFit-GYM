import { Router } from 'express';
import {
  createGalleryImage,
  deleteGalleryImage,
  listAdminGallery,
  listPublicGallery,
} from '../controllers/galleryController.js';
import authMiddleware from '../middlewares/authMiddleware.js';
import csrfMiddleware from '../middlewares/csrfMiddleware.js';
import { receiveImage } from '../middlewares/imageUpload.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import { validateGalleryImage } from '../validators/galleryValidators.js';

const router = Router();

router.get('/', listPublicGallery);
router.get(
  '/admin',
  authMiddleware,
  requireAdmin,
  listAdminGallery,
);
router.post(
  '/admin',
  authMiddleware,
  requireAdmin,
  csrfMiddleware,
  receiveImage('image'),
  validateGalleryImage,
  createGalleryImage,
);
router.delete(
  '/admin/:galleryId',
  authMiddleware,
  requireAdmin,
  csrfMiddleware,
  deleteGalleryImage,
);

export default router;
