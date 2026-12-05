import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { after, before, test } from 'node:test';
import app from '../src/app.js';
import Membership from '../src/models/Membership.js';
import MembershipPlan from '../src/models/MembershipPlan.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';
import { activateMembershipFromVerifiedPayment } from '../src/services/membershipService.js';

process.env.JWT_SECRET = 'test-membership-secret-that-is-not-for-production';
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';

const original = {
  startSession: mongoose.startSession,
  userFindById: User.findById,
  userUpdateOne: User.updateOne,
  userExists: User.exists,
  planFind: MembershipPlan.find,
  planFindOne: MembershipPlan.findOne,
  planFindById: MembershipPlan.findById,
  planFindByIdAndUpdate: MembershipPlan.findByIdAndUpdate,
  planCreate: MembershipPlan.create,
  membershipFind: Membership.find,
  membershipFindOne: Membership.findOne,
  membershipFindById: Membership.findById,
  membershipFindByIdAndUpdate: Membership.findByIdAndUpdate,
  membershipUpdateMany: Membership.updateMany,
  membershipCreate: Membership.create,
  paymentFindById: Payment.findById,
};

const users = new Map();
const plans = new Map();
const memberships = new Map();
const payments = new Map();
let server;
let baseUrl;
let adminId;
let memberId;

const idString = (value) => value?.toString();
const matches = (document, filter) =>
  Object.entries(filter).every(([field, expected]) => {
    const actual = document[field];
    if (expected && typeof expected === 'object' && !mongoose.isValidObjectId(expected)) {
      if ('$in' in expected && !expected.$in.some((item) => idString(item) === idString(actual))) {
        return false;
      }
      if ('$gt' in expected && !(actual > expected.$gt)) return false;
      if ('$lte' in expected && !(actual <= expected.$lte)) return false;
      return true;
    }
    return idString(actual) === idString(expected);
  });

class FakeQuery {
  constructor(resolve) {
    this.resolve = resolve;
    this.sortFields = null;
    this.maxItems = null;
    this.single = false;
  }

  sort(fields) {
    this.sortFields = fields;
    return this;
  }

  limit(count) {
    this.maxItems = count;
    return this;
  }

  session() {
    return this;
  }

  populate() {
    return this;
  }

  lean() {
    return this;
  }

  select() {
    return this;
  }

  async execute() {
    let value = await this.resolve();
    if (Array.isArray(value) && this.sortFields) {
      const sortFields = this.sortFields;
      value = [...value].sort((a, b) => {
        for (const [field, direction] of Object.entries(sortFields)) {
          const first = a[field];
          const second = b[field];
          if (first < second) return -direction;
          if (first > second) return direction;
        }
        return 0;
      });
    }
    if (Array.isArray(value) && this.maxItems !== null) {
      value = value.slice(0, this.maxItems);
    }
    if (Array.isArray(value) && this.single) {
      value = value[0] || null;
    }
    return value;
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }
}

const makeDocument = (fields) => ({
  ...fields,
  _id: fields._id || new mongoose.Types.ObjectId(),
  id: idString(fields._id),
  createdAt: fields.createdAt || new Date(),
  updatedAt: fields.updatedAt || new Date(),
  async save() {
    this.updatedAt = new Date();
    if (payments.has(idString(this._id))) {
      payments.set(idString(this._id), this);
    }
    return this;
  },
});

const makeSession = () => ({
  async withTransaction(operation) {
    await operation(this);
  },
  async endSession() {},
});

const tokenCookie = (userId, role) => {
  const token = jwt.sign(
    { role, version: 0 },
    process.env.JWT_SECRET,
    {
      subject: idString(userId),
      expiresIn: '1h',
      issuer: 'alphafit-gym-api',
      audience: 'alphafit-gym-client',
    },
  );
  return `alphafit_token=${token}`;
};

