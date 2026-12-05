import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import csrfMiddleware from '../middlewares/csrfMiddleware.js';
import { receiveImage } from '../middlewares/imageUpload.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import {
  approveAdminPayment,
  cancelRazorpayCheckout,
  createRazorpayOrder,
  getAdminPayment,
  getMyPayments,
  getUpiConfig,
  listAdminPayments,
  rejectAdminPayment,
  submitUpiPayment,
  updateUpiConfig,
  verifyRazorpayPayment,
} from '../controllers/paymentController.js';
import {
  validateApprovePayment,
  validatePaymentId,
  validateRazorpayCancel,
  validateRazorpayOrder,
  validateRazorpayVerification,
  validateRejectPayment,
  validateUpiConfig,
  validateUpiSubmission,
} from '../validators/paymentValidators.js';

const router = Router();

router.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }
  return csrfMiddleware(req, res, next);
});

router.post(
  '/payments/razorpay/order',
  authMiddleware,
  validateRazorpayOrder,
  createRazorpayOrder,
);
router.post(
  '/payments/razorpay/verify',
  authMiddleware,
  validateRazorpayVerification,
  verifyRazorpayPayment,
);
router.post(
  '/payments/razorpay/cancel',
  authMiddleware,
  validateRazorpayCancel,
  cancelRazorpayCheckout,
);
router.get('/payments/upi/config', getUpiConfig);
router.post(
  '/payments/upi-submit',
  authMiddleware,
  receiveImage('screenshot'),
  validateUpiSubmission,
  submitUpiPayment,
);
router.get('/payments/my', authMiddleware, getMyPayments);

router.get(
  '/admin/payments/upi-config',
  authMiddleware,
  requireAdmin,
  getUpiConfig,
);
router.put(
  '/admin/payments/upi-config',
  authMiddleware,
  requireAdmin,
  receiveImage('qrImage'),
  validateUpiConfig,
  updateUpiConfig,
);
router.get('/admin/payments', authMiddleware, requireAdmin, listAdminPayments);
router.get(
  '/admin/payments/:paymentId',
  authMiddleware,
  requireAdmin,
  validatePaymentId,
  getAdminPayment,
);
router.patch(
  '/admin/payments/:paymentId/approve',
  authMiddleware,
  requireAdmin,
  validatePaymentId,
  validateApprovePayment,
  approveAdminPayment,
);
router.patch(
  '/admin/payments/:paymentId/reject',
  authMiddleware,
  requireAdmin,
  validatePaymentId,
  validateRejectPayment,
  rejectAdminPayment,
);

export default router;
