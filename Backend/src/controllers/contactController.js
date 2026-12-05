import { emailService } from '../services/emailService.js';

export const submitEnquiry = async (req, res) => {
  await emailService.sendEnquiryEmail({
    name: req.body.name.trim(),
    email: req.body.email.trim(),
    phone: req.body.phone.trim(),
    subject: req.body.subject.trim(),
    message: req.body.message.trim(),
  });

  return res.status(201).json({
    status: 'ok',
    message: 'Your enquiry has been sent. We’ll be in touch.',
  });
};
