import mongoose from 'mongoose';

const notificationSettingsSchema = new mongoose.Schema(
  {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: false },
    push: { type: Boolean, default: false },
  },
  { _id: false },
);

const settingSchema = new mongoose.Schema(
  {
    settingKey: {
      type: String,
      default: 'gym',
      unique: true,
      immutable: true,
    },
    gymName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    logo: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      validate: {
        validator: (phone) => phone === '' || /^\+?[0-9\s()-]{7,20}$/.test(phone),
        message: 'Enter a valid phone number.',
      },
      default: '',
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      validate: {
        validator: (email) => email === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        message: 'Enter a valid email address.',
      },
      default: '',
    },
    socialLinks: {
      type: Map,
      of: { type: String, trim: true },
      default: () => new Map(),
    },
    upiQrImage: {
      type: String,
      trim: true,
      default: '',
    },
    upiQrPublicId: {
      type: String,
      trim: true,
      default: '',
    },
    upiId: {
      type: String,
      trim: true,
      maxlength: 255,
      default: '',
    },
    manualQrEnabled: {
      type: Boolean,
      default: false,
    },
    notificationSettings: {
      type: notificationSettingsSchema,
      default: () => ({}),
    },
  },
  { timestamps: true },
);

const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema);

export default Setting;
