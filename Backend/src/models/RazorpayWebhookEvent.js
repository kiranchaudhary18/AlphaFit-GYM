import mongoose from 'mongoose';

const razorpayWebhookEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 255,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    status: {
      type: String,
      enum: ['processing', 'processed'],
      default: 'processing',
      required: true,
    },
    processedAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

const RazorpayWebhookEvent =
  mongoose.models.RazorpayWebhookEvent ||
  mongoose.model('RazorpayWebhookEvent', razorpayWebhookEventSchema);

export default RazorpayWebhookEvent;
