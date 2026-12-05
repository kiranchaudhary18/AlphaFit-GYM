const objectIdPattern = /^[a-f\d]{24}$/i;
const transactionIdPattern = /^[a-z\d]{8,32}$/i;
const razorpayIdPattern = /^pay_[a-zA-Z0-9]{5,40}$/;
const razorpayOrderPattern = /^order_[a-zA-Z0-9]{5,40}$/;
const supportedUpiApps = ['google_pay', 'phonepe', 'paytm', 'bhim', 'other'];

const objectBody = (body) =>
  body !== null && typeof body === 'object' && !Array.isArray(body) ? body : {};

const validate = (check) => (req, res, next) => {
  const errors = check(objectBody(req.body), req.params, req);
  if (errors.length > 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed.',
      errors,
    });
  }
  return next();
};

const idError = (field, value) =>
  typeof value === 'string' && objectIdPattern.test(value)
    ? null
    : `${field} must be a valid ID.`;

export const validateRazorpayOrder = validate((body) => {
  const errors = [];
  const error = idError('membershipPlanId', body.membershipPlanId);
  if (error) errors.push({ field: 'membershipPlanId', message: error });
  for (const field of Object.keys(body)) {
    if (field !== 'membershipPlanId') {
      errors.push({ field, message: 'Price, duration, and other client-supplied values are not accepted.' });
    }
  }
  return errors;
});

export const validateRazorpayVerification = validate((body) => {
  const errors = [];
  if (typeof body.razorpay_order_id !== 'string' || !razorpayOrderPattern.test(body.razorpay_order_id)) {
    errors.push({ field: 'razorpay_order_id', message: 'Enter a valid Razorpay order ID.' });
  }
  if (typeof body.razorpay_payment_id !== 'string' || !razorpayIdPattern.test(body.razorpay_payment_id)) {
    errors.push({ field: 'razorpay_payment_id', message: 'Enter a valid Razorpay payment ID.' });
  }
  if (typeof body.razorpay_signature !== 'string' || !/^[a-f\d]{64}$/i.test(body.razorpay_signature)) {
    errors.push({ field: 'razorpay_signature', message: 'Enter a valid payment signature.' });
  }
  return errors;
});

export const validateRazorpayCancel = validate((body) => {
  const errors = [];
  if (Object.keys(body).some((field) => field !== 'razorpay_order_id')) {
    errors.push({ field: 'body', message: 'Only razorpay_order_id may be provided.' });
  }
  if (typeof body.razorpay_order_id !== 'string' || !razorpayOrderPattern.test(body.razorpay_order_id)) {
    errors.push({ field: 'razorpay_order_id', message: 'Enter a valid Razorpay order ID.' });
  }
  return errors;
});

export const validateUpiSubmission = validate((body, _params, req) => {
  const errors = [];
  const planError = idError('membershipPlanId', body.membershipPlanId);
  if (planError) errors.push({ field: 'membershipPlanId', message: planError });

  const amount = typeof body.amount === 'string' ? Number(body.amount) : body.amount;
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) {
    errors.push({ field: 'amount', message: 'Enter a valid positive payment amount.' });
  }
  if (typeof body.upiApp !== 'string' || !supportedUpiApps.includes(body.upiApp)) {
    errors.push({ field: 'upiApp', message: 'Choose a supported UPI app.' });
  }
  if (typeof body.transactionId !== 'string' || !transactionIdPattern.test(body.transactionId.trim())) {
    errors.push({ field: 'transactionId', message: 'UTR/transaction ID must contain 8–32 letters or digits.' });
  }
  const paymentDate = new Date(body.paymentDate);
  if (
    typeof body.paymentDate !== 'string' ||
    Number.isNaN(paymentDate.getTime()) ||
    paymentDate.getTime() > Date.now() + 5 * 60 * 1000
  ) {
    errors.push({ field: 'paymentDate', message: 'Enter a valid payment date/time that is not in the future.' });
  }
  if (!req.file) {
    errors.push({ field: 'screenshot', message: 'Payment screenshot is required.' });
  }

  for (const field of Object.keys(body)) {
    if (!['membershipPlanId', 'amount', 'upiApp', 'transactionId', 'paymentDate'].includes(field)) {
      errors.push({ field, message: 'This field cannot be provided.' });
    }
  }
  return errors;
});

export const validateUpiConfig = validate((body, _params, req) => {
  const errors = [];
  for (const field of Object.keys(body)) {
    if (!['upiId', 'manualQrEnabled'].includes(field)) {
      errors.push({ field, message: 'This field cannot be provided.' });
    }
  }
  if (
    Object.hasOwn(body, 'upiId') &&
    (typeof body.upiId !== 'string' || body.upiId.trim().length > 255 ||
      (body.upiId.trim() && !/^[\w.-]{2,256}@[A-Za-z0-9.-]{2,64}$/.test(body.upiId.trim())))
  ) {
    errors.push({ field: 'upiId', message: 'Enter a valid UPI ID.' });
  }
  if (
    Object.hasOwn(body, 'manualQrEnabled') &&
    !['true', 'false', true, false].includes(body.manualQrEnabled)
  ) {
    errors.push({ field: 'manualQrEnabled', message: 'manualQrEnabled must be true or false.' });
  }
  if (!Object.hasOwn(body, 'upiId') && !Object.hasOwn(body, 'manualQrEnabled') && !req.file) {
    errors.push({ field: 'body', message: 'Provide UPI settings or a QR image.' });
  }
  return errors;
});

export const validatePaymentId = validate((_body, params) => {
  const error = idError('paymentId', params.paymentId);
  return error ? [{ field: 'paymentId', message: error }] : [];
});

export const validateApprovePayment = validate((body) => {
  const errors = [];
  if (Object.keys(body).some((field) => field !== 'confirmedReceived')) {
    errors.push({ field: 'body', message: 'Only confirmedReceived may be provided.' });
  }
  if (body.confirmedReceived !== true) {
    errors.push({
      field: 'confirmedReceived',
      message: 'Confirm that you checked and received the bank/UPI transaction.',
    });
  }
  return errors;
});

export const validateRejectPayment = validate((body) => {
  const errors = [];
  if (Object.keys(body).some((field) => field !== 'reason')) {
    errors.push({ field: 'body', message: 'Only reason may be provided.' });
  }
  if (
    typeof body.reason !== 'string' ||
    body.reason.trim().length < 3 ||
    body.reason.trim().length > 1000
  ) {
    errors.push({ field: 'reason', message: 'Provide a rejection reason between 3 and 1000 characters.' });
  }
  return errors;
});

export const supportedUpiApplications = supportedUpiApps;
