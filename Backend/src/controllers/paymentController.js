import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import MembershipPlan from '../models/MembershipPlan.js';
import Payment from '../models/Payment.js';
import RazorpayWebhookEvent from '../models/RazorpayWebhookEvent.js';
import Setting from '../models/Setting.js';
import User from '../models/User.js';
import { imageUploadService } from '../services/imageUploadService.js';
import {
  approveManualPayment,
  cancelRazorpayPayment,
  confirmRazorpayPayment,
  markRazorpayPaymentFailed,
  rejectManualPayment,
} from '../services/membershipService.js';
import { razorpayService } from '../services/razorpayService.js';
import { notifyManualPayment } from '../services/notificationService.js';

const toPaise = (amount) => {
  const paise = Math.round(amount * 100);
  if (!Number.isSafeInteger(paise) || Math.abs(amount * 100 - paise) > 1e-7) {
    const error = new Error('Membership plan price must be a valid amount with at most two decimals.');
    error.statusCode = 409;
    throw error;
  }
  return paise;
};

const toPaymentResponse = (payment, { includeUser = false, includeScreenshot = false } = {}) => {
  const value = typeof payment.toObject === 'function' ? payment.toObject() : payment;
  const response = {
    id: value._id || value.id,
    membershipId: value.membershipId || null,
    membershipPlanId: value.membershipPlanId,
    durationInDaysAtPurchase: value.durationInDaysAtPurchase,
    paymentMethod: value.paymentMethod,
    amount: value.amount,
    currency: value.currency,
    transactionId: value.transactionId || null,
    razorpayOrderId: value.razorpayOrderId || null,
    razorpayPaymentId: value.razorpayPaymentId || null,
    upiApp: value.upiApp || null,
    paymentDate: value.paymentDate || null,
    screenshot: value.screenshot || null,
    status: value.status,
    verifiedBy: value.verifiedBy || null,
    verifiedAt: value.verifiedAt || null,
    rejectionReason: value.rejectionReason || '',
    auditHistory: value.auditHistory || [],
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };

  if (includeUser) {
    response.user = value.userId;
  } else {
    response.userId = value.userId;
  }
  if (includeScreenshot && value.screenshotPublicId) {
    response.screenshot = imageUploadService.getPrivateImageUrl(value.screenshotPublicId);
  }
  return response;
};

const getGymSettings = () => Setting.findOne({ settingKey: 'gym' });
const getPlanForPurchase = async (planId) => {
  const plan = await MembershipPlan.findOne({ _id: planId, isActive: true });
  if (!plan) {
    const error = new Error('Active membership plan not found.');
    error.statusCode = 404;
    throw error;
  }
  if (!Number.isInteger(plan.durationInDays) || plan.durationInDays < 1) {
    const error = new Error('Membership plan duration is invalid.');
    error.statusCode = 409;
    throw error;
  }
  return plan;
};

const assertProviderPaymentMatches = (providerPayment, payment) => {
  if (
    !providerPayment ||
    providerPayment.order_id !== payment.razorpayOrderId ||
    providerPayment.amount !== toPaise(payment.amount) ||
    providerPayment.currency !== payment.currency
  ) {
    const error = new Error('Razorpay payment details do not match the recorded order.');
    error.statusCode = 400;
    throw error;
  }
};

const safeEqualHex = (first, second) => {
  if (
    typeof first !== 'string' ||
    typeof second !== 'string' ||
    !/^[a-f\d]{64}$/i.test(first) ||
    !/^[a-f\d]{64}$/i.test(second)
  ) {
    return false;
  }
  return timingSafeEqual(Buffer.from(first, 'hex'), Buffer.from(second, 'hex'));
};

const getRazorpayWebhookSignature = (rawBody, secret) =>
  createHmac('sha256', secret).update(rawBody).digest('hex');

