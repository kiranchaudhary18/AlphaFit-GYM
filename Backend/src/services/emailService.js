import nodemailer from 'nodemailer';
import { notificationEmailTemplates } from '../templates/notificationEmailTemplates.js';

const createTransporter = () => {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  const port = Number(process.env.SMTP_PORT || 587);

  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Configure SMTP_HOST, SMTP_PORT, and SMTP_FROM to send email.');
  }

  if (Boolean(process.env.SMTP_USER) !== Boolean(process.env.SMTP_PASSWORD)) {
    throw new Error('SMTP_USER and SMTP_PASSWORD must either both be set or both be empty.');
  }

  if (!['true', 'false'].includes(process.env.SMTP_SECURE || 'false')) {
    throw new Error('SMTP_SECURE must be either true or false.');
  }

  const transportOptions = {
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true',
  };

  if (process.env.SMTP_USER) {
    transportOptions.auth = {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    };
  }

  return { transporter: nodemailer.createTransport(transportOptions), from };
};

const unavailableEmailConfiguration = (message) => {
  const error = new Error(message);
  error.statusCode = 503;
  return error;
};

export const emailService = {
  async sendEnquiryEmail({ name, email, phone, subject, message }) {
    const recipient = process.env.GYM_INQUIRY_EMAIL?.trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      throw unavailableEmailConfiguration(
        'Contact enquiries are not configured. Set GYM_INQUIRY_EMAIL to a valid address.',
      );
    }

    let transporterConfig;
    try {
      transporterConfig = createTransporter();
    } catch (error) {
      throw unavailableEmailConfiguration(error.message);
    }

    const safeSubject = subject.replace(/[\r\n]+/g, ' ').slice(0, 200);
    await transporterConfig.transporter.sendMail({
      from: transporterConfig.from,
      to: recipient,
      replyTo: email,
      subject: `Website enquiry: ${safeSubject}`,
      text: [
        `Name: ${name}`,
        `Email: ${email}`,
        `Phone: ${phone}`,
        `Subject: ${safeSubject}`,
        '',
        'Message:',
        message,
      ].join('\n'),
    });
  },

  async sendPasswordResetEmail({ email, token }) {
    const frontendUrl = process.env.FRONTEND_URL;
    if (!frontendUrl) throw new Error('Configure FRONTEND_URL to send a password reset email.');

    let frontendOrigin;
    try {
      const parsedFrontendUrl = new URL(frontendUrl);
      if (!['http:', 'https:'].includes(parsedFrontendUrl.protocol)) {
        throw new Error('FRONTEND_URL must use HTTP or HTTPS.');
      }
      frontendOrigin = parsedFrontendUrl.origin;
    } catch {
      throw new Error('FRONTEND_URL must be a valid HTTP or HTTPS URL.');
    }

    const resetUrl = new URL('/reset-password', `${frontendOrigin}/`);
    resetUrl.hash = new URLSearchParams({ email, token }).toString();

    const { transporter, from } = createTransporter();
    await transporter.sendMail({
      from,
      to: email,
      subject: 'Reset your AlphaFit Gym password',
      text: `Use this one-time link to reset your password. It expires in 15 minutes:\n\n${resetUrl}\n\nIf you did not request a reset, ignore this email.`,
    });
  },

  async sendNotificationEmail({ email, templateKey, data }) {
    const template = notificationEmailTemplates[templateKey];
    if (!template) throw new Error(`Unknown notification email template: ${templateKey}`);
    const rendered = template(data);
    const { transporter, from } = createTransporter();
    return transporter.sendMail({
      from,
      to: email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
  },
};
