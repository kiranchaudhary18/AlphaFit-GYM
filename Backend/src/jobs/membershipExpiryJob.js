import cron from 'node-cron';
import mongoose from 'mongoose';
import Membership from '../models/Membership.js';
import MembershipPlan from '../models/MembershipPlan.js';
import Notification from '../models/Notification.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { claimAndSendExpiryNotification } from '../services/notificationService.js';

const REMINDER_SCHEDULE = [
  {
    daysUntilExpiry: 7,
    templateKey: 'membership-expiry-reminder',
    title: 'Membership expires in 7 days',
    message: 'Your membership expires in 7 days. Renew to continue your training.',
  },
  {
    daysUntilExpiry: 3,
    templateKey: 'membership-expiry-reminder',
    title: 'Membership expires in 3 days',
    message: 'Your membership expires in 3 days. Renew to continue your training.',
  },
  {
    daysUntilExpiry: 1,
    templateKey: 'membership-expiry-reminder',
    title: 'Membership expires tomorrow',
    message: 'Your membership expires tomorrow. Renew to continue your training.',
  },
  {
    daysUntilExpiry: 0,
    templateKey: 'membership-expires-today',
    title: 'Membership expires today',
    message: 'Your membership expires today. Renew to continue your training.',
  },
  {
    daysUntilExpiry: -1,
    templateKey: 'membership-expired',
    title: 'Membership expired',
    message: 'Your membership has expired. Contact the gym to renew.',
  },
];
const ACCOUNT_RETENTION_DAYS = 30;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const getGymTimezone = () => {
  const timezone = process.env.GYM_TIMEZONE || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw new Error('GYM_TIMEZONE must be a valid IANA timezone, for example Asia/Kolkata.');
  }
  return timezone;
};

const getLocalDateParts = (date, timezone) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  return Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, Number(value)]));
};

const localMidnightAsUtc = (year, month, day, timezone) => {
  const target = Date.UTC(year, month - 1, day);
  let timestamp = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = getLocalDateParts(new Date(timestamp), timezone);
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day);
    const adjustment = target - represented;
    if (adjustment === 0) break;
    timestamp += adjustment;
  }
  return new Date(timestamp);
};

const expiryDayWindow = (now, daysUntilExpiry, timezone) => {
  const today = getLocalDateParts(now, timezone);
  const target = new Date(Date.UTC(today.year, today.month - 1, today.day + daysUntilExpiry));
  const start = localMidnightAsUtc(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
    target.getUTCDate(),
    timezone,
  );
  const next = new Date(Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate() + 1,
  ));
  const end = localMidnightAsUtc(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    timezone,
  );
  return { start, end };
};

const notificationEventKey = (membershipId, daysUntilExpiry) =>
  `membership:${membershipId}:expiry:${daysUntilExpiry}`;

export const runMembershipExpiryJob = async ({ now = new Date(), timezone = getGymTimezone() } = {}) => {
  const expiredResult = await Membership.updateMany(
    { status: { $in: ['active', 'scheduled'] }, endDate: { $lte: now } },
    { $set: { status: 'expired' } },
  );
  const activatedResult = await Membership.updateMany(
    { status: 'scheduled', startDate: { $lte: now }, endDate: { $gt: now } },
    { $set: { status: 'active' } },
  );
  const result = {
    expiredMemberships: expiredResult.modifiedCount || 0,
    activatedMemberships: activatedResult.modifiedCount || 0,
    examined: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
  };

  for (const reminder of REMINDER_SCHEDULE) {
    const { start, end } = expiryDayWindow(now, reminder.daysUntilExpiry, timezone);
    const statuses =
      reminder.daysUntilExpiry < 0
        ? ['expired']
        : ['active', 'scheduled', ...(reminder.daysUntilExpiry === 0 ? ['expired'] : [])];
    const memberships = await Membership.find({
      status: { $in: statuses },
      endDate: { $gte: start, $lt: end },
    }).lean();

    for (const membership of memberships) {
      result.examined += 1;
      const renewalExists = await Membership.exists({
        renewedFromMembershipId: membership._id,
        status: { $in: ['active', 'scheduled'] },
      });
      if (renewalExists) {
        result.skipped += 1;
        continue;
      }

      const [user, plan] = await Promise.all([
        User.findById(membership.userId).select('fullName email'),
        MembershipPlan.findById(membership.membershipPlanId).select('name'),
      ]);
      if (!user || !plan) {
        result.failed += 1;
        console.error(`Expiry reminder skipped: membership ${membership.id || membership._id} has a missing user or plan.`);
        continue;
      }

      const delivery = await claimAndSendExpiryNotification({
        membership,
        user,
        plan,
        eventKey: notificationEventKey(membership._id, reminder.daysUntilExpiry),
        templateKey: reminder.templateKey,
        title: reminder.title,
        message: reminder.message,
        timezone,
        scheduledAt: now,
      });
      if (delivery.sent) result.sent += 1;
      else if (delivery.failed) result.failed += 1;
      else result.skipped += 1;
    }
  }

  return result;
};