export const createRazorpayOrder = async (req, res) => {
  const keyId = razorpayService.getPublicKeyId();
  const plan = await getPlanForPurchase(req.body.membershipPlanId);
  const amount = Number(plan.price);
  const paise = toPaise(amount);
  if (paise < 1) {
    return res.status(409).json({
      status: 'error',
      message: 'A paid Razorpay order requires a plan price greater than zero.',
    });
  }

  const payment = new Payment({
    userId: req.auth.userId,
    membershipPlanId: plan._id,
    durationInDaysAtPurchase: plan.durationInDays,
    paymentMethod: 'razorpay',
    amount,
    currency: 'INR',
    status: 'pending',
    razorpayReceipt: randomBytes(16).toString('hex'),
    auditHistory: [{ action: 'created', details: 'Razorpay checkout order requested.' }],
  });
  await payment.save();

  try {
    const order = await razorpayService.createOrder({
      amount: paise,
      currency: 'INR',
      receipt: payment.razorpayReceipt,
      notes: {
        paymentId: payment.id,
        userId: req.auth.userId,
        membershipPlanId: plan.id,
      },
    });

    if (
      typeof order.id !== 'string' ||
      order.amount !== paise ||
      order.currency !== 'INR' ||
      order.receipt !== payment.razorpayReceipt
    ) {
      throw new Error('Razorpay returned order data that did not match the request.');
    }

    payment.razorpayOrderId = order.id;
    await payment.save();
    return res.status(201).json({
      status: 'ok',
      message: 'Razorpay order created.',
      order: {
        keyId,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
        paymentId: payment.id,
      },
    });
  } catch (error) {
    payment.status = 'failed';
    payment.auditHistory.push({
      action: 'failed',
      details: 'Razorpay order creation failed.',
    });
    await payment.save();
    throw error;
  }
};

export const verifyRazorpayPayment = async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: providerPaymentId, razorpay_signature: signature } =
    req.body;
  const payment = await Payment.findOne({
    userId: req.auth.userId,
    razorpayOrderId: orderId,
    paymentMethod: 'razorpay',
  });
  if (!payment) {
    return res.status(404).json({
      status: 'error',
      message: 'Payment order not found.',
    });
  }

  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) {
    return res.status(503).json({
      status: 'error',
      message: 'Razorpay is not configured on the server.',
    });
  }

  const expectedSignature = createHmac('sha256', secret)
    .update(`${orderId}|${providerPaymentId}`)
    .digest('hex');
  if (!safeEqualHex(signature, expectedSignature)) {
    return res.status(400).json({
      status: 'error',
      message: 'Razorpay payment signature is invalid.',
    });
  }

  const providerPayment = await razorpayService.fetchPayment(providerPaymentId);
  assertProviderPaymentMatches(providerPayment, payment);
  if (providerPayment.status !== 'captured') {
    if (providerPayment.status === 'failed') {
      await markRazorpayPaymentFailed({
        paymentId: payment._id,
        razorpayPaymentId: providerPaymentId,
        details: providerPayment.error_description || 'Razorpay reported a failed payment.',
      });
    }
    return res.status(409).json({
      status: 'error',
      message:
        providerPayment.status === 'failed'
          ? 'Razorpay payment failed.'
          : 'Razorpay has not captured this payment yet.',
    });
  }

  const membership = await confirmRazorpayPayment({
    paymentId: payment._id,
    razorpayPaymentId: providerPaymentId,
  });
  const updatedPayment = await Payment.findById(payment._id);
  return res.status(200).json({
    status: 'ok',
    message: 'Payment verified and membership recorded.',
    payment: toPaymentResponse(updatedPayment),
    membership: {
      id: membership.id,
      startDate: membership.startDate,
      endDate: membership.endDate,
      status: membership.status,
    },
  });
};

export const cancelRazorpayCheckout = async (req, res) => {
  const payment = await Payment.findOne({
    userId: req.auth.userId,
    razorpayOrderId: req.body.razorpay_order_id,
    paymentMethod: 'razorpay',
  });
  if (!payment) {
    return res.status(404).json({ status: 'error', message: 'Payment order not found.' });
  }

  const orderPayments = await razorpayService.fetchOrderPayments(payment.razorpayOrderId);
  const capturedPayment = orderPayments.items?.find(
    (item) => item.order_id === payment.razorpayOrderId && item.status === 'captured',
  );
  if (capturedPayment) {
    assertProviderPaymentMatches(capturedPayment, payment);
    const membership = await confirmRazorpayPayment({
      paymentId: payment._id,
      razorpayPaymentId: capturedPayment.id,
    });
    return res.status(409).json({
      status: 'error',
      message: 'This order was paid and its membership was activated.',
      membershipId: membership.id,
    });
  }

  const cancelled = await cancelRazorpayPayment({
    paymentId: payment._id,
    userId: req.auth.userId,
  });
  return res.status(200).json({
    status: 'ok',
    message: 'Checkout marked as cancelled. Any later provider confirmation will still be processed.',
    payment: toPaymentResponse(cancelled),
  });
};

