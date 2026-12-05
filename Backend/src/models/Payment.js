import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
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
      default: undefined,
    },
    membershipPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MembershipPlan',
      required: true,
      index: true,
    },
    durationInDaysAtPurchase: {
      type: Number,
      required: true,
      min: 1,
      max: 36500,
      validate: {
        validator: Number.isInteger,
        message: 'durationInDaysAtPurchase must be a whole number.',
      },
    },
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'upi_qr'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{3}$/,
      default: 'INR',
    },
    transactionId: {
      type: String,
      trim: true,
      default: undefined,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      default: undefined,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: undefined,
    },
    razorpayReceipt: {
      type: String,
      trim: true,
      default: undefined,
    },
    upiApp: {
      type: String,
      enum: ['google_pay', 'phonepe', 'paytm', 'bhim', 'other'],
    },
    paymentDate: {
      type: Date,
    },
    screenshot: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'success', 'failed', 'cancelled', 'rejected'],
      default: 'pending',
      required: true,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    screenshotPublicId: {
      type: String,
      trim: true,
      select: false,
    },
    auditHistory: {
      type: [
        new mongoose.Schema(
          {
            action: {
              type: String,
              enum: ['created', 'verified', 'rejected', 'failed', 'cancelled', 'webhook'],
              required: true,
            },
            actorId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'User',
              default: null,
            },
            at: {
              type: Date,
              required: true,
              default: Date.now,
            },
            details: {
              type: String,
              trim: true,
              maxlength: 500,
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);

paymentSchema.index({ transactionId: 1 }, { unique: true, sparse: true });
paymentSchema.index(
  { membershipId: 1 },
  { unique: true, partialFilterExpression: { membershipId: { $type: 'objectId' } } },
);
paymentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ status: 1, currency: 1, verifiedAt: -1 });
paymentSchema.index({ status: 1, currency: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, createdAt: -1 });

const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);

export default Payment;