export const purgeExpiredMemberAccounts = async ({ now = new Date() } = {}) => {
  const cutoff = new Date(now.getTime() - ACCOUNT_RETENTION_DAYS * DAY_IN_MS);
  const candidateUserIds = await Membership.distinct('userId', {
    status: 'expired',
    endDate: { $lte: cutoff },
  });
  const result = {
    candidateAccounts: candidateUserIds.length,
    deletedAccounts: 0,
    skippedAccounts: 0,
    failedAccounts: 0,
  };

  for (const userId of candidateUserIds) {
    const session = await mongoose.startSession();
    let deleted = false;
    let skipped = false;

    try {
      await session.withTransaction(async () => {
        const lock = await User.updateOne(
          { _id: userId, role: 'user' },
          { $inc: { membershipRevision: 1 } },
          { session },
        );
        if (lock.matchedCount !== 1) {
          skipped = true;
          return;
        }

        const latestMembership = await Membership.findOne({ userId })
          .sort({ startDate: -1, createdAt: -1 })
          .session(session);
        if (
          !latestMembership ||
          latestMembership.status !== 'expired' ||
          latestMembership.endDate > cutoff
        ) {
          skipped = true;
          return;
        }

        const pendingPayment = await Payment.exists({ userId, status: 'pending' }).session(session);
        if (pendingPayment) {
          skipped = true;
          return;
        }

        await Membership.deleteMany({ userId }, { session });
        await Notification.deleteMany({ userId }, { session });
        const accountDeletion = await User.deleteOne(
          { _id: userId, role: 'user' },
          { session },
        );
        deleted = accountDeletion.deletedCount === 1;
      });

      if (deleted) result.deletedAccounts += 1;
      else if (skipped) result.skippedAccounts += 1;
    } catch (error) {
      result.failedAccounts += 1;
      console.error(`Expired member cleanup failed for account ${userId}:`, error);
    } finally {
      await session.endSession();
    }
  }

  return result;
};

export const startMembershipExpiryJob = () => {
  const timezone = getGymTimezone();
  const task = cron.schedule(
    '0 * * * *',
    async () => {
      try {
        const result = await runMembershipExpiryJob({ timezone });
        console.info('Membership expiry job completed:', result);
      } catch (error) {
        console.error('Membership expiry job failed:', error);
      }
    },
    { timezone, name: 'alphafit-membership-expiry' },
  );
  console.info(`Membership expiry job scheduled hourly (${timezone}).`);
  return task;
};

export const startExpiredMemberCleanupJob = () => {
  const timezone = getGymTimezone();
  const task = cron.schedule(
    '15 3 * * *',
    async () => {
      try {
        const result = await purgeExpiredMemberAccounts();
        console.info('Expired member account cleanup completed:', result);
      } catch (error) {
        console.error('Expired member account cleanup failed:', error);
      }
    },
    { timezone, name: 'alphafit-expired-member-cleanup' },
  );
  console.info(`Expired member account cleanup scheduled daily at 03:15 (${timezone}).`);
  return task;
};
