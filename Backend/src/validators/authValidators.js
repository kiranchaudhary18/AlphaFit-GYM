const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9\s()-]{7,20}$/;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isValidEmail = (value) =>
  typeof value === 'string' && value.trim().length <= 254 && emailPattern.test(value.trim());
const isValidPassword = (value) =>
  typeof value === 'string' &&
  value.length >= 8 &&
  Buffer.byteLength(value, 'utf8') <= 72;
const isValidName = (value) =>
  typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 100;
const isValidPhone = (value) =>
  typeof value === 'string' && phonePattern.test(value.trim());

const validator = (checks) => (req, res, next) => {
  const errors = [];
  const body = isObject(req.body) ? req.body : {};

  for (const [field, check] of Object.entries(checks)) {
    const message = check(body[field], body, req);
    if (message) {
      errors.push({ field, message });
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed.',
      errors,
    });
  }

  return next();
};

export const validateRegistration = validator({
  role: (_value, body) =>
    Object.hasOwn(body, 'role') ? 'Role cannot be provided during registration.' : null,
  fullName: (value) => (isValidName(value) ? null : 'Enter a name between 2 and 100 characters.'),
  email: (value) => (isValidEmail(value) ? null : 'Enter a valid email address.'),
  phone: (value) => (isValidPhone(value) ? null : 'Enter a valid phone number.'),
  password: (value) =>
    isValidPassword(value) ? null : 'Password must be 8–72 bytes long.',
});

export const validateLogin = validator({
  credentials: (_value, body) => {
    const provided = ['identifier', 'email', 'phone'].filter((field) =>
      Object.hasOwn(body, field),
    );
    return provided.length === 1
      ? null
      : 'Provide exactly one of identifier, email, or phone.';
  },
  identifier: (_value, body) => {
    const identifier = body.identifier ?? body.email ?? body.phone;
    return isValidEmail(identifier) || isValidPhone(identifier)
      ? null
      : 'Enter a valid email address or phone number.';
  },
  password: (value) =>
    typeof value === 'string' && value.length > 0 && Buffer.byteLength(value, 'utf8') <= 72
      ? null
      : 'Enter a valid password.',
});

export const validateUserLogin = validator({
  credentials: (_value, body) => {
    const provided = ['identifier', 'email', 'phone'].filter((field) =>
      Object.hasOwn(body, field),
    );
    return provided.length === 1
      ? null
      : 'Provide exactly one of identifier, email, or phone.';
  },
  identifier: (_value, body) => {
    const identifier = body.identifier ?? body.email ?? body.phone;
    return isValidEmail(identifier) || isValidPhone(identifier)
      ? null
      : 'Enter a valid email address or phone number.';
  },
  password: (value) =>
    typeof value === 'string' && value.length > 0 && Buffer.byteLength(value, 'utf8') <= 72
      ? null
      : 'Enter a valid password.',
});

export const validateProfileUpdate = validator({
  profile: (_value, body, req) => {
    const allowed = ['fullName', 'email', 'phone', 'profileImage'];
    const fields = Object.keys(body).filter((key) => allowed.includes(key));
    if (
      (fields.length === 0 && !req.file) ||
      Object.keys(body).some((key) => !allowed.includes(key)) ||
      (req.file && Object.hasOwn(body, 'profileImage'))
    ) {
      return 'Provide only fullName, email, phone, or profileImage.';
    }
    return null;
  },
  fullName: (value, body) =>
    Object.hasOwn(body, 'fullName') && !isValidName(value)
      ? 'Enter a name between 2 and 100 characters.'
      : null,
  email: (value, body) =>
    Object.hasOwn(body, 'email') && !isValidEmail(value) ? 'Enter a valid email address.' : null,
  phone: (value, body) =>
    Object.hasOwn(body, 'phone') && !isValidPhone(value) ? 'Enter a valid phone number.' : null,
  profileImage: (value, body) => {
    if (!Object.hasOwn(body, 'profileImage')) {
      return null;
    }
    if (typeof value !== 'string' || value.length > 2048) {
      return 'profileImage must be a URL no longer than 2048 characters.';
    }
    try {
      if (new URL(value).protocol !== 'https:') {
        return 'profileImage must use HTTPS.';
      }
    } catch {
      return 'profileImage must be a valid HTTPS URL.';
    }
    return null;
  },
});

export const validateForgotPassword = validator({
  email: (value) => (isValidEmail(value) ? null : 'Enter a valid email address.'),
});

export const validateResetPassword = validator({
  email: (value) => (isValidEmail(value) ? null : 'Enter a valid email address.'),
  token: (value) =>
    typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value)
      ? null
      : 'Enter a valid password reset token.',
  password: (value) =>
    isValidPassword(value) ? null : 'Password must be 8–72 bytes long.',
  confirmPassword: (value, body) =>
    typeof value === 'string' && value === body.password ? null : 'Passwords do not match.',
});

export const validateChangePassword = validator({
  currentPassword: (value) =>
    typeof value === 'string' && value.length > 0 && Buffer.byteLength(value, 'utf8') <= 72
      ? null
      : 'Enter your current password.',
  newPassword: (value) =>
    isValidPassword(value) ? null : 'Password must be 8–72 bytes long.',
  confirmPassword: (value, body) =>
    typeof value === 'string' && value === body.newPassword
      ? null
      : 'Passwords do not match.',
});
