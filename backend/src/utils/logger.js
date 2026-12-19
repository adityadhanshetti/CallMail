import winston from 'winston';
import { env } from '../config/env.js';

// Keys that must never reach the logs.
const SENSITIVE = /(token|secret|password|apikey|api_key|authorization|encrypted)/i;

const redact = winston.format((info) => {
  const walk = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 4) return obj;
    const out = Array.isArray(obj) ? [] : {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = SENSITIVE.test(k) ? '[REDACTED]' : walk(v, depth + 1);
    }
    return out;
  };
  return Object.assign(info, walk({ ...info }));
});

export const logger = winston.createLogger({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(redact(), winston.format.timestamp(), winston.format.errors({ stack: true }), winston.format.json()),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      silent: env.NODE_ENV === 'test',
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, stack, ...rest }) => {
          const meta = Object.keys(rest).length ? ` ${JSON.stringify(rest)}` : '';
          return `${timestamp} ${level}: ${stack || message}${meta}`;
        }),
      ),
    }),
  ],
});