const handleCapturedPayment = async (entity) => {
  if (!entity?.id || !entity.order_id) return;
  const payment = await Payment.findOne({
    razorpayOrderId: entity.order_id,
    paymentMethod: 'razorpay',
  });
  if (!payment) return;
  assertProviderPaymentMatches(entity, payment);
  if (entity.status !== 'captured') return;
  await confirmRazorpayPayment({
    paymentId: payment._id,
    razorpayPaymentId: entity.id,
  });
};

const processRazorpayWebhookEvent = async (event, payload) => {
  if (event === 'payment.captured') {
    await handleCapturedPayment(payload?.payment?.entity);
    return;
  }

  if (event === 'payment.failed') {
    const entity = payload?.payment?.entity;
    if (!entity?.order_id) return;
    const payment = await Payment.findOne({
      razorpayOrderId: entity.order_id,
      paymentMethod: 'razorpay',
    });
    if (!payment) return;
    assertProviderPaymentMatches(entity, payment);
    await markRazorpayPaymentFailed({
      paymentId: payment._id,
      razorpayPaymentId: entity.id,
      details: entity.error_description || entity.error_reason || 'Razorpay reported a failed payment.',
    });
    return;
  }

  if (event === 'order.paid') {
    const orderId = payload?.order?.entity?.id;
    if (!orderId) return;
    const orderPayments = await razorpayService.fetchOrderPayments(orderId);
    const captured = orderPayments.items?.find(
      (payment) => payment.order_id === orderId && payment.status === 'captured',
    );
    if (captured) await handleCapturedPayment(captured);
  }
};

export const razorpayWebhook = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) {
    return res.status(400).json({ status: 'error', message: 'Raw webhook body is required.' });
  }
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res.status(503).json({ status: 'error', message: 'Razorpay webhook is not configured.' });
  }

  const signature = req.get('x-razorpay-signature');
  const expectedSignature = getRazorpayWebhookSignature(req.body, webhookSecret);
  if (!safeEqualHex(signature, expectedSignature)) {
    return res.status(400).json({ status: 'error', message: 'Invalid Razorpay webhook signature.' });
  }

  const eventId = req.get('x-razorpay-event-id');
  if (!eventId || eventId.length > 255) {
    return res.status(400).json({ status: 'error', message: 'A valid Razorpay event ID is required.' });
  }

  let eventPayload;
  try {
    eventPayload = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ status: 'error', message: 'Webhook payload is not valid JSON.' });
  }
  if (typeof eventPayload.event !== 'string') {
    return res.status(400).json({ status: 'error', message: 'Webhook event type is missing.' });
  }

  try {
    await RazorpayWebhookEvent.create({
      eventId,
      eventType: eventPayload.event,
      status: 'processing',
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(200).json({ status: 'ok', message: 'Webhook event already received.' });
    }
    throw error;
  }

  try {
    await processRazorpayWebhookEvent(eventPayload.event, eventPayload.payload);
    await RazorpayWebhookEvent.updateOne(
      { eventId },
      { $set: { status: 'processed', processedAt: new Date() } },
    );
  } catch (error) {
    await RazorpayWebhookEvent.deleteOne({ eventId });
    throw error;
  }

  return res.status(200).json({ status: 'ok', message: 'Webhook processed.' });
};

export const getUpiConfig = async (_req, res) => {
  const settings = await getGymSettings();
  const enabled = Boolean(settings?.manualQrEnabled && settings?.upiId && settings?.upiQrImage);
  return res.status(200).json({
    status: 'ok',
    config: {
      enabled,
      upiId: enabled ? settings.upiId : '',
      qrImage: enabled ? settings.upiQrImage : null,
      instructions: enabled
        ? 'Pay the exact plan amount, then submit the UTR and payment screenshot. Membership activates only after an admin verifies the bank transaction.'
        : 'Manual UPI QR payments are currently unavailable.',
    },
  });
};

