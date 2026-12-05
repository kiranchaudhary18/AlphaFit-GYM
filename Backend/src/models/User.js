import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      set: (phone) => (typeof phone === 'string' ? phone.replace(/\D/g, '') : phone),
      match: /^\d{7,20}$/,
    },
    phoneNormalized: {
      type: String,
      select: false,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      validate: {
        validator: (password) => Buffer.byteLength(password, 'utf8') <= 72,
        message: 'Password must be no more than 72 bytes.',
      },
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
      required: true,
    },
    profileImage: {
      type: String,
      trim: true,
      default: '',
    },
    profileImagePublicId: {
      type: String,
      select: false,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    membershipRevision: {
      type: Number,
      default: 0,
      select: false,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpires: {
      type: Date,
      select: false,
    },
  },
  { timestamps: true, autoIndex: false },
);

userSchema.index({ email: 1 }, { unique: true, name: 'email_1' });
userSchema.index({ phone: 1 }, { unique: true, name: 'phone_unique' });
userSchema.index(
  { phoneNormalized: 1 },
  { unique: true, sparse: true, name: 'phone_normalized_unique' },
);
userSchema.index({ role: 1, isBlocked: 1 });
userSchema.index({ createdAt: -1 });

const hashPasswordValue = async (password) => {
  return bcrypt.hash(password, 12);
};

userSchema.pre('save', async function hashPassword() {
  if (this.isNew || this.isModified('phone')) {
    this.phoneNormalized = this.phone.replace(/\D/g, '');
  }
  if (!this.isModified('password')) {
    return;
  }

  this.password = await hashPasswordValue(this.password);
});

userSchema.pre(
  ['findOneAndUpdate', 'updateOne', 'updateMany', 'replaceOne'],
  async function hashPasswordInUpdate() {
    const update = this.getUpdate();

    if (!update) {
      return;
    }

    const updateDocuments = Array.isArray(update)
      ? update.flatMap((stage) => [stage, stage.$set].filter(Boolean))
      : [update, update.$set, update.$setOnInsert].filter(Boolean);

    for (const updateDocument of updateDocuments) {
      if (typeof updateDocument.password === 'string') {
        updateDocument.password = await hashPasswordValue(updateDocument.password);
      }
    }

    this.setUpdate(update);
  },
);

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
