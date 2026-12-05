import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { emailService } from '../services/emailService.js';
import { imageUploadService } from '../services/imageUploadService.js';
import { clearAuthCookie, createAuthToken, setAuthCookie } from '../utils/authToken.js';

const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('not-a-real-user-password', 12);

const publicUser = (user) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  role: user.role,
  profileImage: user.profileImage,
  isBlocked: user.isBlocked,
  isEmailVerified: user.isEmailVerified,
});

const normalizeEmail = (email) => email.trim().toLowerCase();
const normalizePhone = (phone) => phone.trim().replace(/\D/g, '');
const phoneMatchPattern = (phone) => new RegExp(`^\\+?${normalizePhone(phone).split('').join('\\D*')}\\D*$`);
const hashResetToken = (token) => createHash('sha256').update(token).digest('hex');
const genericResetMessage =
  'If an account exists for that email, password reset instructions will be sent.';

const issueSession = (user, res) => {
  const token = createAuthToken(user);
  setAuthCookie(res, token);
};

const duplicateField = (error, field) => {
  const indexNames = {
    email: 'email_1',
    phone: 'phone_unique',
    phoneNormalized: 'phone_normalized_unique',
  };
  return (
    error.code === 11000 &&
    (error.keyPattern?.[field] === 1 ||
      Object.hasOwn(error.keyValue || {}, field) ||
      error.message?.includes(`index: ${field}_`) ||
      error.message?.includes(indexNames[field]))
  );
};

const duplicateConflict = (res, field) => {
  const message =
    field === 'email' ? 'Email is already registered.' : 'Mobile number is already registered.';
  return res.status(409).json({ status: 'error', message });
};

const findPhoneOwner = (phone, exceptUserId) => {
  const filter = { phone: { $regex: phoneMatchPattern(phone) } };
  if (exceptUserId) filter._id = { $ne: exceptUserId };
  return User.findOne(filter);
};

const login = (expectedRole) => async (req, res) => {
  const loginValue = req.body.identifier ?? req.body.email ?? req.body.phone;
  const loginFilter = loginValue.includes('@')
    ? { email: normalizeEmail(loginValue) }
    : { phone: normalizePhone(loginValue) };
  const user = await User.findOne(loginFilter).select('+password +tokenVersion');
  const passwordMatches = user
    ? await user.comparePassword(req.body.password)
    : await bcrypt.compare(req.body.password, DUMMY_PASSWORD_HASH);

  if (!user || !passwordMatches || user.isBlocked || user.role !== expectedRole) {
    return res.status(401).json({
      status: 'error',
      message: 'Invalid email or password.',
    });
  }

  issueSession(user, res);
  return res.status(200).json({
    status: 'ok',
    message: 'Login successful.',
    user: publicUser(user),
  });
};

export const register = async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const phone = normalizePhone(req.body.phone);
  if (await User.exists({ email })) return duplicateConflict(res, 'email');
  if (await findPhoneOwner(phone)) return duplicateConflict(res, 'phone');

  try {
    const user = await User.create({
      fullName: req.body.fullName.trim(),
      email,
      phone,
      password: req.body.password,
    });

    issueSession(user, res);
    return res.status(201).json({
      status: 'ok',
      message: 'Registration successful.',
      user: publicUser(user),
    });
  } catch (error) {
    if (duplicateField(error, 'email')) return duplicateConflict(res, 'email');
    if (duplicateField(error, 'phone') || duplicateField(error, 'phoneNormalized')) {
      return duplicateConflict(res, 'phone');
    }

    throw error;
  }
};

export const userLogin = login('user');
export const adminLogin = login('admin');

export const logout = async (req, res) => {
  await User.updateOne({ _id: req.auth.userId }, { $inc: { tokenVersion: 1 } });
  clearAuthCookie(res);
  return res.status(200).json({
    status: 'ok',
    message: 'Logout successful.',
  });
};

export const getProfile = (req, res) =>
  res.status(200).json({
    status: 'ok',
    user: publicUser(req.currentUser),
  });

