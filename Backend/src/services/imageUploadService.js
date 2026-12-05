import { v2 as cloudinary } from 'cloudinary';
import { fileTypeFromBuffer } from 'file-type';

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const configureCloudinary = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    const error = new Error('Cloudinary image storage is not configured.');
    error.statusCode = 503;
    throw error;
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
};

const uploadStream = (buffer, options) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) {
        reject(error);
      } else if (!result?.public_id || !result.secure_url) {
        reject(new Error('Cloudinary did not return an image asset.'));
      } else {
        resolve(result);
      }
    });
    stream.end(buffer);
  });

export const validateImageBuffer = async (file) => {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    const error = new Error('An image file is required.');
    error.statusCode = 400;
    throw error;
  }

  const detected = await fileTypeFromBuffer(file.buffer);
  if (
    !detected ||
    !allowedMimeTypes.has(detected.mime) ||
    detected.mime !== file.mimetype
  ) {
    const error = new Error('Upload a valid JPEG, PNG, or WebP image.');
    error.statusCode = 400;
    throw error;
  }
};

export const uploadImage = async (file, { folder, authenticated = false }) => {
  await validateImageBuffer(file);
  configureCloudinary();
  return uploadStream(file.buffer, {
    folder,
    resource_type: 'image',
    type: authenticated ? 'authenticated' : 'upload',
    overwrite: false,
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  });
};

export const deleteImage = async (publicId, { authenticated = false } = {}) => {
  if (!publicId) return;
  configureCloudinary();
  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: 'image',
    type: authenticated ? 'authenticated' : 'upload',
  });
  if (!['ok', 'not found'].includes(result.result)) {
    throw new Error(`Cloudinary did not delete image ${publicId}.`);
  }
};

export const getPrivateImageUrl = (publicId) => {
  if (!publicId) return null;
  configureCloudinary();
  return cloudinary.url(publicId, {
    secure: true,
    resource_type: 'image',
    type: 'authenticated',
    sign_url: true,
  });
};

export const imageUploadService = {
  uploadImage,
  deleteImage,
  getPrivateImageUrl,
};
