import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, test } from 'node:test';
import Membership from '../src/models/Membership.js';
import Notification from '../src/models/Notification.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';
import { purgeExpiredMemberAccounts } from '../src/jobs/membershipExpiryJob.js';

const original = {
  startSession: mongoose.startSession,
  membershipDistinct: Membership.distinct,
  membershipFindOne: Membership.findOne,
  membershipDeleteMany: Membership.deleteMany,
  notificationDeleteMany: Notification.deleteMany,
  paymentExists: Payment.exists,
  userUpdateOne: User.updateOne,
  userDeleteOne: User.deleteOne,
};

const eligibleUserId = new mongoose.Types.ObjectId();
const renewedUserId = new mongoose.Types.ObjectId();
const pendingPaymentUserId = new mongoose.Types.ObjectId();
const expiredDate = new Date('2026-01-01T00:00:00.000Z');
const latestByUser = new Map([
  [eligibleUserId.toString(), { status: 'expired', endDate: expiredDate }],
  [renewedUserId.toString(), { status: 'active', endDate: new Date('2026-03-01T00:00:00.000Z') }],
  [pendingPaymentUserId.toString(), { status: 'expired', endDate: expiredDate }],
]);
const deletedMembershipUsers = [];
const deletedNotificationUsers = [];
const deletedAccounts = [];

Membership.distinct = async () => [eligibleUserId, renewedUserId, pendingPaymentUserId];
Membership.findOne = (filter) => ({
  sort() {
    return this;
  },
  session: async () => latestByUser.get(filter.userId.toString()),
});
Membership.deleteMany = async (filter) => {
  deletedMembershipUsers.push(filter.userId.toString());
  return { deletedCount: 1 };
};
Notification.deleteMany = async (filter) => {
  deletedNotificationUsers.push(filter.userId.toString());
  return { deletedCount: 1 };
};
Payment.exists = (filter) => ({
  session: async () => filter.userId.toString() === pendingPaymentUserId.toString(),
});
User.updateOne = async () => ({ matchedCount: 1 });
User.deleteOne = async (filter) => {
  deletedAccounts.push(filter._id.toString());
  return { deletedCount: 1 };
};
mongoose.startSession = async () => ({
  withTransaction: async (operation) => operation(),
  endSession: async () => {},
});

after(() => {
  mongoose.startSession = original.startSession;
  Membership.distinct = original.membershipDistinct;
  Membership.findOne = original.membershipFindOne;
  Membership.deleteMany = original.membershipDeleteMany;
  Notification.deleteMany = original.notificationDeleteMany;
  Payment.exists = original.paymentExists;
  User.updateOne = original.userUpdateOne;
  User.deleteOne = original.userDeleteOne;
});

test('purges only accounts whose latest membership expired over 30 days ago', async () => {
  const result = await purgeExpiredMemberAccounts({
    now: new Date('2026-02-01T00:00:00.000Z'),
  });

  assert.deepEqual(result, {
    candidateAccounts: 3,
    deletedAccounts: 1,
    skippedAccounts: 2,
    failedAccounts: 0,
  });
  assert.deepEqual(deletedMembershipUsers, [eligibleUserId.toString()]);
  assert.deepEqual(deletedNotificationUsers, [eligibleUserId.toString()]);
  assert.deepEqual(deletedAccounts, [eligibleUserId.toString()]);
});
