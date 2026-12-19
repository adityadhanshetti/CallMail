import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

export async function connectDb() {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    logger.info('MongoDB connected', { db: mongoose.connection.name });
  } catch (err) {
    logger.error(`MongoDB connection failed: ${err.message}. Is the MongoDB service running?`);
    throw err;
  }
}

export const disconnectDb = () => mongoose.disconnect();
