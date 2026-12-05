import mongoose from 'mongoose';

const trainerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    designation: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    experience: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isFinite,
        message: 'experience must be a valid number.',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

trainerSchema.index({ isActive: 1, name: 1 });

const Trainer = mongoose.models.Trainer || mongoose.model('Trainer', trainerSchema);

export default Trainer;
