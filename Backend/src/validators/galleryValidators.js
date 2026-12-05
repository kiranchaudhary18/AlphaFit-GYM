const validateGalleryImage = (req, res, next) => {
  const errors = [];
  const allowedFields = ['title', 'category'];

  for (const field of Object.keys(req.body)) {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'This field cannot be provided.' });
    }
  }

  if (!req.file) {
    errors.push({ field: 'image', message: 'Choose an image to upload.' });
  }
  if (
    Object.hasOwn(req.body, 'title') &&
    (typeof req.body.title !== 'string' || req.body.title.trim().length > 200)
  ) {
    errors.push({ field: 'title', message: 'Title must be at most 200 characters.' });
  }
  if (
    Object.hasOwn(req.body, 'category') &&
    (typeof req.body.category !== 'string' ||
      req.body.category.trim().length > 100)
  ) {
    errors.push({ field: 'category', message: 'Category must be at most 100 characters.' });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed.',
      errors,
    });
  }
  return next();
};

export { validateGalleryImage };
