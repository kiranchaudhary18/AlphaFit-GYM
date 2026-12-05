import mongoose from 'mongoose';

const membershipPlanSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    durationInDays: {
      type: Number,
      required: true,
      min: 1,
      max: 36500,
      validate: {
        validator: Number.isInteger,
        message: 'durationInDays must be a whole number.',
      },
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    benefits: {
      type: [String],
      default: [],
      validate: {
        validator: (benefits) => benefits.every((benefit) => benefit.trim().length > 0),
        message: 'Benefits cannot contain empty entries.',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

membershipPlanSchema.index({ isActive: 1, name: 1 });

const MembershipPlan =
  mongoose.models.MembershipPlan || mongoose.model('MembershipPlan', membershipPlanSchema);

export default MembershipPlan;
