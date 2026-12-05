import mongoose from 'mongoose';
import Membership from '../models/Membership.js';
import MembershipPlan from '../models/MembershipPlan.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { notifyManualPayment, notifyVerifiedPayment } from './notificationService.js';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const runInTransaction = async (operation) => {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const lockUserMemberships = async (userId, session) => {
  const result = await User.updateOne(
    { _id: userId },
    { $inc: { membershipRevision: 1 } },
    { session },
  );
  if (result.matchedCount !== 1) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }
};

const getLatestUnexpiredMembership = (userId, session, now) =>
  Membership.findOne({
    userId,
    status: { $in: ['active', 'scheduled'] },
    endDate: { $gt: now },
  })
    .sort({ endDate: -1, startDate: -1 })
    .session(session);

const normalizeMembershipStatuses = async (userId, session, now) => {
  const options = session ? { session } : {};
  const scope = userId ? { userId } : {};

  await Membership.updateMany(
    { ...scope, status: 'active', endDate: { $lte: now } },
    { $set: { status: 'expired' } },
    options,
  );
  await Membership.updateMany(
    { ...scope, status: 'scheduled', endDate: { $lte: now } },
    { $set: { status: 'expired' } },
    options,
  );
  await Membership.updateMany(
    { ...scope, status: 'scheduled', startDate: { $lte: now }, endDate: { $gt: now } },
    { $set: { status: 'active' } },
    options,
  );
};

const calculateNextDates = (latestMembership, durationInDays, now) => {
  const startDate =
    latestMembership && latestMembership.endDate > now
      ? new Date(latestMembership.endDate)
      : now;
  const endDate = new Date(startDate.getTime() + durationInDays * DAY_IN_MS);

  return {
    startDate,
    endDate,
    status: startDate > now ? 'scheduled' : 'active',
  };
};

const assertPlanDuration = (durationInDays) => {
  if (!Number.isInteger(durationInDays) || durationInDays < 1 || durationInDays > 36500) {
    const error = new Error('Membership plan duration is unavailable or invalid.');
    error.statusCode = 409;
    throw error;
  }
};

const getExistingPaymentMembership = async (payment, session) => {
  if (!payment.membershipId) {
    return null;
  }
  const membership = await Membership.findById(payment.membershipId).session(session);
  if (!membership) {
    throw new Error('Payment references a membership that does not exist.');
  }
  return membership;
};

const createMembershipForPayment = async (payment, session) => {
  const existing = await getExistingPaymentMembership(payment, session);
  if (existing) {
    return existing;
  }
  assertPlanDuration(payment.durationInDaysAtPurchase);
  await lockUserMemberships(payment.userId, session);

  const now = new Date();
  await normalizeMembershipStatuses(payment.userId, session, now);
  const latestMembership = await getLatestUnexpiredMembership(payment.userId, session, now);
  const dates = calculateNextDates(latestMembership, payment.durationInDaysAtPurchase, now);
  const [membership] = await Membership.create(
    [
      {
        userId: payment.userId,
        membershipPlanId: payment.membershipPlanId,
        paymentId: payment._id,
        renewedFromMembershipId: latestMembership?._id,
        activationSource: 'payment',
        ...dates,
      },
    ],
    { session },
  );

  payment.membershipId = membership._id;
  await payment.save({ session });
  return membership;
};

const assertPaymentNotAlreadySettled = (payment) => {
  if (payment.membershipId || payment.status === 'success') {
    return false;
  }
  if (!['pending', 'failed', 'cancelled'].includes(payment.status)) {
    const error = new Error('This payment cannot be approved in its current state.');
    error.statusCode = 409;
    throw error;
  }
  return true;
};

