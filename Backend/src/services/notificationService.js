import mongoose from 'mongoose';
import MembershipPlan from '../models/MembershipPlan.js';
import Notification from '../models/Notification.js';
import Payment from '../models/Payment.js';
import Setting from '../models/Setting.js';
import User from '../models/User.js';
import { emailService } from './emailService.js';

const MAX_DELIVERY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 60 * 60 * 1000;
const SENDING_LEASE_MS = 15 * 60 * 1000;
const idString = (value) => value?.toString();

const getGymName = async () => {
  const settings = await Setting.findOne({ settingKey: 'gym' }).select('gymName notificationSettings');
  return {
    gymName: settings?.gymName || 'AlphaFit Gym',
    emailEnabled: settings?.notificationSettings?.email !== false,
  };
};

const persistNotification = async (fields) => {
  try {
    return await Notification.findOneAndUpdate(
      { eventKey: fields.eventKey },
      { $setOnInsert: fields },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return Notification.findOne({ eventKey: fields.eventKey });
  }
};

const deliverNotification = async (notification, { emailEnabled, timezone, templateData }) => {
  if (notification.status === 'sent' || notification.status === 'skipped') {
    return { sent: false, skipped: true };
  }
  if (notification.attemptCount >= MAX_DELIVERY_ATTEMPTS) {
    return { sent: false, skipped: true };
  }

  const now = new Date();
  const retryBefore = new Date(now.getTime() - RETRY_DELAY_MS);
  const staleSendingBefore = new Date(now.getTime() - SENDING_LEASE_MS);
  const claimed = await Notification.findOneAndUpdate(
    {
      _id: notification._id,
      status: { $in: ['pending', 'failed', 'sending'] },
      attemptCount: { $lt: MAX_DELIVERY_ATTEMPTS },
      $or: [
        { lastAttemptAt: null },
        { lastAttemptAt: { $lte: retryBefore }, status: { $ne: 'sending' } },
        { lastAttemptAt: { $lte: staleSendingBefore }, status: 'sending' },
      ],
    },
    {
      $set: { status: 'sending', lastAttemptAt: now, lastError: '' },
      $inc: { attemptCount: 1 },
    },
    { new: true },
  );

  if (!claimed) return { sent: false, skipped: true };
  if (!emailEnabled) {
    await Notification.updateOne(
      { _id: claimed._id, status: 'sending' },
      { $set: { status: 'skipped', lastError: 'Email notifications are disabled in gym settings.' } },
    );
    return { sent: false, skipped: true };
  }

  try {
    await emailService.sendNotificationEmail({
      email: claimed.recipient,
      templateKey: claimed.templateKey,
      data: { ...templateData, timezone },
    });
    await Notification.updateOne(
      { _id: claimed._id, status: 'sending' },
      { $set: { status: 'sent', sentAt: new Date(), lastError: '' } },
    );
    return { sent: true, skipped: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown email delivery error.';
    await Notification.updateOne(
      { _id: claimed._id, status: 'sending' },
      { $set: { status: 'failed', lastError: message.slice(0, 1000) } },
    );
    console.error(`Notification email delivery failed (${claimed.eventKey}):`, message);
    return { sent: false, skipped: false, failed: true };
  }
};

export const createUserEmailNotification = async ({
  userId,
  eventKey,
  templateKey,
  title,
  message,
  type = 'payment_update',
  membershipId = null,
  scheduledAt = new Date(),
  templateData = {},
  timezone = process.env.GYM_TIMEZONE || 'Asia/Kolkata',
}) => {
  if (!mongoose.isValidObjectId(userId)) throw new Error('A valid user ID is required for notifications.');
  const [user, gym] = await Promise.all([
    User.findById(userId).select('fullName email'),
    getGymName(),
  ]);
  if (!user) throw new Error('Cannot create a notification for a missing user.');
  const notification = await persistNotification({
    userId: user._id,
    membershipId,
    eventKey,
    templateKey,
    recipient: user.email,
    title,
    message,
    type,
    channel: 'email',
    status: 'pending',
    scheduledAt,
  });
  if (!notification) throw new Error(`Notification record could not be loaded (${eventKey}).`);

  const outcome = await deliverNotification(notification, {
    emailEnabled: gym.emailEnabled,
    timezone,
    templateData: {
      memberName: user.fullName,
      gymName: gym.gymName,
      ...templateData,
    },
  });
  return { notification, ...outcome };
};

export const notifyVerifiedPayment = async (paymentId) => {
  const payment = await Payment.findById(paymentId);
  if (!payment || payment.status !== 'success' || !payment.verifiedAt || !payment.membershipId) {
    return null;
  }
  const plan = await MembershipPlan.findById(payment.membershipPlanId).select('name');
  return createUserEmailNotification({
    userId: payment.userId,
    membershipId: payment.membershipId,
    eventKey: `payment:${idString(payment._id)}:successful`,
    templateKey: 'payment-successful',
    title: 'Payment successful',
    message: 'Your payment has been verified and your membership has been recorded.',
    templateData: {
      planName: plan?.name,
      amount: payment.amount,
      currency: payment.currency,
    },
  });
};

export const notifyManualPayment = async ({ payment, outcome, rejectionReason = '' }) => {
  const plan = await MembershipPlan.findById(payment.membershipPlanId).select('name');
  const templates = {
    pending: {
      templateKey: 'manual-qr-payment-pending',
      title: 'UPI payment submitted',
      message: 'Your UPI payment is pending admin verification. Membership is not active yet.',
    },
    approved: {
      templateKey: 'manual-qr-payment-approved',
      title: 'UPI payment verified',
      message: 'Your UPI payment has been verified and your membership has been recorded.',
    },
    rejected: {
      templateKey: 'manual-qr-payment-rejected',
      title: 'UPI payment needs your attention',
      message: `Your UPI payment was rejected: ${rejectionReason}`,
    },
  };
  const template = templates[outcome];
  if (!template) throw new Error(`Unsupported manual payment notification outcome: ${outcome}`);

  return createUserEmailNotification({
    userId: payment.userId,
    membershipId: payment.membershipId,
    eventKey: `payment:${idString(payment._id)}:manual-${outcome}`,
    ...template,
    templateData: {
      planName: plan?.name,
      transactionId: payment.transactionId,
      rejectionReason,
    },
  });
};

export const claimAndSendExpiryNotification = async ({
  membership,
  user,
  plan,
  eventKey,
  templateKey,
  title,
  message,
  timezone,
  scheduledAt,
}) =>
  createUserEmailNotification({
    userId: user._id,
    membershipId: membership._id,
    eventKey,
    templateKey,
    title,
    message,
    type: 'membership_reminder',
    timezone,
    scheduledAt,
    templateData: {
      planName: plan?.name,
      endDate: membership.endDate,
    },
  });
