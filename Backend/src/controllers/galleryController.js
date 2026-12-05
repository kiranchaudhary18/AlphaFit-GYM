import mongoose from 'mongoose';
import Gallery from '../models/Gallery.js';
import { imageUploadService } from '../services/imageUploadService.js';

const toGalleryItem = (item) => ({
  _id: item._id,
  imageUrl: item.imageUrl,
  title: item.title,
  category: item.category,
  createdAt: item.createdAt,
});

export const listPublicGallery = async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const gallery = await Gallery.find({ isActive: true })
    .sort({ createdAt: -1 })
    .select('imageUrl title category createdAt')
    .lean();
  return res.status(200).json({ status: 'ok', gallery });
};

export const listAdminGallery = async (_req, res) => {
  const gallery = await Gallery.find()
    .sort({ createdAt: -1 })
    .select('imageUrl publicId title category isActive createdAt')
    .lean();
  return res.status(200).json({ status: 'ok', gallery });
};

export const createGalleryImage = async (req, res) => {
  const uploaded = await imageUploadService.uploadImage(req.file, {
    folder: 'alphafit/gallery',
  });

  let galleryItem;
  try {
    galleryItem = await Gallery.create({
      imageUrl: uploaded.secure_url,
      publicId: uploaded.public_id,
      title: req.body.title?.trim() || '',
      category: req.body.category?.trim().toLowerCase() || 'general',
      isActive: true,
    });
  } catch (error) {
    try {
      await imageUploadService.deleteImage(uploaded.public_id);
    } catch (cleanupError) {
      console.error('Failed to clean up an unused gallery image:', cleanupError.message);
    }
    throw error;
  }

  return res.status(201).json({
    status: 'ok',
    message: 'Gallery image added.',
    galleryItem: toGalleryItem(galleryItem),
  });
};

export const deleteGalleryImage = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.galleryId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Gallery image ID must be valid.',
    });
  }

  const galleryItem = await Gallery.findById(req.params.galleryId);
  if (!galleryItem) {
    return res.status(404).json({
      status: 'error',
      message: 'Gallery image not found.',
    });
  }

  await galleryItem.deleteOne();
  if (galleryItem.publicId) {
    await imageUploadService.deleteImage(galleryItem.publicId);
  }

  return res.status(200).json({
    status: 'ok',
    message: 'Gallery image deleted.',
  });
};
