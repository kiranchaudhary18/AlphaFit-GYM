import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import User from '../src/models/User.js';
import { emailService } from '../src/services/emailService.js';
import { imageUploadService } from '../src/services/imageUploadService.js';
import { setAuthCookie } from '../src/utils/authToken.js';
import { getAllowedOrigins } from '../src/utils/allowedOrigins.js';

process.env.JWT_SECRET = 'test-only-secret-that-is-never-used-outside-tests';
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';

const originalMethods = {
  findOne: User.findOne,
  exists: User.exists,
  findOneAndUpdate: User.findOneAndUpdate,
  findById: User.findById,
  create: User.create,
  updateOne: User.updateOne,
  save: User.prototype.save,
  sendPasswordResetEmail: emailService.sendPasswordResetEmail,
  uploadImage: imageUploadService.uploadImage,
  deleteImage: imageUploadService.deleteImage,
};
const users = new Map();
const passwordEmails = [];
const deletedImages = [];
let uploadedProfileImageCount = 0;
let server;
let baseUrl;
let simulatePhoneIndexRace = false;

test('development CORS allows only the configured and local Next.js origins', () => {
  const originalEnvironment = process.env.NODE_ENV;
  const originalFrontendUrl = process.env.FRONTEND_URL;
  const originalAdminUrl = process.env.ADMIN_URL;
  const originalCorsOrigin = process.env.CORS_ORIGIN;

  process.env.NODE_ENV = 'development';
  process.env.FRONTEND_URL = 'http://localhost:3000';
  process.env.ADMIN_URL = 'https://admin.example.test';
  process.env.CORS_ORIGIN = 'http://localhost:3000';

  try {
    assert.deepEqual(getAllowedOrigins(), [
      'http://localhost:3000',
      'https://admin.example.test',
      'http://localhost:3001',
    ]);
  } finally {
    process.env.NODE_ENV = originalEnvironment;
    if (originalFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = originalFrontendUrl;
    if (originalAdminUrl === undefined) delete process.env.ADMIN_URL;
    else process.env.ADMIN_URL = originalAdminUrl;
    if (originalCorsOrigin === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = originalCorsOrigin;
  }
});

test('production auth cookies support cross-origin frontend requests', () => {
  const originalEnvironment = process.env.NODE_ENV;
  const cookies = [];
  const response = {
    clearCookie() {},
    cookie(_name, _token, options) {
      cookies.push(options);
    },
  };

  process.env.NODE_ENV = 'production';

  try {
    setAuthCookie(response, 'test-token');
    assert.equal(cookies[0].sameSite, 'none');
    assert.equal(cookies[0].secure, true);
  } finally {
    process.env.NODE_ENV = originalEnvironment;
  }
});

const runPasswordSaveHook = async (user) => {
  const hook = User.schema.s.hooks._pres
    .get('save')
    .find(({ fn }) => fn.name === 'hashPassword').fn;
  await hook.call(user);
};

class FakeQuery {
  constructor(resolve) {
    this.resolve = resolve;
  }

  select() {
    return this;
  }

  then(resolve, reject) {
    return Promise.resolve().then(this.resolve).then(resolve, reject);
  }
}

const findMatchingUser = (filter) =>
  [...users.values()].find((user) => {
    for (const [field, expected] of Object.entries(filter)) {
      if (field === 'resetPasswordExpires' && expected?.$gt) {
        if (!(user.resetPasswordExpires > expected.$gt)) return false;
      } else if (field === '_id' && expected?.$ne) {
        if (user._id.toString() === expected.$ne.toString()) return false;
      } else if (field === 'phone' && expected?.$regex) {
        if (!expected.$regex.test(user.phone)) return false;
      } else if (user[field]?.toString() !== expected?.toString()) {
        return false;
      }
    }
    return true;
  }) || null;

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
  return {
    response,
    data: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
};

const requestMultipart = async (path, { method = 'PATCH', formData, cookie, origin } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(origin ? { origin } : {}),
    },
    body: formData,
  });
  return {
    response,
    data: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
};

