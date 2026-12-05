import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import {
  getDashboardMembershipOverview,
  getDashboardRevenue,
  getDashboardStats,
  getRecentDashboardMembers,
  getRecentDashboardPayments,
} from '../controllers/dashboardController.js';

const router = Router();

router.use(authMiddleware, requireAdmin);
router.get('/stats', getDashboardStats);
router.get('/revenue', getDashboardRevenue);
router.get('/recent-members', getRecentDashboardMembers);
router.get('/recent-payments', getRecentDashboardPayments);
router.get('/membership-overview', getDashboardMembershipOverview);

export default router;
