import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { after, before, test } from 'node:test';
import app from '../src/app.js';
import Membership from '../src/models/Membership.js';
import MembershipPlan from '../src/models/MembershipPlan.js';
import Notification from '../src/models/Notification.js';
import Payment from '../src/models/Payment.js';
import RazorpayWebhookEvent from '../src/models/RazorpayWebhookEvent.js';
import Setting from '../src/models/Setting.js';
import User from '../src/models/User.js';
import { imageUploadService } from '../src/services/imageUploadService.js';
import { emailService } from '../src/services/emailService.js';
import { razorpayService } from '../src/services/razorpayService.js';

process.env.JWT_SECRET = 'test-payment-secret-that-is-never-used-outside-tests';
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_public_id';
process.env.RAZORPAY_KEY_SECRET = 'test-only-razorpay-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test-only-webhook-secret';

const original = {
  startSession: mongoose.startSession,
  userFindById: User.findById,
  userUpdateOne: User.updateOne,
  planFindOne: MembershipPlan.findOne,
  planFindById: MembershipPlan.findById,
  membershipFindOne: Membership.findOne,
  membershipFindById: Membership.findById,
  membershipUpdateMany: Membership.updateMany,
  membershipCreate: Membership.create,
  paymentCreate: Payment.create,
  paymentFind: Payment.find,
  paymentFindOne: Payment.findOne,
  paymentFindById: Payment.findById,
  paymentExists: Payment.exists,
  paymentDocumentSave: Payment.prototype.save,
  eventCreate: RazorpayWebhookEvent.create,
  eventUpdateOne: RazorpayWebhookEvent.updateOne,
  eventDeleteOne: RazorpayWebhookEvent.deleteOne,
  settingFindOne: Setting.findOne,
  settingFindOneAndUpdate: Setting.findOneAndUpdate,
  notificationFindOneAndUpdate: Notification.findOneAndUpdate,
  notificationFindOne: Notification.findOne,
  notificationUpdateOne: Notification.updateOne,
  razorpayCreateOrder: razorpayService.createOrder,
  razorpayFetchPayment: razorpayService.fetchPayment,
  razorpayFetchOrderPayments: razorpayService.fetchOrderPayments,
  uploadImage: imageUploadService.uploadImage,
  deleteImage: imageUploadService.deleteImage,
  getPrivateImageUrl: imageUploadService.getPrivateImageUrl,
  sendNotificationEmail: emailService.sendNotificationEmail,
};

const users = new Map();
const plans = new Map();
const memberships = new Map();
const payments = new Map();
const events = new Map();
const notifications = new Map();
const razorpayPayments = new Map();
const razorpayOrderPayments = new Map();
const uploadedImages = [];
const sentNotificationEmails = [];
let gymSettings;
let server;
let baseUrl;
let adminId;
let userId;
let planId;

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
    this.populateFields = [];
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

  select() {
    return this;
  }

  populate(path) {
    this.populateFields.push(path);
    return this;
  }

  async execute() {
    let value = await this.resolve();
    const applyPopulate = (document) => {
      if (!document) return document;
      const base = typeof document.toObject === 'function' ? document.toObject() : document;
      const result = { ...base };
      for (const field of this.populateFields) {
        const key = idString(base[field]);
        if (field === 'userId') result.userId = users.get(key) || base.userId;
        if (field === 'membershipPlanId') result.membershipPlanId = plans.get(key) || base.membershipPlanId;
        if (field === 'verifiedBy') result.verifiedBy = users.get(key) || base.verifiedBy;
      }
      if (typeof document.save === 'function') {
        result.save = async (options) => {
          const fields = Object.fromEntries(Object.entries(result).filter(([field]) => field !== 'save'));
          if (typeof document.set === 'function') {
            document.set(fields);
          } else {
            Object.assign(document, fields);
          }
          return document.save(options);
        };
      }
      return result;
    };
    if (Array.isArray(value)) {
      value = value.map(applyPopulate);
    } else {
      value = applyPopulate(value);
    }
    if (Array.isArray(value) && this.sortFields) {
      const fields = this.sortFields;
      value = [...value].sort((a, b) => {
        for (const [field, direction] of Object.entries(fields)) {
          if (a[field] < b[field]) return -direction;
          if (a[field] > b[field]) return direction;
        }
        return 0;
      });
    }
    if (Array.isArray(value) && this.maxItems !== null) value = value.slice(0, this.maxItems);
    if (Array.isArray(value) && this.single) value = value[0] || null;
    return value;
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }
}