const cookieValue = (setCookie) => {
  const match = /alphafit_token=([^;]+)/.exec(setCookie || '');
  assert.ok(match, 'Expected authentication cookie.');
  return `alphafit_token=${match[1]}`;
};

before(async () => {
  User.findOne = (filter) => new FakeQuery(() => {
    if (simulatePhoneIndexRace && filter.phone?.$regex) return null;
    return findMatchingUser(filter);
  });
  User.exists = async (filter) => (findMatchingUser(filter) ? { _id: true } : null);
  User.findOneAndUpdate = (filter, update) =>
    new FakeQuery(async () => {
      const user = findMatchingUser(filter);
      if (!user) return null;

      const query = {
        update,
        getUpdate() {
          return this.update;
        },
        setUpdate(nextUpdate) {
          this.update = nextUpdate;
        },
      };
      const passwordHook = User.schema.s.hooks._pres
        .get('findOneAndUpdate')
        .find(({ fn }) => fn.name === 'hashPasswordInUpdate').fn;
      await passwordHook.call(query);

      Object.assign(user, query.update.$set);
      for (const field of Object.keys(query.update.$unset || {})) {
        user.set(field, undefined);
      }
      for (const [field, value] of Object.entries(query.update.$inc || {})) {
        user[field] = (user[field] || 0) + value;
      }
      user.$__reset();
      return user;
    });
  User.findById = (id) => new FakeQuery(() => users.get(id.toString()) || null);
  User.create = async (fields) => {
    if (findMatchingUser({ email: fields.email })) {
      const error = new Error('Duplicate email.');
      error.code = 11000;
      error.keyPattern = { email: 1 };
      throw error;
    }
    const phone = fields.phone.replace(/\D/g, '');
    if (findMatchingUser({ phoneNormalized: phone })) {
      const error = new Error('Duplicate normalized phone.');
      error.code = 11000;
      error.keyPattern = { phoneNormalized: 1 };
      throw error;
    }
    if (findMatchingUser({
      phone: { $regex: new RegExp(`^\\+?${phone.split('').join('\\D*')}\\D*$`) },
    })) {
      const error = new Error('Duplicate phone.');
      error.code = 11000;
      error.keyPattern = { phone: 1 };
      throw error;
    }

    const user = new User(fields);
    await runPasswordSaveHook(user);
    user.$__reset();
    user.$isNew = false;
    users.set(user.id, user);
    return user;
  };
  User.prototype.save = async function saveToFakeStore() {
    const emailOwner = findMatchingUser({ email: this.email });
    if (emailOwner && emailOwner.id !== this.id) {
      const error = new Error('Duplicate email.');
      error.code = 11000;
      error.keyPattern = { email: 1 };
      throw error;
    }
    const phone = this.phone.replace(/\D/g, '');
    const phonePattern = new RegExp(`^\\+?${phone.split('').join('\\D*')}\\D*$`);
    const phoneOwner = findMatchingUser({ phone: { $regex: phonePattern } });
    if (phoneOwner && phoneOwner.id !== this.id) {
      const error = new Error('Duplicate phone.');
      error.code = 11000;
      error.keyPattern = { phone: 1 };
      throw error;
    }
    await runPasswordSaveHook(this);
    this.$__reset();
    this.$isNew = false;
    users.set(this.id, this);
    return this;
  };
  User.updateOne = async ({ _id }, update) => {
    const user = users.get(_id.toString());
    if (!user) return { matchedCount: 0, modifiedCount: 0 };
    if (update.$inc?.tokenVersion) {
      user.tokenVersion = (user.tokenVersion || 0) + update.$inc.tokenVersion;
    }
    return { matchedCount: 1, modifiedCount: 1 };
  };
  emailService.sendPasswordResetEmail = async (message) => {
    passwordEmails.push(message);
  };
  imageUploadService.uploadImage = async (_file, { folder }) => {
    uploadedProfileImageCount += 1;
    return {
      secure_url: `https://res.cloudinary.com/test/${folder}/profile-${uploadedProfileImageCount}.png`,
      public_id: `${folder}/profile-${uploadedProfileImageCount}`,
    };
  };
  imageUploadService.deleteImage = async (publicId) => {
    deletedImages.push(publicId);
  };

  const { default: app } = await import('../src/app.js');
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  User.findOne = originalMethods.findOne;
  User.exists = originalMethods.exists;
  User.findOneAndUpdate = originalMethods.findOneAndUpdate;
  User.findById = originalMethods.findById;
  User.create = originalMethods.create;
  User.updateOne = originalMethods.updateOne;
  User.prototype.save = originalMethods.save;
  emailService.sendPasswordResetEmail = originalMethods.sendPasswordResetEmail;
  imageUploadService.uploadImage = originalMethods.uploadImage;
  imageUploadService.deleteImage = originalMethods.deleteImage;
});

