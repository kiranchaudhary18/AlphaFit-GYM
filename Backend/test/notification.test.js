import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { after, before, test } from 'node:test';
import app from '../src/app.js';
import {
  runMembershipExpiryJob,
  startMembershipExpiryJob,
} from '../src/jobs/membershipExpiryJob.js';
import Membership from '../src/models/Membership.js';
import MembershipPlan from '../src/models/MembershipPlan.js';
import Notification from '../src/models/Notification.js';
import Setting from '../src/models/Setting.js';
import User from '../src/models/User.js';
import { emailService } from '../src/services/emailService.js';

process.env.JWT_SECRET = 'notification-test-secret-not-for-production';
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';
process.env.GYM_TIMEZONE = 'Asia/Kolkata';
process.env.FRONTEND_URL = 'http://localhost:3000';

const original = {
  membershipFind: Membership.find,
  membershipExists: Membership.exists,
  membershipUpdateMany: Membership.updateMany,
  planFindById: MembershipPlan.findById,
  userFindById: User.findById,
  notificationFind: Notification.find,
  notificationFindOne: Notification.findOne,
  notificationFindOneAndUpdate: Notification.findOneAndUpdate,
  notificationUpdateOne: Notification.updateOne,
  notificationCountDocuments: Notification.countDocuments,
  settingFindOne: Setting.findOne,
  sendNotificationEmail: emailService.sendNotificationEmail,
};

const users = new Map();
const plans = new Map();
const memberships = new Map();
const notifications = new Map();
let emailFailureTemplate = '';
let emailSends = 0;
let server;
let baseUrl;
let adminId;
let memberId;

const idString = (value) => value?.toString();
const matches = (document, filter) =>
  Object.entries(filter).every(([field, expected]) => {
    if (field === '$or') return expected.some((condition) => matches(document, condition));
    const actual = document[field];
    if (
      expected &&
      typeof expected === 'object' &&
      !(expected instanceof Date) &&
      !mongoose.isValidObjectId(expected)
    ) {
      if ('$in' in expected && !expected.$in.some((item) => idString(item) === idString(actual))) return false;
      if ('$gte' in expected && !(actual >= expected.$gte)) return false;
      if ('$gt' in expected && !(actual > expected.$gt)) return false;
      if ('$lt' in expected && !(actual < expected.$lt)) return false;
      if ('$lte' in expected && !(actual <= expected.$lte)) return false;
      if ('$ne' in expected && actual === expected.$ne) return false;
      return Object.keys(expected).every((operator) =>
        ['$in', '$gte', '$gt', '$lt', '$lte', '$ne'].includes(operator));
    }
    return idString(actual) === idString(expected);
  });

class FakeQuery {
  constructor(resolve) {
    this.resolve = resolve;
    this.sortFields = null;
    this.offset = 0;
    this.maxItems = null;
  }

  select() { return this; }
  lean() { return this; }
  populate() { return this; }
  sort(fields) { this.sortFields = fields; return this; }
  skip(count) { this.offset = count; return this; }
  limit(count) { this.maxItems = count; return this; }

