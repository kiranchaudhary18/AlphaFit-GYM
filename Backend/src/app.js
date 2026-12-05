import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import connectDB from './config/db.js';
import { getAllowedOrigins } from './utils/allowedOrigins.js';
import authRoutes from './routes/authRoutes.js';
import membershipRoutes from './routes/membershipRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import galleryRoutes from './routes/galleryRoutes.js';
import contactRoutes from './routes/contactRoutes.js';
import { razorpayWebhook } from './controllers/paymentController.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: getAllowedOrigins(),
    credentials: true,
  }),
);
app.use('/api', async (req, _res, next) => {
  if (req.path === '/health' || process.env.NODE_ENV === 'test') {
    return next();
  }

  await connectDB();
  return next();
});
app.post(
  '/api/payments/razorpay/webhook',
  express.raw({ type: 'application/json', limit: '1mb' }),
  razorpayWebhook,
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.use('/api/auth', authRoutes);
app.use('/api', membershipRoutes);
app.use('/api', paymentRoutes);
app.use('/api', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/contact', contactRoutes);

app.get('/', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'AlphaFit Gym API is running',
    health: '/api/health',
  });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'AlphaFit Gym API is healthy',
  });
});

app.use((req, _res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
});

app.use((error, _req, res, _next) => {
  const errorStatusCode = error.statusCode || error.status;
  const statusCode =
    Number.isInteger(errorStatusCode) && errorStatusCode >= 400 && errorStatusCode < 600
      ? errorStatusCode
      : 500;

  if (statusCode === 500) {
    console.error(error);
  }

  res.status(statusCode).json({
    status: 'error',
    message:
      statusCode === 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : error.message,
  });
});

export default app;