const makePayment = (fields) => {
  const payment = {
    ...fields,
    _id: fields._id || new mongoose.Types.ObjectId(),
    createdAt: fields.createdAt || new Date(),
    updatedAt: new Date(),
    async save() {
      this.updatedAt = new Date();
      payments.set(idString(this._id), this);
      return this;
    },
    toObject() {
      return { ...this };
    },
  };
  payment.id = idString(payment._id);
  return payment;
};

const makeSession = () => ({
  async withTransaction(operation) {
    await operation(this);
  },
  async endSession() {},
});

const tokenCookie = (id, role) => {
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

const request = async (path, { method = 'GET', body, cookie, origin, formData } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(origin ? { origin } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(formData ? { body: formData } : {}),
  });
  return { response, data: await response.json() };
};

const multipart = (fields, fileField) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value));
  if (fileField) {
    form.set(fileField, new Blob([Buffer.from('test-image')], { type: 'image/png' }), 'image.png');
  }
  return form;
};

const signatureFor = (orderId, paymentId) =>
  createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

const sendWebhook = async (eventId, event, payload, { signatureOverride } = {}) => {
  const rawBody = Buffer.from(JSON.stringify({ event, payload }));
  const signature =
    signatureOverride ||
    createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
  const response = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-event-id': eventId,
      'x-razorpay-signature': signature,
    },
    body: rawBody,
  });
  return { response, data: await response.json() };
};

