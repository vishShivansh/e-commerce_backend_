/**
 * Validate required environment variables on startup
 */
const validateEnv = () => {
  const required = [
    'JWT_SECRET',
    'MONGODB_URI'
  ];

  const missing = required.filter(key => !process.env[key] || process.env[key].trim() === '');

  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:', missing.join(', '));
    console.error('   Please set these in your .env file');
    process.exit(1);
  }

  // Validate JWT_SECRET strength
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    console.warn('⚠️  WARNING: JWT_SECRET should be at least 32 characters long for security');
    console.warn('   Consider using a longer, randomly generated secret');
  }

  // Validate NODE_ENV
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'development';
    console.warn('⚠️  NODE_ENV not set, defaulting to development');
  }

  console.log('✅ Environment variables validated');
};

module.exports = validateEnv;

