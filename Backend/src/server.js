import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import connectDB from './config/db.js';
import { assertAuthConfiguration } from './utils/authToken.js';
import {
  startExpiredMemberCleanupJob,
  startMembershipExpiryJob,
} from './jobs/membershipExpiryJob.js';

const port = Number(process.env.PORT) || 5000;

let server;
let expiryJob;
let memberCleanupJob;
let isShuttingDown = false;

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`${signal} received. Shutting down gracefully.`);

  let shutdownFailed = false;

  expiryJob?.stop();
  memberCleanupJob?.stop();
  if (server?.listening) {
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    } catch (error) {
      console.error('Error while closing the HTTP server:', error);
      shutdownFailed = true;
    }
  }

  try {
    await mongoose.disconnect();
    console.log('Server and MongoDB connection closed.');
  } catch (error) {
    console.error('Error while closing the MongoDB connection:', error);
    shutdownFailed = true;
  }

  if (shutdownFailed) {
    process.exitCode = 1;
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

try {
  assertAuthConfiguration();
  await connectDB();
  expiryJob = startMembershipExpiryJob();
  memberCleanupJob = startExpiredMemberCleanupJob();
  server = app.listen(port, () => {
    console.log(`AlphaFit Gym API listening on port ${port}`);
  });
  server.on('error', (error) => {
    console.error('Failed to start the HTTP server:', error);
    process.exitCode = 1;
    void shutdown('HTTP server error');
  });
} catch (error) {
  console.error('Backend startup failed:', error.message);
  process.exitCode = 1;
  await mongoose.disconnect();
}
