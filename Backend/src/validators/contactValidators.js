const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9\s()-]{7,20}$/;

const validateEnquiry = (req, res, next) => {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
  const errors = [];
  const fields = ['name', 'email', 'phone', 'subject', 'message'];

  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) {
      errors.push({ field, message: 'This field cannot be provided.' });
    }
  }

  if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 120) {
    errors.push({ field: 'name', message: 'Name must be 2–120 characters.' });
  }
  if (
    typeof body.email !== 'string' ||
    body.email.trim().length > 254 ||
    !emailPattern.test(body.email.trim())
  ) {
    errors.push({ field: 'email', message: 'Enter a valid email address.' });
  }
  if (typeof body.phone !== 'string' || !phonePattern.test(body.phone.trim())) {
    errors.push({ field: 'phone', message: 'Enter a valid phone number.' });
  }
  if (
    typeof body.subject !== 'string' ||
    body.subject.trim().length < 1 ||
    body.subject.trim().length > 200
  ) {
    errors.push({ field: 'subject', message: 'Subject must be 1–200 characters.' });
  }
  if (
    typeof body.message !== 'string' ||
    body.message.trim().length < 10 ||
    body.message.trim().length > 5000
  ) {
    errors.push({ field: 'message', message: 'Message must be 10–5,000 characters.' });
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

export { validateEnquiry };
