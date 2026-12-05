import mongoose from 'mongoose';

const membershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    membershipPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MembershipPlan',
      required: true,
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
      validate: {
        validator(endDate) {
          return !this.startDate || endDate > this.startDate;
        },
        message: 'endDate must be later than startDate.',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'scheduled', 'active', 'expired', 'cancelled'],
      default: 'pending',
      required: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: undefined,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    activationSource: {
      type: String,
      enum: ['payment', 'admin_manual', 'admin_extension'],
      required: true,
    },
    renewedFromMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledAt: {
      type: Date,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  { timestamps: true },
);

membershipSchema.index({ userId: 1, startDate: -1 });
membershipSchema.index({ status: 1, endDate: 1 });
membershipSchema.index({ createdAt: -1, membershipPlanId: 1, status: 1 });
membershipSchema.index(
  { paymentId: 1 },
  { unique: true, partialFilterExpression: { paymentId: { $type: 'objectId' } } },
);

const Membership = mongoose.models.Membership || mongoose.model('Membership', membershipSchema);

export default Membership;
