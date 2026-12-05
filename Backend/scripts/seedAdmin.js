import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import User from '../src/models/User.js';

const requiredEnvironment = ['ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PHONE', 'ADMIN_PASSWORD'];

const seedAdmin = async () => {
  const missing = requiredEnvironment.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required admin seed environment variables: ${missing.join(', ')}`);
  }

  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
  if (Buffer.byteLength(password, 'utf8') < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_PASSWORD must be between 12 and 72 bytes.');
  }
  if (!/^\+?[0-9\s()-]{7,20}$/.test(process.env.ADMIN_PHONE.trim())) {
    throw new Error('ADMIN_PHONE must be a valid phone number.');
  }

  await connectDB();

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new Error('An account already exists for ADMIN_EMAIL. No account was changed.');
  }

  await User.create({
    fullName: process.env.ADMIN_NAME.trim(),
    email,
    phone: process.env.ADMIN_PHONE.trim(),
    password,
    role: 'admin',
  });

  console.log(`Admin account created for ${email}. Remove the ADMIN_* values from .env.`);
};

try {
  await seedAdmin();
} catch (error) {
  console.error('Admin seed failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