test('user, password reset, and admin authentication API endpoints', async () => {
  const admin = await User.create({
    fullName: 'Seeded Admin',
    email: 'admin@example.test',
    phone: '+15551234567',
    password: 'admin-password-123',
    role: 'admin',
  });
  assert.equal(admin.phone, '15551234567');

  const forbiddenRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Attacker',
      email: 'attacker@example.test',
      phone: '+15551234567',
      password: 'secure-password-1',
      role: 'admin',
    },
  });
  assert.equal(forbiddenRegistration.response.status, 400);
  assert.equal(users.size, 1);

  const registration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Gym Member',
      email: 'MEMBER@example.test',
      phone: '+15557654321',
      password: 'member-password-1',
    },
  });
  assert.equal(registration.response.status, 201);
  assert.equal(registration.data.user.role, 'user');
  assert.equal('password' in registration.data.user, false);
  assert.match(registration.cookie, /HttpOnly/i);
  assert.match(registration.cookie, /SameSite=Lax/i);
  assert.match(registration.cookie, /Path=\/api;/i);
  assert.match(registration.cookie, /Path=\/api\/auth;/i);
  const firstUserCookie = cookieValue(registration.cookie);
  const user = findMatchingUser({ email: 'member@example.test' });
  assert.ok(user.password.startsWith('$2'));

  const duplicateRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Duplicate User',
      email: 'member@example.test',
      phone: '+15557654321',
      password: 'member-password-1',
    },
  });
  assert.equal(duplicateRegistration.response.status, 409);
  assert.equal(duplicateRegistration.data.message, 'Email is already registered.');

  const duplicatePhoneRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Duplicate Mobile',
      email: 'different@example.test',
      phone: '+1 (555) 123-4567',
      password: 'secure-password-2',
    },
  });
  assert.equal(duplicatePhoneRegistration.response.status, 409);
  assert.equal(duplicatePhoneRegistration.data.message, 'Mobile number is already registered.');
  assert.equal(users.size, 2);

  simulatePhoneIndexRace = true;
  const phoneRaceRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Concurrent Duplicate',
      email: 'race@example.test',
      phone: '+1 (555) 123-4567',
      password: 'secure-password-4',
    },
  });
  simulatePhoneIndexRace = false;
  assert.equal(phoneRaceRegistration.response.status, 409);
  assert.equal(phoneRaceRegistration.data.message, 'Mobile number is already registered.');
  assert.equal(users.size, 2);

  const newRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Second Member',
      email: 'second@example.test',
      phone: '(555) 000-1111',
      password: 'secure-password-3',
    },
  });
  assert.equal(newRegistration.response.status, 201);
  assert.equal(newRegistration.data.user.email, 'second@example.test');
  assert.equal(newRegistration.data.user.phone, '5550001111');
  assert.equal(users.size, 3);

  const profile = await request('/api/auth/me', { cookie: firstUserCookie });
  assert.equal(profile.response.status, 200);
  assert.equal(profile.data.user.email, 'member@example.test');

  const unauthenticatedProfile = await request('/api/auth/me');
  assert.equal(unauthenticatedProfile.response.status, 401);

  const profileUpdate = await request('/api/auth/me', {
    method: 'PATCH',
    cookie: firstUserCookie,
    body: { fullName: 'Updated Member', email: 'updated@example.test' },
  });
  assert.equal(profileUpdate.response.status, 200);
  assert.equal(profileUpdate.data.user.fullName, 'Updated Member');

  const profileImageForm = new FormData();
  profileImageForm.append(
    'profileImage',
    new Blob(['test image bytes'], { type: 'image/png' }),
    'profile.png',
  );
  const profileImageUpload = await requestMultipart('/api/auth/me', {
    cookie: firstUserCookie,
    formData: profileImageForm,
  });
  assert.equal(profileImageUpload.response.status, 200);
  assert.equal(
    profileImageUpload.data.user.profileImage,
    'https://res.cloudinary.com/test/alphafit/profile-images/profile-1.png',
  );
  assert.equal(
    user.profileImagePublicId,
    'alphafit/profile-images/profile-1',
  );

  const replacementProfileImageForm = new FormData();
  replacementProfileImageForm.append(
    'profileImage',
    new Blob(['replacement image bytes'], { type: 'image/png' }),
    'replacement.png',
  );
  const replacementProfileImage = await requestMultipart('/api/auth/me', {
    cookie: firstUserCookie,
    formData: replacementProfileImageForm,
  });
  assert.equal(replacementProfileImage.response.status, 200);
  assert.deepEqual(deletedImages, ['alphafit/profile-images/profile-1']);

  const duplicateEmailProfile = await request('/api/auth/me', {
    method: 'PATCH',
    cookie: firstUserCookie,
    body: { email: ' ADMIN@example.test ' },
  });
  assert.equal(duplicateEmailProfile.response.status, 409);
  assert.equal(duplicateEmailProfile.data.message, 'Email is already registered.');
  const duplicatePhoneProfile = await request('/api/auth/me', {
    method: 'PATCH',
    cookie: firstUserCookie,
    body: { phone: '+1 (555) 123-4567' },
  });
  assert.equal(duplicatePhoneProfile.response.status, 409);
  assert.equal(duplicatePhoneProfile.data.message, 'Mobile number is already registered.');

  const userCannotAdminLogin = await request('/api/auth/admin/login', {
    method: 'POST',
    body: { email: 'updated@example.test', password: 'member-password-1' },
  });
  assert.equal(userCannotAdminLogin.response.status, 401);

  const adminRouteDenied = await request('/api/auth/admin/profile', {
    cookie: firstUserCookie,
  });
  assert.equal(adminRouteDenied.response.status, 403);

  const csrfLogin = await request('/api/auth/login', {
    method: 'POST',
    origin: 'https://attacker.example',
    body: { email: 'updated@example.test', password: 'member-password-1' },
  });
  assert.equal(csrfLogin.response.status, 403);

  const normalLogin = await request('/api/auth/login', {
    method: 'POST',
    origin: 'http://localhost:3000',
    body: { email: 'UPDATED@example.test', password: 'member-password-1' },
  });
  assert.equal(normalLogin.response.status, 200);
  const loginCookie = cookieValue(normalLogin.cookie);

  const phoneLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: '+1 (555) 765-4321', password: 'member-password-1' },
  });
  assert.equal(phoneLogin.response.status, 200);
  assert.equal(phoneLogin.data.user.email, 'updated@example.test');

  const explicitPhoneLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { phone: '15557654321', password: 'member-password-1' },
  });
  assert.equal(explicitPhoneLogin.response.status, 200);

  const invalidLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'updated@example.test', password: 'wrong-password' },
  });
  assert.equal(invalidLogin.response.status, 401);
  assert.equal(invalidLogin.data.message, 'Invalid email or password.');

  const invalidLoginIdentifier = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'not-an-email-or-phone', password: 'member-password-1' },
  });
  assert.equal(invalidLoginIdentifier.response.status, 400);

  const unknownForgot = await request('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'missing@example.test' },
  });
  const knownForgot = await request('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'updated@example.test' },
  });
  assert.equal(unknownForgot.response.status, 200);
  assert.equal(knownForgot.response.status, 200);
  assert.equal(unknownForgot.data.message, knownForgot.data.message);
  assert.equal(passwordEmails.length, 1);
  const resetToken = passwordEmails[0].token;
  assert.equal(user.resetPasswordToken === resetToken, false);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const limitedRequest = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: `missing-${attempt}@example.test` },
    });
    assert.equal(limitedRequest.response.status, 200);
  }
  const rateLimitedReset = await request('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'another-missing@example.test' },
  });
  assert.equal(rateLimitedReset.response.status, 429);

  const badReset = await request('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'updated@example.test',
      token: '0'.repeat(64),
      password: 'new-member-password',
      confirmPassword: 'new-member-password',
    },
  });
  assert.equal(badReset.response.status, 400);

  const reset = await request('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'updated@example.test',
      token: resetToken,
      password: 'new-member-password',
      confirmPassword: 'new-member-password',
    },
  });
  assert.equal(reset.response.status, 200);
  assert.equal(user.resetPasswordToken, undefined);
  assert.equal((await request('/api/auth/me', { cookie: loginCookie })).response.status, 401);

  const reusedReset = await request('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'updated@example.test',
      token: resetToken,
      password: 'new-member-password',
      confirmPassword: 'new-member-password',
    },
  });
  assert.equal(reusedReset.response.status, 400);

  const postResetLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'updated@example.test', password: 'new-member-password' },
  });
  assert.equal(postResetLogin.response.status, 200);
  const resetLoginCookie = cookieValue(postResetLogin.cookie);

  const passwordChange = await request('/api/auth/change-password', {
    method: 'POST',
    cookie: resetLoginCookie,
    body: {
      currentPassword: 'new-member-password',
      newPassword: 'changed-member-password',
      confirmPassword: 'changed-member-password',
    },
  });
  assert.equal(passwordChange.response.status, 200);
  const changedPasswordCookie = cookieValue(passwordChange.cookie);
  assert.equal(
    (await request('/api/auth/me', { cookie: resetLoginCookie })).response.status,
    401,
  );
  assert.equal((await request('/api/auth/me', { cookie: changedPasswordCookie })).response.status, 200);

  const logout = await request('/api/auth/logout', {
    method: 'POST',
    cookie: changedPasswordCookie,
  });
  assert.equal(logout.response.status, 200);
  assert.match(logout.cookie, /Expires=Thu, 01 Jan 1970/i);
  assert.match(logout.cookie, /Path=\/api;/i);
  assert.match(logout.cookie, /Path=\/api\/auth;/i);
  assert.equal(
    (await request('/api/auth/me', { cookie: changedPasswordCookie })).response.status,
    401,
  );

  const adminLogin = await request('/api/auth/admin/login', {
    method: 'POST',
    body: { identifier: 'admin@example.test', password: 'admin-password-123' },
  });
  assert.equal(adminLogin.response.status, 200);
  assert.equal(adminLogin.data.user.role, 'admin');
  const adminCookie = cookieValue(adminLogin.cookie);
  const adminPhoneLogin = await request('/api/auth/admin/login', {
    method: 'POST',
    body: { identifier: admin.phone, password: 'admin-password-123' },
  });
  assert.equal(adminPhoneLogin.response.status, 200);
  assert.equal(adminPhoneLogin.data.user.role, 'admin');

  const adminProfile = await request('/api/auth/admin/profile', { cookie: adminCookie });
  assert.equal(adminProfile.response.status, 200);
  assert.equal(adminProfile.data.user.id, admin.id);

  const adminLogout = await request('/api/auth/admin/logout', {
    method: 'POST',
    cookie: adminCookie,
  });
  assert.equal(adminLogout.response.status, 200);
  assert.equal((await request('/api/auth/admin/profile', { cookie: adminCookie })).response.status, 401);

  const invalidRequest = await request('/api/auth/register', {
    method: 'POST',
    body: { fullName: 'X', email: 'not-an-email', phone: 'bad', password: 'tiny' },
  });
  assert.equal(invalidRequest.response.status, 400);
});
