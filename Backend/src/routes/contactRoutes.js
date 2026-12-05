import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { submitEnquiry } from '../controllers/contactController.js';
import csrfMiddleware from '../middlewares/csrfMiddleware.js';
import { validateEnquiry } from '../validators/contactValidators.js';

const router = Router();

const enquiryRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many enquiries. Please try again later.',
  },
});

router.post('/enquiries', csrfMiddleware, enquiryRateLimit, validateEnquiry, submitEnquiry);

export default router;