before(async () => {
  adminId = new mongoose.Types.ObjectId();
  userId = new mongoose.Types.ObjectId();
  planId = new mongoose.Types.ObjectId();
  users.set(idString(adminId), { _id: adminId, id: idString(adminId), role: 'admin', isBlocked: false, tokenVersion: 0, fullName: 'Admin', email: 'admin@example.test' });
  users.set(idString(userId), { _id: userId, id: idString(userId), role: 'user', isBlocked: false, tokenVersion: 0, fullName: 'Member', email: 'member@example.test', phone: '+15551234567' });
  plans.set(idString(planId), {
    _id: planId,
    id: idString(planId),
    name: 'Monthly',
    description: 'Gym access',
    durationInDays: 30,
    price: 123.45,
    benefits: ['Gym access'],
    isActive: true,
  });

  mongoose.startSession = async () => makeSession();
  User.findById = (id) => new FakeQuery(() => users.get(idString(id)) || null);
  User.updateOne = async ({ _id }, update) => {
    const user = users.get(idString(_id));
    if (!user) return { matchedCount: 0 };
    user.membershipRevision = (user.membershipRevision || 0) + (update.$inc?.membershipRevision || 0);
    return { matchedCount: 1 };
  };
  MembershipPlan.findOne = (filter) => new FakeQuery(() =>
    [...plans.values()].find((plan) => matches(plan, filter)) || null);
  MembershipPlan.findById = (id) => new FakeQuery(() => plans.get(idString(id)) || null);
  Membership.findOne = (filter) => {
    const query = new FakeQuery(() =>
      [...memberships.values()].filter((item) => matches(item, filter)));
    query.single = true;
    return query;
  };
  Membership.findById = (id) => new FakeQuery(() => memberships.get(idString(id)) || null);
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
    const membership = { ...fields, _id: new mongoose.Types.ObjectId(), id: undefined };
    membership.id = idString(membership._id);
    memberships.set(membership.id, membership);
    return [membership];
  };

  Payment.create = async (fields) => {
    if (fields.transactionId && [...payments.values()].some((item) => item.transactionId === fields.transactionId)) {
      const error = new Error('Duplicate UTR.');
      error.code = 11000;
      throw error;
    }
    const payment = makePayment(fields);
    payments.set(payment.id, payment);
    return payment;
  };
  Payment.prototype.save = async function savePayment() {
    this.id = idString(this._id);
    this.createdAt ||= new Date();
    this.updatedAt = new Date();
    this.auditHistory ||= [];
    payments.set(this.id, this);
    return this;
  };
  Payment.find = (filter) => new FakeQuery(() =>
    [...payments.values()].filter((payment) => matches(payment, filter)));
  Payment.findOne = (filter) => {
    const query = new FakeQuery(() =>
      [...payments.values()].find((payment) => matches(payment, filter)) || null);
    query.single = true;
    return query;
  };
  Payment.findById = (id) => new FakeQuery(() => payments.get(idString(id)) || null);
  Payment.exists = async (filter) =>
    [...payments.values()].some((payment) => matches(payment, filter)) ? { _id: true } : null;

  Setting.findOne = () => new FakeQuery(() => gymSettings || null);
  Setting.findOneAndUpdate = (_filter, update) =>
    new FakeQuery(async () => {
      gymSettings = { settingKey: 'gym', gymName: 'AlphaFit Gym', ...gymSettings, ...update.$set };
      gymSettings.upiQrPublicId = update.$set.upiQrPublicId;
      return gymSettings;
    });
  Notification.findOneAndUpdate = async (filter, update, options = {}) => {
    let notification = filter.eventKey
      ? notifications.get(filter.eventKey)
      : [...notifications.values()].find((item) => idString(item._id) === idString(filter._id));
    if (!notification) {
      if (!options.upsert) return null;
      notification = {
        ...update.$setOnInsert,
        ...update.$set,
        _id: new mongoose.Types.ObjectId(),
        id: undefined,
        status: 'pending',
        attemptCount: 0,
      };
      notification.id = idString(notification._id);
      notifications.set(notification.eventKey, notification);
    } else {
      if (filter.status?.$in && !filter.status.$in.includes(notification.status)) return null;
      if (filter.status && typeof filter.status === 'string' && notification.status !== filter.status) return null;
      if (filter.attemptCount?.$lt && !(notification.attemptCount < filter.attemptCount.$lt)) return null;
      const lastAttempt = notification.lastAttemptAt;
      const canClaim =
        !lastAttempt ||
        (notification.status !== 'sending' && lastAttempt <= new Date(Date.now() - 60 * 60 * 1000)) ||
        (notification.status === 'sending' && lastAttempt <= new Date(Date.now() - 15 * 60 * 1000));
      if (filter.$or && !canClaim) return null;
      Object.assign(notification, update.$set || {});
      for (const [field, amount] of Object.entries(update.$inc || {})) {
        notification[field] = (notification[field] || 0) + amount;
      }
    }
    return notification;
  };
  Notification.findOne = (filter) => new FakeQuery(() =>
    [...notifications.values()].find((item) => matches(item, filter)) || null);
  Notification.updateOne = async (filter, update) => {
    const notification = [...notifications.values()].find((item) =>
      idString(item._id) === idString(filter._id) &&
      (!filter.status || item.status === filter.status));
    if (!notification) return { matchedCount: 0 };
    Object.assign(notification, update.$set || {});
    for (const [field, amount] of Object.entries(update.$inc || {})) {
      notification[field] = (notification[field] || 0) + amount;
    }
    return { matchedCount: 1 };
  };

  RazorpayWebhookEvent.create = async (fields) => {
    if (events.has(fields.eventId)) {
      const error = new Error('Duplicate event.');
      error.code = 11000;
      throw error;
    }
    const event = { ...fields, _id: new mongoose.Types.ObjectId() };
    events.set(fields.eventId, event);
    return event;
  };
  RazorpayWebhookEvent.updateOne = async ({ eventId }, update) => {
    Object.assign(events.get(eventId), update.$set);
    return { matchedCount: 1 };
  };
  RazorpayWebhookEvent.deleteOne = async ({ eventId }) => {
    events.delete(eventId);
    return { deletedCount: 1 };
  };

  razorpayService.createOrder = async ({ amount, currency, receipt }) => ({
    id: `order_${randomAlphaNumeric(12)}`,
    amount,
    currency,
    receipt,
  });
  razorpayService.fetchPayment = async (id) => razorpayPayments.get(id);
  razorpayService.fetchOrderPayments = async (id) => ({
    items: razorpayOrderPayments.get(id) || [],
  });
  imageUploadService.uploadImage = async (_file, options) => {
    const image = {
      public_id: `test/${uploadedImages.length + 1}`,
      secure_url: `https://images.example.test/${uploadedImages.length + 1}.png`,
      options,
    };
    uploadedImages.push(image);
    return image;
  };
  imageUploadService.deleteImage = async () => ({ result: 'ok' });
  imageUploadService.getPrivateImageUrl = (publicId) =>
    `https://images.example.test/private/${encodeURIComponent(publicId)}?signed=test`;
  emailService.sendNotificationEmail = async (email) => {
    sentNotificationEmails.push(email);
  };

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

const randomAlphaNumeric = (length) => {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  mongoose.startSession = original.startSession;
  User.findById = original.userFindById;
  User.updateOne = original.userUpdateOne;
  MembershipPlan.findOne = original.planFindOne;
  MembershipPlan.findById = original.planFindById;
  Membership.findOne = original.membershipFindOne;
  Membership.findById = original.membershipFindById;
  Membership.updateMany = original.membershipUpdateMany;
  Membership.create = original.membershipCreate;
  Payment.create = original.paymentCreate;
  Payment.find = original.paymentFind;
  Payment.findOne = original.paymentFindOne;
  Payment.findById = original.paymentFindById;
  Payment.exists = original.paymentExists;
  Payment.prototype.save = original.paymentDocumentSave;
  RazorpayWebhookEvent.create = original.eventCreate;
  RazorpayWebhookEvent.updateOne = original.eventUpdateOne;
  RazorpayWebhookEvent.deleteOne = original.eventDeleteOne;
  Setting.findOne = original.settingFindOne;
  Setting.findOneAndUpdate = original.settingFindOneAndUpdate;
  Notification.findOneAndUpdate = original.notificationFindOneAndUpdate;
  Notification.findOne = original.notificationFindOne;
  Notification.updateOne = original.notificationUpdateOne;
  razorpayService.createOrder = original.razorpayCreateOrder;
  razorpayService.fetchPayment = original.razorpayFetchPayment;
  razorpayService.fetchOrderPayments = original.razorpayFetchOrderPayments;
  imageUploadService.uploadImage = original.uploadImage;
  imageUploadService.deleteImage = original.deleteImage;
  imageUploadService.getPrivateImageUrl = original.getPrivateImageUrl;
  emailService.sendNotificationEmail = original.sendNotificationEmail;
});

