const objectIdPattern = /^[a-f\d]{24}$/i;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const validate = (check) => (req, res, next) => {
  const body = isObject(req.body) ? req.body : {};
  const errors = check(body, req.params);

  if (errors.length > 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed.',
      errors,
    });
  }

  return next();
};

const validateId = (field, value) =>
  typeof value === 'string' && objectIdPattern.test(value)
    ? null
    : `${field} must be a valid ID.`;

const validatePlanFields = (body, { allowPartial = false } = {}) => {
  const errors = [];
  const allowedFields = ['name', 'description', 'durationInDays', 'price', 'benefits', 'isActive'];

  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      errors.push({ field, message: 'This field cannot be provided.' });
    }
  }

  const required = allowPartial ? Object.keys(body) : ['name', 'durationInDays', 'price'];
  if (allowPartial && required.length === 0) {
    errors.push({ field: 'body', message: 'Provide at least one plan field to update.' });
  }

  for (const field of required) {
    if (!Object.hasOwn(body, field)) {
      errors.push({ field, message: 'This field is required.' });
    }
  }

  if (Object.hasOwn(body, 'name') && (
    typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100
  )) {
    errors.push({ field: 'name', message: 'Name must be 2–100 characters.' });
  }
  if (Object.hasOwn(body, 'description') && (
    typeof body.description !== 'string' || body.description.length > 2000
  )) {
    errors.push({ field: 'description', message: 'Description must be at most 2000 characters.' });
  }
  if (Object.hasOwn(body, 'durationInDays') && (
    !Number.isInteger(body.durationInDays) || body.durationInDays < 1 || body.durationInDays > 36500
  )) {
    errors.push({ field: 'durationInDays', message: 'Duration must be a whole number from 1 to 36500 days.' });
  }
  if (Object.hasOwn(body, 'price') && (
    typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0
  )) {
    errors.push({ field: 'price', message: 'Price must be a non-negative number.' });
  }
  if (Object.hasOwn(body, 'benefits') && (
    !Array.isArray(body.benefits) ||
    body.benefits.length > 50 ||
    body.benefits.some((benefit) => typeof benefit !== 'string' || !benefit.trim() || benefit.length > 300)
  )) {
    errors.push({ field: 'benefits', message: 'Benefits must be an array of up to 50 non-empty strings (max 300 characters each).' });
  }
  if (Object.hasOwn(body, 'isActive') && typeof body.isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: 'isActive must be a boolean.' });
  }

  return errors;
};

export const validateCreatePlan = validate((body) => validatePlanFields(body));
export const validateUpdatePlan = validate((body) => validatePlanFields(body, { allowPartial: true }));
export const validatePlanId = validate((_body, params) => {
  const error = validateId('planId', params.planId);
  return error ? [{ field: 'planId', message: error }] : [];
});
export const validateMembershipId = validate((_body, params) => {
  const error = validateId('membershipId', params.membershipId);
  return error ? [{ field: 'membershipId', message: error }] : [];
});
export const validateCancelMembership = validate((body, params) => {
  const errors = [];
  const idError = validateId('membershipId', params.membershipId);
  if (idError) errors.push({ field: 'membershipId', message: idError });
  for (const field of Object.keys(body)) {
    if (field !== 'reason') errors.push({ field, message: 'Only reason may be provided.' });
  }
  if (
    Object.hasOwn(body, 'reason') &&
    (typeof body.reason !== 'string' || body.reason.trim().length > 1000)
  ) {
    errors.push({ field: 'reason', message: 'Reason must be a string up to 1000 characters.' });
  }
  return errors;
});
export const validateManualMembership = validate((body) => {
  const errors = [];
  for (const field of Object.keys(body)) {
    if (!['userId', 'membershipPlanId'].includes(field)) {
      errors.push({ field, message: 'Only userId and membershipPlanId may be provided.' });
    }
  }
  for (const field of ['userId', 'membershipPlanId']) {
    const error = validateId(field, body[field]);
    if (error) errors.push({ field, message: error });
  }
  return errors;
});