export const updateUpiConfig = async (req, res) => {
  const settings = await getGymSettings();
  const nextUpiId = Object.hasOwn(req.body, 'upiId')
    ? req.body.upiId.trim()
    : settings?.upiId || '';
  const nextEnabled = Object.hasOwn(req.body, 'manualQrEnabled')
    ? req.body.manualQrEnabled === true || req.body.manualQrEnabled === 'true'
    : settings?.manualQrEnabled || false;
  if (nextEnabled && (!nextUpiId || (!req.file && !settings?.upiQrImage))) {
    return res.status(400).json({
      status: 'error',
      message: 'Set a UPI ID and upload a QR image before enabling manual payments.',
    });
  }

  let uploaded;
  let settingsDocument;

  try {
    if (req.file) {
      uploaded = await imageUploadService.uploadImage(req.file, { folder: 'alphafit/upi-qr' });
    }

    const nextQrImage = uploaded?.secure_url || settings?.upiQrImage || '';
    const nextQrPublicId = uploaded?.public_id || settings?.upiQrPublicId || '';
    if (nextEnabled && (!nextUpiId || !nextQrImage)) {
      return res.status(400).json({
        status: 'error',
        message: 'Set a UPI ID and upload a QR image before enabling manual payments.',
      });
    }

    settingsDocument = await Setting.findOneAndUpdate(
      { settingKey: 'gym' },
      {
        $set: {
          upiId: nextUpiId,
          upiQrImage: nextQrImage,
          upiQrPublicId: nextQrPublicId,
          manualQrEnabled: nextEnabled,
        },
        $setOnInsert: { gymName: 'AlphaFit Gym' },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (uploaded?.public_id) {
      try {
        await imageUploadService.deleteImage(uploaded.public_id);
      } catch (cleanupError) {
        console.error('Failed to clean up unused UPI QR image:', cleanupError.message);
      }
    }
    throw error;
  }

  if (uploaded && settings?.upiQrPublicId && settings.upiQrPublicId !== uploaded.public_id) {
    try {
      await imageUploadService.deleteImage(settings.upiQrPublicId);
    } catch (error) {
      console.error('Failed to delete replaced UPI QR image:', error.message);
    }
  }

  return res.status(200).json({
    status: 'ok',
    message: 'Manual UPI payment settings updated.',
    config: {
      enabled: Boolean(settingsDocument.manualQrEnabled),
      upiId: settingsDocument.upiId,
      qrImage: settingsDocument.upiQrImage || null,
    },
  });
};

export const submitUpiPayment = async (req, res) => {
  const settings = await getGymSettings();
  if (!settings?.manualQrEnabled || !settings.upiId || !settings.upiQrImage) {
    return res.status(409).json({
      status: 'error',
      message: 'Manual UPI payments are currently unavailable.',
    });
  }

  const plan = await getPlanForPurchase(req.body.membershipPlanId);
  const amount = Number(plan.price);
  toPaise(amount);
  const submittedAmount = Number(req.body.amount);
  if (Math.round(submittedAmount * 100) !== Math.round(amount * 100)) {
    return res.status(400).json({
      status: 'error',
      message: 'Submitted amount does not match the current membership plan price.',
    });
  }

  const transactionId = req.body.transactionId.trim().toUpperCase();
  if (
    await Payment.exists({
      transactionId,
      paymentMethod: 'upi_qr',
    })
  ) {
    return res.status(409).json({
      status: 'error',
      message: 'This UTR/transaction ID has already been submitted.',
    });
  }

  const uploaded = await imageUploadService.uploadImage(req.file, {
    folder: 'alphafit/upi-payment-screenshots',
    authenticated: true,
  });

  try {
    const payment = await Payment.create({
      userId: req.auth.userId,
      membershipPlanId: plan._id,
      durationInDaysAtPurchase: plan.durationInDays,
      paymentMethod: 'upi_qr',
      amount,
      currency: 'INR',
      transactionId,
      upiApp: req.body.upiApp,
      paymentDate: new Date(req.body.paymentDate),
      screenshot: uploaded.secure_url,
      screenshotPublicId: uploaded.public_id,
      status: 'pending',
      auditHistory: [
        { action: 'created', details: 'Manual UPI payment submitted for admin verification.' },
      ],
    });
    await notifyManualPayment({ payment, outcome: 'pending' });

    return res.status(201).json({
      status: 'ok',
      message: 'Payment submitted. Membership will activate after admin verification.',
      payment: toPaymentResponse(payment),
    });
  } catch (error) {
    try {
      await imageUploadService.deleteImage(uploaded.public_id, { authenticated: true });
    } catch (cleanupError) {
      console.error('Failed to clean up unused payment screenshot:', cleanupError.message);
    }
    if (error.code === 11000) {
      return res.status(409).json({
        status: 'error',
        message: 'This UTR/transaction ID has already been submitted.',
      });
    }
    throw error;
  }
};

export const getMyPayments = async (req, res) => {
  const payments = await Payment.find({ userId: req.auth.userId })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('+screenshotPublicId');
  return res.status(200).json({
    status: 'ok',
    payments: payments.map((payment) => toPaymentResponse(payment, { includeScreenshot: true })),
  });
};

export const listAdminPayments = async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (!['pending', 'success', 'failed', 'cancelled', 'rejected'].includes(req.query.status)) {
      return res.status(400).json({ status: 'error', message: 'Invalid payment status.' });
    }
    filter.status = req.query.status;
  } else {
    filter.paymentMethod = 'upi_qr';
    filter.status = 'pending';
  }

  const payments = await Payment.find(filter)
    .sort({ createdAt: 1 })
    .limit(200)
    .populate('userId', 'fullName email phone')
    .populate('membershipPlanId', 'name durationInDays')
    .populate('verifiedBy', 'fullName email')
    .select('+screenshotPublicId');
  return res.status(200).json({
    status: 'ok',
    payments: payments.map((payment) =>
      toPaymentResponse(payment, { includeUser: true, includeScreenshot: true }),
    ),
  });
};

