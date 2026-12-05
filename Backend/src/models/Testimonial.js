import mongoose from 'mongoose';

const testimonialSchema = new mongoose.Schema(
  {
    userName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 3000,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: 'rating must be a whole number from 1 to 5.',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

testimonialSchema.index({ isActive: 1, createdAt: -1 });

const Testimonial =
  mongoose.models.Testimonial || mongoose.model('Testimonial', testimonialSchema);

export default Testimonial;
