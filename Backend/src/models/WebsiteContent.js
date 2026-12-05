import mongoose from 'mongoose';

const websiteContentSchema = new mongoose.Schema(
  {
    section: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 100,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    images: {
      type: [String],
      default: [],
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true },
);

const WebsiteContent =
  mongoose.models.WebsiteContent || mongoose.model('WebsiteContent', websiteContentSchema);

export default WebsiteContent;
