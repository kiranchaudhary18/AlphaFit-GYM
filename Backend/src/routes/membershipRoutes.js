import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import csrfMiddleware from '../middlewares/csrfMiddleware.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import {
  createAdminMembership,
  cancelAdminMembership,
  extendAdminMembership,
  getAdminMembershipSummary,
  getMyMembership,
  getMyMembershipHistory,
  listMemberships,
} from '../controllers/membershipController.js';
import {
  createPlan,
  getActivePlan,
  listActivePlans,
  listAllPlans,
  updatePlan,
} from '../controllers/membershipPlanController.js';
import {
  validateCreatePlan,
  validateCancelMembership,
  validateManualMembership,
  validateMembershipId,
  validatePlanId,
  validateUpdatePlan,
} from '../validators/membershipValidators.js';

const router = Router();

router.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }
  return csrfMiddleware(req, res, next);
});

router.get('/membership-plans', listActivePlans);
router.get('/membership-plans/:planId', validatePlanId, getActivePlan);
router.get('/admin/membership-plans', authMiddleware, requireAdmin, listAllPlans);
router.post('/admin/membership-plans', authMiddleware, requireAdmin, validateCreatePlan, createPlan);
router.patch(
  '/admin/membership-plans/:planId',
  authMiddleware,
  requireAdmin,
  validatePlanId,
  validateUpdatePlan,
  updatePlan,
);

router.get('/memberships/me', authMiddleware, getMyMembership);
router.get('/memberships/me/history', authMiddleware, getMyMembershipHistory);
router.get('/admin/memberships/summary', authMiddleware, requireAdmin, getAdminMembershipSummary);
router.get('/admin/memberships', authMiddleware, requireAdmin, listMemberships);
router.post(
  '/admin/memberships',
  authMiddleware,
  requireAdmin,
  validateManualMembership,
  createAdminMembership,
);
router.post(
  '/admin/memberships/:membershipId/extend',
  authMiddleware,
  requireAdmin,
  validateMembershipId,
  extendAdminMembership,
);
router.post(
  '/admin/memberships/:membershipId/cancel',
  authMiddleware,
  requireAdmin,
  validateCancelMembership,
  cancelAdminMembership,
);

export default router;
