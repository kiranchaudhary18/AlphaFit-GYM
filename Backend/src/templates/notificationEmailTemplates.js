const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

const formatDate = (value, timezone) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'long',
    timeZone: timezone,
  }).format(new Date(value));

const makeTemplate = (subject, lines) => (data) => {
  const text = lines(data).join('\n\n');
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6">${lines(data)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')}</div>`;
  return { subject, text, html };
};

const gym = (data) => data.gymName || 'AlphaFit Gym';
const member = (data) => data.memberName || 'Member';
const plan = (data) => data.planName || 'your membership plan';

export const notificationEmailTemplates = Object.freeze({
  'membership-expiry-reminder': makeTemplate('Your membership is expiring soon', (data) => [
    `Hello ${member(data)},`,
    `Your ${plan(data)} at ${gym(data)} expires on ${formatDate(data.endDate, data.timezone)}. Renew to continue your training without interruption.`,
    'Contact the gym if you need help with renewal.',
  ]),
  'membership-expires-today': makeTemplate('Your membership expires today', (data) => [
    `Hello ${member(data)},`,
    `Your ${plan(data)} at ${gym(data)} expires today (${formatDate(data.endDate, data.timezone)}). Renew to continue your training.`,
    'Contact the gym if you need help with renewal.',
  ]),
  'membership-expired': makeTemplate('Your membership has expired', (data) => [
    `Hello ${member(data)},`,
    `Your ${plan(data)} at ${gym(data)} expired on ${formatDate(data.endDate, data.timezone)}.`,
    'We would be glad to welcome you back. Contact the gym to renew.',
  ]),
  'payment-successful': makeTemplate('Payment successful', (data) => [
    `Hello ${member(data)},`,
    `Your payment of ${data.currency || 'INR'} ${Number(data.amount).toFixed(2)} for ${plan(data)} at ${gym(data)} has been verified.`,
    'Your membership has been recorded. Thank you.',
  ]),
  'manual-qr-payment-pending': makeTemplate('UPI payment submitted for verification', (data) => [
    `Hello ${member(data)},`,
    `We received your UPI payment submission for ${plan(data)} at ${gym(data)}. The payment is pending admin verification; your membership is not active yet.`,
    `Reference: ${data.transactionId || 'submitted'}. We will notify you after verification.`,
  ]),
  'manual-qr-payment-approved': makeTemplate('UPI payment verified', (data) => [
    `Hello ${member(data)},`,
    `Your UPI payment for ${plan(data)} at ${gym(data)} has been verified and your membership has been recorded.`,
    'Thank you for choosing AlphaFit Gym.',
  ]),
  'manual-qr-payment-rejected': makeTemplate('UPI payment needs your attention', (data) => [
    `Hello ${member(data)},`,
    `We could not verify your UPI payment for ${plan(data)} at ${gym(data)}.`,
    `Reason: ${data.rejectionReason || 'Please contact the gym for details.'}`,
    'Your membership has not been activated. Contact the gym if you believe this is an error.',
  ]),
});