export const confirmRazorpayPayment = async ({ paymentId, razorpayPaymentId }) => {
  const membership = await runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      const error = new Error('Payment not found.');
      error.statusCode = 404;
      throw error;
    }
    if (payment.paymentMethod !== 'razorpay') {
      const error = new Error('Payment is not a Razorpay payment.');
      error.statusCode = 409;
      throw error;
    }

    if (payment.membershipId) {
      if (payment.razorpayPaymentId !== razorpayPaymentId) {
        const error = new Error('This order was already completed with a different payment.');
        error.statusCode = 409;
        throw error;
      }
      return getExistingPaymentMembership(payment, session);
    }
    if (payment.status === 'success') {
      if (payment.razorpayPaymentId !== razorpayPaymentId || !payment.verifiedAt) {
        const error = new Error('Payment is already settled with different details.');
        error.statusCode = 409;
        throw error;
      }
    } else {
      assertPaymentNotAlreadySettled(payment);
      payment.status = 'success';
      payment.razorpayPaymentId = razorpayPaymentId;
      payment.transactionId = razorpayPaymentId;
      payment.paymentDate = new Date();
      payment.verifiedAt = new Date();
      payment.auditHistory.push({
        action: 'verified',
        details: 'Razorpay signature and captured payment were verified.',
      });
      await payment.save({ session });
    }
    return createMembershipForPayment(payment, session);
  });
  await notifyVerifiedPayment(paymentId);
  return membership;
};

export const approveManualPayment = async ({ paymentId, adminId }) => {
  const membership = await runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      const error = new Error('Payment not found.');
      error.statusCode = 404;
      throw error;
    }
    if (payment.paymentMethod !== 'upi_qr') {
      const error = new Error('Only manual UPI payments can be approved here.');
      error.statusCode = 409;
      throw error;
    }
    if (idString(payment.userId) === idString(adminId)) {
      const error = new Error('You cannot approve your own payment.');
      error.statusCode = 403;
      throw error;
    }

    const existing = await getExistingPaymentMembership(payment, session);
    if (existing) {
      return existing;
    }
    if (payment.status !== 'pending') {
      const error = new Error('Only pending manual payments can be approved.');
      error.statusCode = 409;
      throw error;
    }

    const admin = await User.findById(adminId).session(session);
    if (admin?.role !== 'admin') {
      const error = new Error('An admin is required to approve a manual payment.');
      error.statusCode = 403;
      throw error;
    }

    payment.status = 'success';
    payment.verifiedBy = adminId;
    payment.verifiedAt = new Date();
    payment.auditHistory.push({
      action: 'verified',
      actorId: adminId,
      details: 'Admin confirmed receipt against the bank/UPI transaction.',
    });
    await payment.save({ session });
    return createMembershipForPayment(payment, session);
  });
  const payment = await Payment.findById(paymentId);
  await notifyManualPayment({ payment, outcome: 'approved' });
  return membership;
};

export const rejectManualPayment = async ({ paymentId, adminId, reason }) => {
  const payment = await runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      const error = new Error('Payment not found.');
      error.statusCode = 404;
      throw error;
    }
    if (payment.paymentMethod !== 'upi_qr') {
      const error = new Error('Only manual UPI payments can be rejected here.');
      error.statusCode = 409;
      throw error;
    }
    if (idString(payment.userId) === idString(adminId)) {
      const error = new Error('You cannot reject your own payment.');
      error.statusCode = 403;
      throw error;
    }
    if (payment.status !== 'pending' || payment.membershipId) {
      const error = new Error('Only pending manual payments can be rejected.');
      error.statusCode = 409;
      throw error;
    }

    payment.status = 'rejected';
    payment.verifiedBy = adminId;
    payment.verifiedAt = new Date();
    payment.rejectionReason = reason.trim();
    payment.auditHistory.push({
      action: 'rejected',
      actorId: adminId,
      details: reason.trim(),
    });
    await payment.save({ session });
    return payment;
  });
  await notifyManualPayment({ payment, outcome: 'rejected', rejectionReason: reason.trim() });
  return payment;
};

export const markRazorpayPaymentFailed = ({ paymentId, razorpayPaymentId, details }) =>
  runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) return null;
    if (payment.paymentMethod !== 'razorpay' || payment.status === 'success') return payment;

    payment.status = 'failed';
    if (razorpayPaymentId) {
      payment.razorpayPaymentId = razorpayPaymentId;
    }
    payment.auditHistory.push({
      action: 'failed',
      details: details?.slice(0, 500) || 'Razorpay reported a failed payment attempt.',
    });
    await payment.save({ session });
    return payment;
  });

export const cancelRazorpayPayment = ({ paymentId, userId }) =>
  runInTransaction(async (session) => {
    const payment = await Payment.findOne({
      _id: paymentId,
      userId,
      paymentMethod: 'razorpay',
    }).session(session);
    if (!payment) {
      const error = new Error('Payment not found.');
      error.statusCode = 404;
      throw error;
    }
    if (payment.status === 'cancelled') return payment;
    if (payment.status !== 'pending' || payment.membershipId) {
      const error = new Error('Only pending Razorpay payments can be cancelled.');
      error.statusCode = 409;
      throw error;
    }
    payment.status = 'cancelled';
    payment.auditHistory.push({
      action: 'cancelled',
      details: 'User closed or cancelled Razorpay checkout; awaiting no payment.',
    });
    await payment.save({ session });
    return payment;
  });