export const getAdminPayment = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.paymentId)) {
    return res.status(400).json({ status: 'error', message: 'paymentId must be a valid ID.' });
  }
  const payment = await Payment.findById(req.params.paymentId)
    .populate('userId', 'fullName email phone')
    .populate('membershipPlanId', 'name durationInDays')
    .populate('verifiedBy', 'fullName email')
    .select('+screenshotPublicId');
  if (!payment) {
    return res.status(404).json({ status: 'error', message: 'Payment not found.' });
  }
  return res.status(200).json({
    status: 'ok',
    payment: toPaymentResponse(payment, { includeUser: true, includeScreenshot: true }),
  });
};

export const approveAdminPayment = async (req, res) => {
  const payment = await Payment.findById(req.params.paymentId);
  if (!payment) {
    return res.status(404).json({ status: 'error', message: 'Payment not found.' });
  }
  if (payment.paymentMethod !== 'upi_qr') {
    return res.status(409).json({
      status: 'error',
      message: 'Razorpay payments are verified automatically by the provider.',
    });
  }
  const membership = await approveManualPayment({
    paymentId: payment._id,
    adminId: req.auth.userId,
  });
  const updatedPayment = await Payment.findById(payment._id)
    .populate('userId', 'fullName email phone')
    .populate('membershipPlanId', 'name durationInDays')
    .populate('verifiedBy', 'fullName email');
  return res.status(200).json({
    status: 'ok',
    message: 'Payment approved and membership activated.',
    payment: toPaymentResponse(updatedPayment, { includeUser: true }),
    membership: {
      id: membership.id,
      startDate: membership.startDate,
      endDate: membership.endDate,
      status: membership.status,
    },
  });
};

export const rejectAdminPayment = async (req, res) => {
  const payment = await rejectManualPayment({
    paymentId: req.params.paymentId,
    adminId: req.auth.userId,
    reason: req.body.reason,
  });
  return res.status(200).json({
    status: 'ok',
    message: 'Payment rejected.',
    payment: toPaymentResponse(payment),
  });
};
