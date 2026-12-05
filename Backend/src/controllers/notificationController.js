import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { runMembershipExpiryJob } from '../jobs/membershipExpiryJob.js';

const allowedStatuses = ['pending', 'sending', 'sent', 'failed', 'skipped', 'read'];
const allowedChannels = ['in_app', 'email', 'sms', 'whatsapp', 'push'];

export const listAdminNotifications = async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (!allowedStatuses.includes(req.query.status)) {
      return res.status(400).json({ status: 'error', message: 'Invalid notification status.' });
    }
    filter.status = req.query.status;
  }
  if (req.query.channel) {
    if (!allowedChannels.includes(req.query.channel)) {
      return res.status(400).json({ status: 'error', message: 'Invalid notification channel.' });
    }
    filter.channel = req.query.channel;
  }
  if (req.query.userId) {
    if (!mongoose.isValidObjectId(req.query.userId)) {
      return res.status(400).json({ status: 'error', message: 'userId must be a valid ID.' });
    }
    filter.userId = req.query.userId;
  }

  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 50);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ status: 'error', message: 'page must be positive and limit must be between 1 and 100.' });
  }

  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('userId', 'fullName email')
      .populate('membershipId', 'startDate endDate status')
      .lean(),
    Notification.countDocuments(filter),
  ]);
  return res.status(200).json({
    status: 'ok',
    notifications,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
};

export const triggerMembershipExpiryRun = async (_req, res) => {
  const result = await runMembershipExpiryJob();
  return res.status(200).json({
    status: 'ok',
    message: 'Membership expiry scan completed. Existing notification event keys were not sent again.',
    result,
  });
};
