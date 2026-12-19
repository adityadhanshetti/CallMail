// Imported first by every test: provides a complete fake environment so no real credentials are needed.
process.env.NODE_ENV = 'test';
Object.assign(process.env, {
  CLERK_PUBLISHABLE_KEY: 'pk_test_x',
  CLERK_SECRET_KEY: 'sk_test_x',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  ENCRYPTION_KEY: 'a'.repeat(64),
  OAUTH_STATE_SECRET: 'test-state-secret-123456',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/email_secretary_test',
  // Tests must NEVER reach real services, whatever is in backend/.env.
  TELEPHONY_PROVIDER: 'mock',
  TWILIO_ACCOUNT_SID: '',
  TWILIO_AUTH_TOKEN: '',
  TWILIO_FROM_NUMBER: '',
  PUBLIC_BASE_URL: '',
  GROQ_API_KEY: '',
});