const request = async (path, { method = 'GET', body, cookie, origin } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(origin ? { origin } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { response, data: await response.json() };
};

const createPayment = (fields) => {
  const payment = makeDocument(fields);
  payments.set(idString(payment._id), payment);
  return payment;
};

before(async () => {
  adminId = new mongoose.Types.ObjectId();
  memberId = new mongoose.Types.ObjectId();
  users.set(idString(adminId), { _id: adminId, id: idString(adminId), role: 'admin', isBlocked: false, tokenVersion: 0 });
  users.set(idString(memberId), { _id: memberId, id: idString(memberId), role: 'user', isBlocked: false, tokenVersion: 0 });

  mongoose.startSession = async () => makeSession();
  User.findById = (id) => new FakeQuery(() => users.get(idString(id)) || null);
  User.updateOne = async ({ _id }, update) => {
    const user = users.get(idString(_id));
    if (!user) return { matchedCount: 0 };
    user.membershipRevision = (user.membershipRevision || 0) + (update.$inc?.membershipRevision || 0);
    return { matchedCount: 1, modifiedCount: 1 };
  };
  User.exists = async ({ _id }) => (users.has(idString(_id)) ? { _id } : null);

  MembershipPlan.find = (filter = {}) =>
    new FakeQuery(() => [...plans.values()].filter((plan) => matches(plan, filter)));
  MembershipPlan.findOne = (filter) => new FakeQuery(() =>
    [...plans.values()].find((plan) => matches(plan, filter)) || null);
  MembershipPlan.findById = (id) => new FakeQuery(() => plans.get(idString(id)) || null);
  MembershipPlan.create = async (fields) => {
    const plan = makeDocument({ isActive: true, benefits: [], ...fields });
    plans.set(idString(plan._id), plan);
    return plan;
  };
  MembershipPlan.findByIdAndUpdate = (id, update) =>
    new FakeQuery(async () => {
      const plan = plans.get(idString(id));
      if (!plan) return null;
      Object.assign(plan, update.$set);
      return plan;
    });

  Membership.find = (filter) =>
    new FakeQuery(() => [...memberships.values()].filter((item) => matches(item, filter)));
  Membership.findOne = (filter) => {
    const query = new FakeQuery(() =>
      [...memberships.values()].filter((item) => matches(item, filter)));
    query.single = true;
    return query;
  };
  Membership.findById = (id) =>
    new FakeQuery(() => memberships.get(idString(id)) || null);
  Membership.findByIdAndUpdate = (id, update) =>
    new FakeQuery(async () => {
      const membership = memberships.get(idString(id));
      if (!membership) return null;
      Object.assign(membership, update.$set);
      return membership;
    });
  Membership.updateMany = async (filter, update) => {
    let modifiedCount = 0;
    for (const membership of memberships.values()) {
      if (matches(membership, filter)) {
        Object.assign(membership, update.$set);
        modifiedCount += 1;
      }
    }
    return { matchedCount: modifiedCount, modifiedCount };
  };
  Membership.create = async ([fields]) => {
    const membership = makeDocument(fields);
    memberships.set(idString(membership._id), membership);
    return [membership];
  };
  Payment.findById = (id) => new FakeQuery(() => payments.get(idString(id)) || null);

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  mongoose.startSession = original.startSession;
  User.findById = original.userFindById;
  User.updateOne = original.userUpdateOne;
  User.exists = original.userExists;
  MembershipPlan.find = original.planFind;
  MembershipPlan.findOne = original.planFindOne;
  MembershipPlan.findById = original.planFindById;
  MembershipPlan.findByIdAndUpdate = original.planFindByIdAndUpdate;
  MembershipPlan.create = original.planCreate;
  Membership.find = original.membershipFind;
  Membership.findOne = original.membershipFindOne;
  Membership.findById = original.membershipFindById;
  Membership.findByIdAndUpdate = original.membershipFindByIdAndUpdate;
  Membership.updateMany = original.membershipUpdateMany;
  Membership.create = original.membershipCreate;
  Payment.findById = original.paymentFindById;
});

test('membership plans, manual membership, renewals, and verified payment activation', async () => {
  const adminCookie = tokenCookie(adminId, 'admin');
  const memberCookie = tokenCookie(memberId, 'user');
  const origin = 'http://localhost:3000';

  const noAdminAccess = await request('/api/admin/membership-plans', { cookie: memberCookie });
  assert.equal(noAdminAccess.response.status, 403);

  const createPlan = await request('/api/admin/membership-plans', {
    method: 'POST',
    cookie: adminCookie,
    origin,
    body: {
      name: 'Monthly',
      description: 'Full gym access',
      durationInDays: 30,
      price: 99,
      benefits: ['Gym access'],
    },
  });
  assert.equal(createPlan.response.status, 201);
  const planId = createPlan.data.plan._id;

  const publicPlans = await request('/api/membership-plans');
  assert.equal(publicPlans.response.status, 200);
  assert.equal(publicPlans.data.plans.length, 1);
  assert.equal((await request(`/api/membership-plans/${planId}`)).response.status, 200);

  const makeUnverifiedPayment = (status, extras = {}) =>
    createPayment({
      userId: memberId,
      membershipPlanId: new mongoose.Types.ObjectId(planId),
      paymentMethod: 'razorpay',
      amount: 99,
      currency: 'INR',
      durationInDaysAtPurchase: 30,
      status,
      ...extras,
    });
  const pendingPayment = makeUnverifiedPayment('pending');
  const rejectedPayment = makeUnverifiedPayment('rejected', { verifiedAt: new Date() });
  await assert.rejects(
    activateMembershipFromVerifiedPayment(pendingPayment._id),
    /Only successfully verified payments/,
  );
  await assert.rejects(
    activateMembershipFromVerifiedPayment(rejectedPayment._id),
    /Only successfully verified payments/,
  );
  assert.equal(memberships.size, 0);

  const manual = await request('/api/admin/memberships', {
    method: 'POST',
    cookie: adminCookie,
    origin,
    body: { userId: idString(memberId), membershipPlanId: planId },
  });
  assert.equal(manual.response.status, 201);
  assert.equal(manual.data.membership.status, 'active');
  assert.equal(idString(manual.data.membership.createdBy), idString(adminId));
  const firstMembership = memberships.get(manual.data.membership.id);
  const originalEndDate = firstMembership.endDate.getTime();

  const activeMembership = await request('/api/memberships/me', { cookie: memberCookie });
  assert.equal(activeMembership.response.status, 200);
  assert.equal(activeMembership.data.current.id, manual.data.membership.id);
  assert.equal(activeMembership.data.current.status, 'active');
  const historyBeforeRenewal = await request('/api/memberships/me/history', { cookie: memberCookie });
  assert.equal(historyBeforeRenewal.data.memberships.length, 1);

  const verifiedPayment = makeUnverifiedPayment('success', { verifiedAt: new Date() });
  const paymentMembership = await activateMembershipFromVerifiedPayment(verifiedPayment._id);
  assert.equal(paymentMembership.status, 'scheduled');
  assert.equal(paymentMembership.startDate.getTime(), originalEndDate);
  assert.equal(idString(paymentMembership.renewedFromMembershipId), idString(firstMembership._id));
  assert.equal(firstMembership.endDate.getTime(), originalEndDate);
  assert.equal(idString(verifiedPayment.membershipId), idString(paymentMembership._id));
  assert.equal(await activateMembershipFromVerifiedPayment(verifiedPayment._id), paymentMembership);
  assert.equal(memberships.size, 2);

  const historyAfterRenewal = await request('/api/memberships/me/history', { cookie: memberCookie });
  assert.equal(historyAfterRenewal.data.memberships.length, 2);
  const myCurrent = await request('/api/memberships/me', { cookie: memberCookie });
  assert.equal(myCurrent.data.current.id, idString(firstMembership._id));
  assert.equal(myCurrent.data.upcoming.id, idString(paymentMembership._id));

  const updatePlan = await request(`/api/admin/membership-plans/${planId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    origin,
    body: { price: 120, durationInDays: 45, benefits: ['Gym access', 'Classes'] },
  });
  assert.equal(updatePlan.response.status, 200);
  assert.equal(firstMembership.endDate.getTime(), originalEndDate);

  const extension = await request(`/api/admin/memberships/${firstMembership._id}/extend`, {
    method: 'POST',
    cookie: adminCookie,
    origin,
  });
  assert.equal(extension.response.status, 201);
  assert.equal(extension.data.membership.status, 'scheduled');
  assert.equal(
    new Date(extension.data.membership.startDate).getTime(),
    paymentMembership.endDate.getTime(),
  );
  assert.equal(
    new Date(extension.data.membership.endDate).getTime() -
      new Date(extension.data.membership.startDate).getTime(),
    45 * 24 * 60 * 60 * 1000,
  );
  assert.equal(idString(extension.data.membership.createdBy), idString(adminId));
  assert.equal(memberships.size, 3);

  const cancellation = await request(
    `/api/admin/memberships/${extension.data.membership.id}/cancel`,
    {
      method: 'POST',
      cookie: adminCookie,
      origin,
      body: { reason: 'Member requested cancellation.' },
    },
  );
  assert.equal(cancellation.response.status, 200);
  assert.equal(cancellation.data.membership.status, 'cancelled');
  assert.equal(idString(cancellation.data.membership.cancelledBy), idString(adminId));
  assert.equal(cancellation.data.membership.cancellationReason, 'Member requested cancellation.');
  assert.equal(memberships.size, 3);

  const deactivatePlan = await request(`/api/admin/membership-plans/${planId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    origin,
    body: { isActive: false },
  });
  assert.equal(deactivatePlan.response.status, 200);
  assert.equal((await request('/api/membership-plans')).data.plans.length, 0);
  assert.equal((await request('/api/admin/membership-plans', { cookie: adminCookie })).data.plans.length, 1);

  const manualPayment = createPayment({
    userId: memberId,
    membershipPlanId: new mongoose.Types.ObjectId(planId),
    paymentMethod: 'upi_qr',
    amount: 120,
    durationInDaysAtPurchase: 45,
    status: 'success',
    verifiedAt: new Date(),
  });
  await assert.rejects(
    activateMembershipFromVerifiedPayment(manualPayment._id),
    /Only successfully verified payments can activate memberships/,
  );

  manualPayment.verifiedBy = adminId;
  const manuallyVerifiedMembership = await activateMembershipFromVerifiedPayment(manualPayment._id);
  assert.equal(manuallyVerifiedMembership.activationSource, 'payment');
  assert.equal(manuallyVerifiedMembership.status, 'scheduled');
  assert.equal(idString(manualPayment.membershipId), idString(manuallyVerifiedMembership._id));

  const expiredHistoryItem = memberships.get(manual.data.membership.id);
  expiredHistoryItem.status = 'active';
  expiredHistoryItem.endDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const refreshedHistory = await request('/api/memberships/me/history', { cookie: memberCookie });
  const expiredRecord = refreshedHistory.data.memberships.find(
    (item) => item.id === manual.data.membership.id,
  );
  assert.equal(expiredRecord.status, 'expired');
  assert.equal(memberships.size, 4);
});