test('Razorpay, UPI submission/review, webhook, and payment history APIs', async () => {
  const adminCookie = tokenCookie(adminId, 'admin');
  const userCookie = tokenCookie(userId, 'user');
  const origin = 'http://localhost:3000';
  const noConfig = await request('/api/payments/upi/config');
  assert.equal(noConfig.data.config.enabled, false);

  const configForm = multipart(
    { upiId: 'alphafit@upi', manualQrEnabled: true },
    'qrImage',
  );
  const saveConfig = await request('/api/admin/payments/upi-config', {
    method: 'PUT',
    cookie: adminCookie,
    origin,
    formData: configForm,
  });
  assert.equal(saveConfig.response.status, 200);
  assert.equal(saveConfig.data.config.enabled, true);
  assert.equal(uploadedImages[0].options.folder, 'alphafit/upi-qr');

  const publicConfig = await request('/api/payments/upi/config');
  assert.equal(publicConfig.data.config.upiId, 'alphafit@upi');
  assert.match(publicConfig.data.config.qrImage, /^https:/);

  const razorpayOrder = await request('/api/payments/razorpay/order', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: { membershipPlanId: idString(planId), amount: 0.01, durationInDays: 1 },
  });
  assert.equal(razorpayOrder.response.status, 400);
  const createOrder = await request('/api/payments/razorpay/order', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: { membershipPlanId: idString(planId) },
  });
  assert.equal(createOrder.response.status, 201);
  assert.equal(createOrder.data.order.amount, 12345);
  assert.equal(createOrder.data.order.currency, 'INR');
  assert.equal(createOrder.data.order.keyId, process.env.RAZORPAY_KEY_ID);
  assert.equal(JSON.stringify(createOrder.data).includes(process.env.RAZORPAY_KEY_SECRET), false);
  const rzpPayment = payments.get(createOrder.data.order.paymentId);
  assert.equal(rzpPayment.status, 'pending');
  assert.equal(rzpPayment.durationInDaysAtPurchase, 30);

  const providerPayment = {
    id: 'pay_test12345',
    order_id: createOrder.data.order.orderId,
    amount: 12345,
    currency: 'INR',
    status: 'captured',
  };
  assert.equal(providerPayment.order_id, rzpPayment.razorpayOrderId);
  assert.equal(providerPayment.amount, Math.round(rzpPayment.amount * 100));
  assert.equal(providerPayment.currency, rzpPayment.currency);
  razorpayPayments.set(providerPayment.id, providerPayment);
  const badSignature = await request('/api/payments/razorpay/verify', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: {
      razorpay_order_id: providerPayment.order_id,
      razorpay_payment_id: providerPayment.id,
      razorpay_signature: '0'.repeat(64),
    },
  });
  assert.equal(badSignature.response.status, 400);
  assert.equal(rzpPayment.status, 'pending');

  const verified = await request('/api/payments/razorpay/verify', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: {
      razorpay_order_id: providerPayment.order_id,
      razorpay_payment_id: providerPayment.id,
      razorpay_signature: signatureFor(providerPayment.order_id, providerPayment.id),
    },
  });
  assert.equal(verified.response.status, 200, JSON.stringify(verified.data));
  assert.equal(verified.data.payment.status, 'success');
  assert.equal(verified.data.membership.status, 'active');
  assert.equal(memberships.size, 1);
  assert.equal(rzpPayment.razorpayPaymentId, providerPayment.id);

  const upiForm = (transactionId, amount = '123.45') =>
    multipart(
      {
        membershipPlanId: idString(planId),
        amount,
        upiApp: 'google_pay',
        transactionId,
        paymentDate: new Date().toISOString(),
      },
      'screenshot',
    );
  const wrongAmount = await request('/api/payments/upi-submit', {
    method: 'POST',
    cookie: userCookie,
    origin,
    formData: upiForm('UTR12345678', '1'),
  });
  assert.equal(wrongAmount.response.status, 400);

  const upiSubmission = await request('/api/payments/upi-submit', {
    method: 'POST',
    cookie: userCookie,
    origin,
    formData: upiForm('utr12345678'),
  });
  assert.equal(upiSubmission.response.status, 201);
  assert.equal(upiSubmission.data.payment.status, 'pending');
  assert.equal(upiSubmission.data.payment.amount, 123.45);
  assert.equal(upiSubmission.data.payment.membershipId, null);
  const upiPaymentId = upiSubmission.data.payment.id;
  const upiPayment = payments.get(upiPaymentId);
  assert.equal(upiPayment.transactionId, 'UTR12345678');
  assert.equal(upiPayment.durationInDaysAtPurchase, 30);
  assert.equal(upiPayment.auditHistory[0].action, 'created');

  const duplicateUtr = await request('/api/payments/upi-submit', {
    method: 'POST',
    cookie: userCookie,
    origin,
    formData: upiForm('UTR12345678'),
  });
  assert.equal(duplicateUtr.response.status, 409);

  const myHistory = await request('/api/payments/my', { cookie: userCookie });
  assert.equal(myHistory.response.status, 200);
  assert.equal(myHistory.data.payments.find((item) => item.id === upiPaymentId).status, 'pending');
  assert.match(myHistory.data.payments.find((item) => item.id === upiPaymentId).screenshot, /signed=test/);

  const pendingQueue = await request('/api/admin/payments', { cookie: adminCookie });
  assert.equal(pendingQueue.response.status, 200);
  assert.equal(pendingQueue.data.payments.length, 1);
  assert.equal(pendingQueue.data.payments[0].user.fullName, 'Member');
  assert.match(pendingQueue.data.payments[0].screenshot, /signed=test/);
  const paymentDetail = await request(`/api/admin/payments/${upiPaymentId}`, { cookie: adminCookie });
  assert.equal(paymentDetail.response.status, 200);
  assert.equal(paymentDetail.data.payment.transactionId, 'UTR12345678');

  const userCannotApprove = await request(`/api/admin/payments/${upiPaymentId}/approve`, {
    method: 'PATCH',
    cookie: userCookie,
    origin,
    body: { confirmedReceived: true },
  });
  assert.equal(userCannotApprove.response.status, 403);
  const adminMustConfirm = await request(`/api/admin/payments/${upiPaymentId}/approve`, {
    method: 'PATCH',
    cookie: adminCookie,
    origin,
    body: { confirmedReceived: false },
  });
  assert.equal(adminMustConfirm.response.status, 400);

  const approval = await request(`/api/admin/payments/${upiPaymentId}/approve`, {
    method: 'PATCH',
    cookie: adminCookie,
    origin,
    body: { confirmedReceived: true },
  });
  assert.equal(approval.response.status, 200);
  assert.equal(approval.data.payment.status, 'success');
  assert.equal(approval.data.payment.verifiedBy.id, idString(adminId));
  assert.equal(approval.data.membership.status, 'scheduled');
  assert.equal(memberships.size, 2);

  const rejectForm = upiForm('REJECT123456', '123.45');
  const secondSubmission = await request('/api/payments/upi-submit', {
    method: 'POST',
    cookie: userCookie,
    origin,
    formData: rejectForm,
  });
  assert.equal(secondSubmission.response.status, 201);
  const secondId = secondSubmission.data.payment.id;
  const rejected = await request(`/api/admin/payments/${secondId}/reject`, {
    method: 'PATCH',
    cookie: adminCookie,
    origin,
    body: { reason: 'UTR not found in bank transaction history.' },
  });
  assert.equal(rejected.response.status, 200);
  assert.equal(rejected.data.payment.status, 'rejected');
  assert.equal(rejected.data.payment.rejectionReason, 'UTR not found in bank transaction history.');
  assert.equal(memberships.size, 2);

  const cancelOrder = await request('/api/payments/razorpay/order', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: { membershipPlanId: idString(planId) },
  });
  const cancelPayment = payments.get(cancelOrder.data.order.paymentId);
  const cancelResponse = await request('/api/payments/razorpay/cancel', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: { razorpay_order_id: cancelOrder.data.order.orderId },
  });
  assert.equal(cancelResponse.response.status, 200);
  assert.equal(cancelPayment.status, 'cancelled');

  const lateCapture = {
    id: 'pay_late_capture_123',
    order_id: cancelPayment.razorpayOrderId,
    amount: 12345,
    currency: 'INR',
    status: 'captured',
  };
  const firstWebhook = await sendWebhook('event-captured-1', 'payment.captured', {
    payment: { entity: lateCapture },
  });
  assert.equal(firstWebhook.response.status, 200);
  assert.equal(cancelPayment.status, 'success');
  assert.equal(memberships.size, 3);
  const duplicateWebhook = await sendWebhook('event-captured-1', 'payment.captured', {
    payment: { entity: lateCapture },
  });
  assert.equal(duplicateWebhook.response.status, 200);
  assert.equal(memberships.size, 3);
  assert.equal(events.get('event-captured-1').status, 'processed');

  const invalidWebhook = await sendWebhook(
    'event-invalid',
    'payment.captured',
    { payment: { entity: lateCapture } },
    { signatureOverride: '0'.repeat(64) },
  );
  assert.equal(invalidWebhook.response.status, 400);
  assert.equal(events.has('event-invalid'), false);

  const failedOrder = await request('/api/payments/razorpay/order', {
    method: 'POST',
    cookie: userCookie,
    origin,
    body: { membershipPlanId: idString(planId) },
  });
  const failedPayment = payments.get(failedOrder.data.order.paymentId);
  const failedEntity = {
    id: 'pay_failed_attempt_123',
    order_id: failedPayment.razorpayOrderId,
    amount: 12345,
    currency: 'INR',
    status: 'failed',
    error_description: 'Payment declined.',
  };
  const failedWebhook = await sendWebhook('event-failed-1', 'payment.failed', {
    payment: { entity: failedEntity },
  });
  assert.equal(failedWebhook.response.status, 200);
  assert.equal(failedPayment.status, 'failed');
  assert.equal(failedPayment.membershipId, undefined);
  assert.equal(memberships.size, 3);
  assert.ok(sentNotificationEmails.some(({ templateKey }) => templateKey === 'payment-successful'));
  assert.ok(sentNotificationEmails.some(({ templateKey }) => templateKey === 'manual-qr-payment-pending'));
  assert.ok(sentNotificationEmails.some(({ templateKey }) => templateKey === 'manual-qr-payment-approved'));
  assert.ok(sentNotificationEmails.some(({ templateKey }) => templateKey === 'manual-qr-payment-rejected'));
});
