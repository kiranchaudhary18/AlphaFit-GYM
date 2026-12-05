import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    membershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      default: null,
    },
    eventKey: {
      type: String,
      trim: true,
      maxlength: 200,
      unique: true,
      sparse: true,
    },
    templateKey: {
      type: String,
      enum: [
        'membership-expiry-reminder',
        'membership-expires-today',
        'membership-expired',
        'payment-successful',
        'manual-qr-payment-pending',
        'manual-qr-payment-approved',
        'manual-qr-payment-rejected',
      ],
    },
    recipient: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    type: {
      type: String,
      enum: ['general', 'membership_reminder', 'payment_update', 'system'],
      required: true,
    },
    channel: {
      type: String,
      enum: ['in_app', 'email', 'sms', 'whatsapp', 'push'],
      required: true,
      default: 'in_app',
    },
    status: {
      type: String,
      enum: ['pending', 'sending', 'sent', 'failed', 'skipped', 'read'],
      required: true,
      default: 'pending',
    },
    attemptCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    lastAttemptAt: {
      type: Date,
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    scheduledAt: {
      type: Date,
    },
    sentAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ status: 1, scheduledAt: 1 });
notificationSchema.index({ membershipId: 1, createdAt: -1 });

const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);

export default Notification;
