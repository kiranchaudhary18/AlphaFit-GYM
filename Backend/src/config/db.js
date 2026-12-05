import mongoose from 'mongoose';
import User from '../models/User.js';

const connection = mongoose.connection;
let connectionPromise;

const ensureUserIdentityIndexes = async () => {
  const collection = User.collection;
  const collectionExists = await collection.conn.db
    .listCollections({ name: collection.collectionName }, { nameOnly: true })
    .hasNext();
  const indexes = collectionExists ? await collection.indexes() : [];
  const hasEmailUniqueIndex = indexes.some(
    (index) => index.unique && index.key.email === 1,
  );
  if (!hasEmailUniqueIndex) {
    await collection.createIndex({ email: 1 }, { unique: true, name: 'email_1' });
  }

  const hasNormalizedPhoneIndex = indexes.some(
    (index) => index.unique && index.key.phoneNormalized === 1,
  );
  if (!hasNormalizedPhoneIndex) {
    await collection.createIndex(
      { phoneNormalized: 1 },
      { unique: true, sparse: true, name: 'phone_normalized_unique' },
    );
  }

  const hasPhoneUniqueIndex = indexes.some(
    (index) => index.unique && index.key.phone === 1,
  );
  if (!hasPhoneUniqueIndex) {
    const phoneCounts = new Map();
    const cursor = collection.find({}, { projection: { phone: 1 } }).batchSize(1000);
    for await (const user of cursor) {
      const phone = String(user.phone || '').replace(/\D/g, '');
      if (phone) phoneCounts.set(phone, (phoneCounts.get(phone) || 0) + 1);
    }
    const duplicatePhoneGroups = [...phoneCounts.values()].filter((count) => count > 1).length;
    if (duplicatePhoneGroups > 0) {
      console.warn(
        `Skipped unique phone index creation: ${duplicatePhoneGroups} duplicate phone group(s) exist. Resolve them manually, then restart the backend.`,
      );
    } else {
      await collection.createIndex({ phone: 1 }, { unique: true, name: 'phone_unique' });
    }
  }

  if (!indexes.some((index) => index.key.role === 1 && index.key.isBlocked === 1)) {
    await collection.createIndex({ role: 1, isBlocked: 1 });
  }
  if (!indexes.some((index) => index.key.createdAt === -1)) {
    await collection.createIndex({ createdAt: -1 });
  }
};

connection.on('connected', () => {
  console.log('MongoDB connected successfully.');
});

connection.on('reconnected', () => {
  console.log('MongoDB connection restored.');
});

connection.on('disconnected', () => {
  connectionPromise = undefined;
  console.warn('MongoDB disconnected.');
});

connection.on('error', (error) => {
  console.error('MongoDB connection error:', error.message);
});

const connectDB = async () => {
  const { MONGODB_URI } = process.env;

  if (!MONGODB_URI?.trim()) {
    throw new Error('MONGODB_URI is not set. Add your Atlas connection URI to .env.');
  }

  if (connection.readyState === 1) {
    return connection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(MONGODB_URI)
      .then(async () => {
        await ensureUserIdentityIndexes();
        return connection;
      })
      .catch((error) => {
        connectionPromise = undefined;
        throw error;
      });
  }

  return connectionPromise;
};

export default connectDB;
