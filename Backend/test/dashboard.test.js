import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { after, before, test } from 'node:test';
import app from '../src/app.js';
import Membership from '../src/models/Membership.js';
import MembershipPlan from '../src/models/MembershipPlan.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';

process.env.JWT_SECRET = 'dashboard-test-secret-not-for-production';
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';

const original = {
  userFindById: User.findById,
  userFind: User.find,
  userCountDocuments: User.countDocuments,
  membershipFind: Membership.find,
  membershipCountDocuments: Membership.countDocuments,
  membershipAggregate: Membership.aggregate,
  paymentFind: Payment.find,
  paymentCountDocuments: Payment.countDocuments,
  paymentAggregate: Payment.aggregate,
};

let server;
let baseUrl;
let adminId;
let memberId;
const observedPaymentPipelines = [];
const observedPaymentFilters = [];

class FakeQuery {
  constructor(value) { this.value = value; }
  select() { return this; }
  sort() { return this; }
  skip() { return this; }
  limit() { return this; }
  populate() { return this; }
  lean() { return this; }
  then(resolve, reject) { return Promise.resolve(this.value).then(resolve, reject); }
}

const tokenCookie = (id, role) => {
  const token = jwt.sign(
    { role, version: 0 },
    process.env.JWT_SECRET,
    {
      subject: id.toString(),
      expiresIn: '1h',
      issuer: 'alphafit-gym-api',
      audience: 'alphafit-gym-client',
    },
  );
  return `alphafit_token=${token}`;
};

const getJson = async (path, cookie) => {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { cookie },
  });
  return { response, data: await response.json() };
};

before(async () => {
  adminId = new mongoose.Types.ObjectId();
  memberId = new mongoose.Types.ObjectId();
  User.findById = (id) => new FakeQuery(
    id.toString() === adminId.toString()
      ? { _id: adminId, role: 'admin', isBlocked: false, tokenVersion: 0 }
      : id.toString() === memberId.toString()
        ? { _id: memberId, role: 'user', isBlocked: false, tokenVersion: 0 }
        : null,
  );
  User.countDocuments = async (filter) => {
    if (filter.createdAt) {
      assert.ok(filter.createdAt.$gte instanceof Date);
      return 17;
    }
    return 41;
  };
  User.find = () => new FakeQuery([
    { _id: memberId, fullName: 'Recent Member', email: 'member@example.test' },
  ]);
  Membership.countDocuments = async (filter) => {
    if (filter.status === 'active') return 9;
    if (filter.status === 'expired') return 4;
    if (filter.status === 'upi_qr') return 0;
    return 3;
  };
  Membership.find = () => new FakeQuery([
    { userId: { fullName: 'Member' }, membershipPlanId: { name: 'Monthly' }, status: 'active' },
  ]);
  Membership.aggregate = async (pipeline) => {
    if (pipeline.some((stage) => stage.$lookup)) {
      return [{ membershipPlanId: new mongoose.Types.ObjectId(), planName: 'Monthly', memberships: 8 }];
    }
    return [{ status: 'active', count: 9 }, { status: 'expired', count: 4 }];
  };
  Payment.countDocuments = async (filter) => {
    observedPaymentFilters.push(filter);
    return filter.status === 'pending' ? 3 : 2;
  };
  Payment.aggregate = async (pipeline) => {
    observedPaymentPipelines.push(pipeline);
    if (pipeline.some((stage) => stage.$count)) return [{ count: 5 }];
    const projection = pipeline.find((stage) => stage.$project?.month)?.$project;
    if (projection) {
      return projection.payments
        ? [{ month: '2026-01', revenue: 1500, payments: 5 }]
        : [{ month: '2026-01', revenue: 1500 }];
    }
    if (pipeline.some((stage) => stage.$group?._id === null && stage.$group.amount)) {
      return [{ amount: 1500 }];
    }
    if (pipeline.some((stage) => stage.$group?._id === null)) {
      return [{ revenue: 1500, payments: 5 }];
    }
    return [{ month: '2026-01', revenue: 1500, payments: 5 }];
  };
  Payment.find = (filter) => {
    observedPaymentFilters.push(filter);
    return new FakeQuery([{ status: 'success', amount: 300, currency: 'INR' }]);
  };

  server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  User.findById = original.userFindById;
  User.find = original.userFind;
  User.countDocuments = original.userCountDocuments;
  Membership.find = original.membershipFind;
  Membership.countDocuments = original.membershipCountDocuments;
  Membership.aggregate = original.membershipAggregate;
  Payment.find = original.paymentFind;
  Payment.countDocuments = original.paymentCountDocuments;
  Payment.aggregate = original.paymentAggregate;
});

