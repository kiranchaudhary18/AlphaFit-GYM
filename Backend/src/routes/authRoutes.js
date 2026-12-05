import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  adminLogin,
  changePassword,
  forgotPassword,
  getProfile,
  logout,
  register,
  resetPassword,
  updateProfile,
  userLogin,
} from '../controllers/authController.js';
import authMiddleware from '../middlewares/authMiddleware.js';
import csrfMiddleware from '../middlewares/csrfMiddleware.js';
import { receiveImage } from '../middlewares/imageUpload.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import {
  validateChangePassword,
  validateForgotPassword,
  validateLogin,
  validateProfileUpdate,
  validateRegistration,
  validateResetPassword,
  validateUserLogin,
} from '../validators/authValidators.js';

const router = Router();

const createRateLimiter = (limit, windowMs, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      status: 'error',
      message,
    },
  });

const loginRateLimit = createRateLimiter(
  10,
  15 * 60 * 1000,
  'Too many login attempts. Please try again later.',
);
const forgotPasswordRateLimit = createRateLimiter(
  5,
  15 * 60 * 1000,
  'Too many password reset attempts. Please try again later.',
);
const resetPasswordRateLimit = createRateLimiter(
  5,
  15 * 60 * 1000,
  'Too many password reset attempts. Please try again later.',
);
const registrationRateLimit = createRateLimiter(
  10,
  60 * 60 * 1000,
  'Too many registration attempts. Please try again later.',
);

router.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }
  return csrfMiddleware(req, res, next);
});

router.post('/register', registrationRateLimit, validateRegistration, register);
router.post('/login', loginRateLimit, validateUserLogin, userLogin);
router.post('/logout', authMiddleware, logout);
router.get('/me', authMiddleware, getProfile);
router.patch('/me', authMiddleware, receiveImage('profileImage'), validateProfileUpdate, updateProfile);
router.post('/forgot-password', forgotPasswordRateLimit, validateForgotPassword, forgotPassword);
router.post('/reset-password', resetPasswordRateLimit, validateResetPassword, resetPassword);
router.post('/change-password', authMiddleware, validateChangePassword, changePassword);

router.post('/admin/login', loginRateLimit, validateLogin, adminLogin);
router.get('/admin/profile', authMiddleware, requireAdmin, getProfile);
router.post('/admin/logout', authMiddleware, requireAdmin, logout);

export default router;
