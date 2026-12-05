import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import csrfMiddleware from '../middlewares/csrfMiddleware.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import {
  listAdminNotifications,
  triggerMembershipExpiryRun,
} from '../controllers/notificationController.js';

const router = Router();

router.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  return csrfMiddleware(req, res, next);
});

router.get('/admin/notifications', authMiddleware, requireAdmin, listAdminNotifications);
router.post(
  '/admin/notifications/membership-expiry/run',
  authMiddleware,
  requireAdmin,
  triggerMembershipExpiryRun,
);

export default router;