test('admin dashboard APIs expose date-filtered verified revenue and paginated lists', async () => {
  const adminCookie = tokenCookie(adminId, 'admin');
  const userCookie = tokenCookie(memberId, 'user');
  const range = 'from=2026-01-01&to=2026-01-31';

  const forbidden = await getJson('/api/dashboard/stats', userCookie);
  assert.equal(forbidden.response.status, 403);

  const stats = await getJson(`/api/dashboard/stats?${range}`, adminCookie);
  assert.equal(stats.response.status, 200);
  assert.equal(stats.data.stats.totalRegisteredUsers, 41);
  assert.equal(stats.data.stats.registeredUsersInPeriod, 17);
  assert.equal(stats.data.stats.totalActiveMembers, 9);
  assert.equal(stats.data.stats.totalExpiredMemberships, 4);
  assert.equal(stats.data.stats.totalPendingManualQrPayments, 3);
  assert.equal(stats.data.stats.totalSuccessfulPayments, 5);
  assert.equal(stats.data.stats.totalRevenue, 1500);
  assert.deepEqual(stats.data.stats.monthlyRevenue, [{ month: '2026-01', revenue: 1500 }]);

  const revenue = await getJson(`/api/dashboard/revenue?${range}`, adminCookie);
  assert.equal(revenue.response.status, 200);
  assert.equal(revenue.data.revenue.total, 1500);
  assert.equal(revenue.data.revenue.successfulPayments, 5);

  const members = await getJson(`/api/dashboard/recent-members?${range}&page=2&limit=5`, adminCookie);
  assert.equal(members.response.status, 200);
  assert.equal(members.data.pagination.page, 2);
  assert.equal(members.data.pagination.limit, 5);

  const successfulPayments = await getJson(`/api/dashboard/recent-payments?${range}`, adminCookie);
  assert.equal(successfulPayments.response.status, 200);
  assert.equal(successfulPayments.data.kind, 'successful');

  const submissions = await getJson(`/api/dashboard/recent-payments?${range}&type=submissions`, adminCookie);
  assert.equal(submissions.response.status, 200);
  assert.equal(submissions.data.kind, 'submissions');

  const overview = await getJson(`/api/dashboard/membership-overview?${range}`, adminCookie);
  assert.equal(overview.response.status, 200);
  assert.equal(overview.data.membershipPlanPopularity[0].planName, 'Monthly');
  assert.equal(overview.data.statusCounts.active, 9);

  const paymentMatches = observedPaymentPipelines.flatMap((pipeline) =>
    pipeline.filter((stage) => stage.$match).map((stage) => stage.$match));
  assert.ok(paymentMatches.length > 0);
  for (const match of paymentMatches) {
    assert.equal(match.status, 'success');
    assert.equal(match.currency, 'INR');
    assert.deepEqual(match.membershipId, { $type: 'objectId' });
    assert.ok(match.verifiedAt.$gte instanceof Date);
    assert.ok(match.verifiedAt.$lt instanceof Date);
  }
  assert.ok(observedPaymentPipelines.some((pipeline) =>
    pipeline.some((stage) => stage.$group?._id?.$ifNull?.[0] === '$razorpayPaymentId')));
});

test('dashboard rejects invalid date, currency, and pagination parameters', async () => {
  const adminCookie = tokenCookie(adminId, 'admin');
  const invalidDate = await getJson('/api/dashboard/stats?from=2026-02-31', adminCookie);
  assert.equal(invalidDate.response.status, 400);
  const invalidCurrency = await getJson('/api/dashboard/revenue?currency=US', adminCookie);
  assert.equal(invalidCurrency.response.status, 400);
  const invalidPage = await getJson('/api/dashboard/recent-members?page=0', adminCookie);
  assert.equal(invalidPage.response.status, 400);
});