export const updateProfile = async (req, res) => {
  const user = req.currentUser;
  const previousProfileImagePublicId = user.profileImagePublicId;

  for (const field of ['fullName', 'email', 'phone']) {
    if (Object.hasOwn(req.body, field)) {
      const value = req.body[field];
      if (field === 'email') {
        const email = normalizeEmail(value);
        const existingEmail = await User.exists({ email, _id: { $ne: user._id } });
        if (existingEmail) return duplicateConflict(res, 'email');
        if (email !== user.email) {
          user.isEmailVerified = false;
        }
        user.email = email;
      } else if (field === 'phone') {
        const phone = normalizePhone(value);
        if (await findPhoneOwner(phone, user._id)) return duplicateConflict(res, 'phone');
        user.phone = phone;
      } else {
        user[field] = value.trim();
      }
    }
  }

  let uploadedImage;
  if (req.file) {
    uploadedImage = await imageUploadService.uploadImage(req.file, {
      folder: 'alphafit/profile-images',
    });
    user.profileImage = uploadedImage.secure_url;
    user.profileImagePublicId = uploadedImage.public_id;
  } else if (Object.hasOwn(req.body, 'profileImage')) {
    user.profileImage = req.body.profileImage.trim();
    user.profileImagePublicId = undefined;
  }

  try {
    await user.save();
  } catch (error) {
    if (uploadedImage?.public_id) {
      try {
        await imageUploadService.deleteImage(uploadedImage.public_id);
      } catch (cleanupError) {
        console.error('Failed to clean up unused profile image:', cleanupError.message);
      }
    }
    if (duplicateField(error, 'email')) return duplicateConflict(res, 'email');
    if (duplicateField(error, 'phone') || duplicateField(error, 'phoneNormalized')) {
      return duplicateConflict(res, 'phone');
    }

    throw error;
  }

  if (
    previousProfileImagePublicId &&
    previousProfileImagePublicId !== user.profileImagePublicId
  ) {
    try {
      await imageUploadService.deleteImage(previousProfileImagePublicId);
    } catch (error) {
      console.error('Failed to delete replaced profile image:', error.message);
    }
  }

  return res.status(200).json({
    status: 'ok',
    message: 'Profile updated.',
    user: publicUser(user),
  });
};

export const forgotPassword = async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const user = await User.findOne({ email }).select('+resetPasswordToken +resetPasswordExpires');

  if (user && !user.isBlocked) {
    const token = randomBytes(32).toString('hex');
    user.resetPasswordToken = hashResetToken(token);
    user.resetPasswordExpires = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await user.save();

    try {
      await emailService.sendPasswordResetEmail({ email, token });
    } catch (error) {
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      await user.save();
      console.error('Password reset email delivery failed:', error.message);
    }
  }

  return res.status(200).json({
    status: 'ok',
    message: genericResetMessage,
  });
};

export const resetPassword = async (req, res) => {
  const resetFilter = {
    email: normalizeEmail(req.body.email),
    resetPasswordToken: hashResetToken(req.body.token),
    resetPasswordExpires: { $gt: new Date() },
    isBlocked: false,
  };
  const user = await User.findOneAndUpdate(
    resetFilter,
    {
      $set: { password: req.body.password },
      $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 },
      $inc: { tokenVersion: 1 },
    },
    { new: true, runValidators: true },
  ).select('+tokenVersion');

  if (!user) {
    return res.status(400).json({
      status: 'error',
      message: 'The reset link is invalid or has expired.',
    });
  }

  return res.status(200).json({
    status: 'ok',
    message: 'Password reset successful. Please sign in with your new password.',
  });
};

export const changePassword = async (req, res) => {
  const user = await User.findById(req.auth.userId).select('+password +tokenVersion');
  const passwordMatches = user && (await user.comparePassword(req.body.currentPassword));

  if (!user || !passwordMatches) {
    return res.status(400).json({
      status: 'error',
      message: 'Current password is incorrect.',
    });
  }

  user.password = req.body.newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  issueSession(user, res);

  return res.status(200).json({
    status: 'ok',
    message: 'Password changed successfully.',
  });
};