export const activateMembershipFromVerifiedPayment = (paymentId) =>
  runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      const error = new Error('Payment not found.');
      error.statusCode = 404;
      throw error;
    }
    const verifiedAt = payment.verifiedAt ? new Date(payment.verifiedAt) : null;
    if (
      payment.status !== 'success' ||
      !verifiedAt ||
      Number.isNaN(verifiedAt.getTime()) ||
      verifiedAt > new Date() ||
      (payment.paymentMethod === 'upi_qr' && !payment.verifiedBy)
    ) {
      const error = new Error('Only successfully verified payments can activate memberships.');
      error.statusCode = 409;
      throw error;
    }
    return createMembershipForPayment(payment, session);
  });

const idString = (value) => value?.toString();

export const createManualMembership = ({ userId, membershipPlanId, adminId }) =>
  runInTransaction(async (session) => {
    const plan = await MembershipPlan.findOne({
      _id: membershipPlanId,
      isActive: true,
    }).session(session);
    if (!plan) {
      const error = new Error('Active membership plan not found.');
      error.statusCode = 404;
      throw error;
    }

    assertPlanDuration(plan.durationInDays);
    await lockUserMemberships(userId, session);
    const now = new Date();
    await normalizeMembershipStatuses(userId, session, now);
    const latestMembership = await getLatestUnexpiredMembership(userId, session, now);
    const dates = calculateNextDates(latestMembership, plan.durationInDays, now);
    const [membership] = await Membership.create(
      [
        {
          userId,
          membershipPlanId: plan._id,
          createdBy: adminId,
          renewedFromMembershipId: latestMembership?._id,
          activationSource: 'admin_manual',
          ...dates,
        },
      ],
      { session },
    );

    return membership;
  });

export const extendMembership = ({ membershipId, adminId }) =>
  runInTransaction(async (session) => {
    const sourceMembership = await Membership.findById(membershipId).session(session);
    if (!sourceMembership) {
      const error = new Error('Membership not found.');
      error.statusCode = 404;
      throw error;
    }

    const plan = await MembershipPlan.findById(sourceMembership.membershipPlanId).session(session);
    assertPlanDuration(plan?.durationInDays);
    await lockUserMemberships(sourceMembership.userId, session);

    const now = new Date();
    await normalizeMembershipStatuses(sourceMembership.userId, session, now);
    const latestMembership = await getLatestUnexpiredMembership(
      sourceMembership.userId,
      session,
      now,
    );
    const dates = calculateNextDates(latestMembership, plan.durationInDays, now);
    const [membership] = await Membership.create(
      [
        {
          userId: sourceMembership.userId,
          membershipPlanId: plan._id,
          createdBy: adminId,
          renewedFromMembershipId: latestMembership?._id,
          activationSource: 'admin_extension',
          ...dates,
        },
      ],
      { session },
    );

    return membership;
  });

export const cancelMembership = ({ membershipId, adminId, reason }) =>
  runInTransaction(async (session) => {
    const sourceMembership = await Membership.findById(membershipId).session(session);
    if (!sourceMembership) {
      const error = new Error('Membership not found.');
      error.statusCode = 404;
      throw error;
    }

    await lockUserMemberships(sourceMembership.userId, session);
    const now = new Date();
    await normalizeMembershipStatuses(sourceMembership.userId, session, now);
    const membership = await Membership.findById(membershipId).session(session);

    if (
      !membership ||
      !['pending', 'active', 'scheduled'].includes(membership.status) ||
      (membership.status !== 'pending' && membership.endDate <= now)
    ) {
      const error = new Error('Only pending, active, or scheduled memberships can be cancelled.');
      error.statusCode = 409;
      throw error;
    }

    membership.status = 'cancelled';
    membership.cancelledBy = adminId;
    membership.cancelledAt = now;
    if (reason) {
      membership.cancellationReason = reason.trim();
    }
    await membership.save({ session });

    return membership;
  });

export const refreshMembershipStatuses = async (userId) => {
  await normalizeMembershipStatuses(userId, null, new Date());
};