  async execute() {
    let value = await this.resolve();
    if (Array.isArray(value) && this.sortFields) {
      value = [...value].sort((a, b) => {
        for (const [field, direction] of Object.entries(this.sortFields)) {
          if (a[field] < b[field]) return -direction;
          if (a[field] > b[field]) return direction;
        }
        return 0;
      });
    }
    if (Array.isArray(value)) {
      value = value.slice(this.offset, this.maxItems === null ? undefined : this.offset + this.maxItems);
    }
    return value;
  }

  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

const makeMembership = ({
  endDate,
  status = 'active',
  startDate = new Date('2026-01-01T00:00:00.000Z'),
  renewedFromMembershipId = null,
}) => {
  const membership = {
    _id: new mongoose.Types.ObjectId(),
    userId: memberId,
    membershipPlanId: [...plans.keys()][0],
    startDate,
    endDate,
    status,
    renewedFromMembershipId,
  };
  membership.id = idString(membership._id);
  memberships.set(membership.id, membership);
  return membership;
};

const cookieFor = (id, role) => {
  const token = jwt.sign(
    { role, version: 0 },
    process.env.JWT_SECRET,
    {
      subject: idString(id),
      expiresIn: '1h',
      issuer: 'alphafit-gym-api',
      audience: 'alphafit-gym-client',
    },
  );
  return `alphafit_token=${token}`;
};

before(async () => {
  adminId = new mongoose.Types.ObjectId();
  memberId = new mongoose.Types.ObjectId();
  const planId = new mongoose.Types.ObjectId();
  users.set(idString(adminId), {
    _id: adminId,
    id: idString(adminId),
    role: 'admin',
    isBlocked: false,
    tokenVersion: 0,
    fullName: 'Gym Admin',
    email: 'admin@example.test',
  });
  users.set(idString(memberId), {
    _id: memberId,
    id: idString(memberId),
    role: 'user',
    isBlocked: false,
    tokenVersion: 0,
    fullName: 'Gym Member',
    email: 'member@example.test',
  });
  plans.set(idString(planId), { _id: planId, id: idString(planId), name: 'Monthly Plan' });

  Membership.find = (filter) => new FakeQuery(() =>
    [...memberships.values()].filter((item) => matches(item, filter)));
  Membership.exists = async (filter) =>
    [...memberships.values()].some((item) => matches(item, filter)) ? { _id: true } : null;
  Membership.updateMany = async (filter, update) => {
    let modifiedCount = 0;
    for (const membership of memberships.values()) {
      if (matches(membership, filter)) {
        Object.assign(membership, update.$set);
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  };
  MembershipPlan.findById = (id) => new FakeQuery(() => plans.get(idString(id)) || null);
  User.findById = (id) => new FakeQuery(() => users.get(idString(id)) || null);
  Setting.findOne = () => new FakeQuery(() => ({
    gymName: 'AlphaFit Gym',
    notificationSettings: { email: true },
  }));
  Notification.findOneAndUpdate = async (filter, update, options = {}) => {
    let notification = [...notifications.values()].find((item) => matches(item, filter));
    if (!notification) {
      if (!options.upsert) return null;
      notification = {
        ...update.$setOnInsert,
        ...update.$set,
        _id: new mongoose.Types.ObjectId(),
        id: undefined,
        status: 'pending',
        attemptCount: 0,
        createdAt: new Date(),
      };
      notification.id = idString(notification._id);
      notifications.set(notification.eventKey, notification);
    } else {
      Object.assign(notification, update.$set || {});
      for (const [field, amount] of Object.entries(update.$inc || {})) {
        notification[field] = (notification[field] || 0) + amount;
      }
    }
    return notification;
  };
  Notification.findOne = (filter) =>
    new FakeQuery(() => [...notifications.values()].find((item) => matches(item, filter)) || null);
  Notification.updateOne = async (filter, update) => {
    const notification = [...notifications.values()].find((item) => matches(item, filter));
    if (!notification) return { matchedCount: 0 };
    Object.assign(notification, update.$set || {});
    for (const [field, amount] of Object.entries(update.$inc || {})) {
      notification[field] = (notification[field] || 0) + amount;
    }
    return { matchedCount: 1 };
  };
  Notification.find = (filter) => new FakeQuery(() =>
    [...notifications.values()].filter((item) => matches(item, filter)));
  Notification.countDocuments = async (filter) =>
    [...notifications.values()].filter((item) => matches(item, filter)).length;
  emailService.sendNotificationEmail = async ({ templateKey }) => {
    emailSends += 1;
    if (templateKey === emailFailureTemplate) throw new Error('SMTP unavailable in test.');
  };

  server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  Membership.find = original.membershipFind;
  Membership.exists = original.membershipExists;
  Membership.updateMany = original.membershipUpdateMany;
  MembershipPlan.findById = original.planFindById;
  User.findById = original.userFindById;
  Notification.find = original.notificationFind;
  Notification.findOne = original.notificationFindOne;
  Notification.findOneAndUpdate = original.notificationFindOneAndUpdate;
  Notification.updateOne = original.notificationUpdateOne;
  Notification.countDocuments = original.notificationCountDocuments;
  Setting.findOne = original.settingFindOne;
  emailService.sendNotificationEmail = original.sendNotificationEmail;
});

test('expiry reminders follow local dates, expire records, suppress renewals, and are idempotent', async () => {
  const now = new Date('2026-11-29T04:30:00.000Z');
  const endDateForDay = (dayOffset) => new Date(Date.UTC(2026, 10, 29 + dayOffset, 12));
  const sevenDays = makeMembership({ endDate: endDateForDay(7) });
  makeMembership({
    endDate: endDateForDay(37),
    status: 'scheduled',
    startDate: endDateForDay(7),
    renewedFromMembershipId: sevenDays._id,
  });
  makeMembership({ endDate: endDateForDay(3) });
  makeMembership({ endDate: endDateForDay(1) });
  makeMembership({ endDate: endDateForDay(0) });
  const previousDay = makeMembership({ endDate: endDateForDay(-1) });
  const scheduledNow = makeMembership({
    endDate: endDateForDay(10),
    status: 'scheduled',
    startDate: new Date('2026-11-28T00:00:00.000Z'),
  });
  emailFailureTemplate = 'membership-expiry-reminder';

  const firstRun = await runMembershipExpiryJob({ now, timezone: 'Asia/Kolkata' });
  assert.equal(firstRun.expiredMemberships, 1);
  assert.equal(firstRun.activatedMemberships, 1);
  assert.equal(scheduledNow.status, 'active');
  assert.equal(previousDay.status, 'expired');
  assert.equal(firstRun.examined, 5);
  assert.equal(firstRun.sent, 2, JSON.stringify(firstRun));
  assert.equal(firstRun.failed, 2);
  assert.equal(firstRun.skipped, 1);
  assert.equal(notifications.size, 4);
  assert.equal([...notifications.values()].filter((item) => item.status === 'failed').length, 2);

  const duplicateRun = await runMembershipExpiryJob({ now, timezone: 'Asia/Kolkata' });
  assert.equal(duplicateRun.sent, 0, JSON.stringify({
    result: duplicateRun,
    notifications: [...notifications.values()].map(({ eventKey, status, lastAttemptAt, attemptCount }) => ({
      eventKey, status, lastAttemptAt, attemptCount,
    })),
  }));
  assert.equal(notifications.size, 4);

  emailFailureTemplate = '';
  for (const notification of notifications.values()) {
    if (notification.status === 'failed') {
      notification.lastAttemptAt = new Date(Date.now() - 2 * 60 * 60 * 1000);
    }
  }
  const retryRun = await runMembershipExpiryJob({
    now: new Date(now.getTime() + 60 * 60 * 1000),
    timezone: 'Asia/Kolkata',
  });
  assert.equal(retryRun.sent, 2, JSON.stringify(retryRun));
  assert.equal(notifications.size, 4);
  assert.equal([...notifications.values()].filter((item) => item.status === 'sent').length, 4);
});

test('hourly cron scheduler accepts the configured gym timezone', () => {
  const task = startMembershipExpiryJob();
  assert.ok(task);
  task.stop();
});

test('admin notification history and manual expiry scan require admin access', async () => {
  const origin = 'http://localhost:3000';
  const adminCookie = cookieFor(adminId, 'admin');
  const userCookie = cookieFor(memberId, 'user');
  const history = await fetch(`${baseUrl}/api/admin/notifications?limit=10`, {
    headers: { cookie: adminCookie },
  });
  assert.equal(history.status, 200);
  const historyBody = await history.json();
  assert.ok(Array.isArray(historyBody.notifications));
  assert.equal(historyBody.pagination.limit, 10);

  const forbidden = await fetch(`${baseUrl}/api/admin/notifications/membership-expiry/run`, {
    method: 'POST',
    headers: { cookie: userCookie, origin },
  });
  assert.equal(forbidden.status, 403);

  const manualRun = await fetch(`${baseUrl}/api/admin/notifications/membership-expiry/run`, {
    method: 'POST',
    headers: { cookie: adminCookie, origin },
  });
  assert.equal(manualRun.status, 200);
  const manualBody = await manualRun.json();
  assert.equal(typeof manualBody.result.expiredMemberships, 'number');
});
