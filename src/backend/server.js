const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const path = require('path');
const { connectDB } = require('./config/database');
const { isS3Configured } = require('./config/s3');
const { getAllowedOrigins, isDevelopment, isValidTenantOrigin } = require('./config/urls');
const { apiLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');
const validateEnv = require('./middleware/validateEnv');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../.env') });

// Validate environment variables
validateEnv();

const app = express();

// Security middleware - Helmet for security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  crossOriginEmbedderPolicy: false, // Allow embedding if needed
  crossOriginResourcePolicy: { policy: "cross-origin" } // Allow cross-origin requests
}));

// Request timeout (30 seconds)
app.use((req, res, next) => {
  req.setTimeout(30000, () => {
    res.status(408).json({
      success: false,
      message: 'Request timeout'
    });
  });
  next();
});

// CORS configuration - Allow all frontends (user, admin, SaaS admin)
const allowedOrigins = getAllowedOrigins();

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // Check if origin is in allowed list or if FRONTEND_URL allows all
    if (process.env.USER_FRONTEND_URL === '*' || allowedOrigins.includes(origin)) {
      console.log(`✅ [CORS] Allowing explicitly configured origin: ${origin}`);
      return callback(null, true);
    }
    
    // Check if it's a valid tenant subdomain (supports multi-tenant SaaS)
    if (isValidTenantOrigin(origin)) {
      return callback(null, true);
    }
    
    // For development only, allow localhost on any port (including subdomain.localhost)
    if (isDevelopment && (
      origin.startsWith('http://localhost:') || 
      origin.startsWith('http://127.0.0.1:') ||
      origin.includes('.localhost:') ||
      origin.match(/^http:\/\/[a-z0-9-]+\.localhost:\d+$/)
    )) {
      console.log(`✅ [CORS] Allowing development origin: ${origin}`);
      return callback(null, true);
    }
    
    // Reject all other origins
    console.warn(`❌ [CORS] Blocked origin: ${origin}`);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Frontend-Host', 'X-Tenant-Identifier'],
  exposedHeaders: ['RateLimit-Reset', 'RateLimit-Remaining', 'RateLimit-Limit']
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Apply rate limiting to all API routes (except SaaS admin routes which have higher limits)
// Exclude SaaS routes from general limiter since they have their own admin limiter
app.use('/api', (req, res, next) => {
  // Skip rate limiting for SaaS admin routes (they have their own limiter)
  if (req.path.startsWith('/saas') || req.path.startsWith('/modules')) {
    return next();
  }
  
  // In development: Skip rate limiting for public routes to prevent 429 errors during testing
  // Public routes are meant to be accessible and don't need strict rate limiting in dev
  if (isDevelopment && req.path.startsWith('/public')) {
    return next();
  }
  
  apiLimiter(req, res, next);
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/firebase-auth', require('./routes/firebaseAuth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/subcategories', require('./routes/subcategories'));
app.use('/api/upload', require('./routes/upload'));
app.use('/api/banners', require('./routes/banners'));
app.use('/api/blogs', require('./routes/blogs'));
app.use('/api/workshops', require('./routes/workshops'));
app.use('/api/workshop-bookings', require('./routes/workshopBookings'));
app.use('/api/seo', require('./routes/seo'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/reviews', require('./routes/reviewsAdmin'));
app.use('/api/automation', require('./routes/automation'));
app.use('/api/ai-config', require('./routes/aiConfig'));
app.use('/api/workflows', require('./routes/workflows'));
app.use('/api/conversations', require('./routes/conversations'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/coupons', require('./routes/coupons'));
app.use('/api/invoices', require('./routes/invoices'));
app.use('/api/product-attributes', require('./routes/productAttributes'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/razorpay', require('./routes/razorpay'));
app.use('/api/user', require('./routes/userProfile'));
app.use('/api/users', require('./routes/users'));

// Theme Configuration routes (SuperAdmin)
app.use('/api/theme', require('./routes/theme'));

// SaaS Admin routes (super admin only) - with higher rate limit
const { adminLimiter } = require('./middleware/rateLimiter');
const saasRouter = require('./routes/saas');
app.use('/api/saas', (req, res, next) => {
  console.log('[Server] SaaS route request:', {
    method: req.method,
    url: req.url,
    originalUrl: req.originalUrl,
    path: req.path,
    params: req.params
  });
  next();
}, adminLimiter, saasRouter);

// Debug: Log unmatched SaaS routes (must come AFTER the router)
app.use('/api/saas', (req, res, next) => {
  console.log('[Server] ⚠️  Unmatched SaaS route (404):', {
    method: req.method,
    url: req.url,
    originalUrl: req.originalUrl,
    path: req.path
  });
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    hint: 'Check server logs for registered routes'
  });
});

app.use('/api/modules', adminLimiter, require('./routes/modules'));

// Subscription routes
app.use('/api/subscriptions', require('./routes/subscriptions'));

// Debug: Log all unmatched routes
app.use('/api/saas', (req, res, next) => {
  // This will only run if no route matched
  console.log('[Server] ⚠️  Unmatched SaaS route:', {
    method: req.method,
    url: req.url,
    originalUrl: req.originalUrl,
    path: req.path
  });
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    availableRoutes: 'Check server logs for registered routes'
  });
});

// Billing routes
app.use('/api/billing', require('./routes/billing'));

// Public routes (no authentication required)
app.use('/api/public', require('./routes/public'));

// Health check (no rate limiting)
app.get('/api/health', (req, res) => {
  const { getConnectionStatus } = require('./config/database');
  const dbStatus = getConnectionStatus();
  
  res.json({ 
    status: 'OK', 
    message: 'Server is running',
    database: dbStatus,
    s3: {
      configured: isS3Configured()
    }
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Connect to MongoDB and start server
const startServer = async () => {
  let dbConnected = false;

  // Try to connect to MongoDB
  try {
    await connectDB();
    dbConnected = true;
    
    // Seed admin user if it doesn't exist (only in development)
    if (isDevelopment && process.env.SEED_ADMIN !== 'false') {
      try {
        const User = require('./models/User');
        const adminExists = await User.findOne({ email: 'superadmin@admin.com' });
        
        if (!adminExists) {
          const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
          await User.create({
            username: 'superadmin',
            email: 'superadmin@admin.com',
            password: adminPassword,
            role: 'superadmin'
          });
          console.log('✅ Default super admin user created!');
          console.log('📧 Email: superadmin@admin.com');
          console.log('🔑 Password:', adminPassword);
          console.log('⚠️  WARNING: Change default admin password in production!');
        }
      } catch (error) {
        console.log('Note: Could not seed admin user (may already exist)');
      }
    } else if (!isDevelopment && process.env.SEED_ADMIN === 'true') {
      console.warn('⚠️  WARNING: Admin seeding is enabled in production. This is not recommended.');
    }
  } catch (error) {
    console.error('\n⚠️  MongoDB connection failed. Server will start but API will not work.');
    console.error('   Please fix MongoDB connection and restart the server.\n');
    dbConnected = false;
  }

  // Check S3 configuration
  if (isS3Configured()) {
    console.log('✅ S3 storage is configured');
  } else {
    console.warn('⚠️  S3 storage is not configured. Image uploads will not work.');
      console.warn('   Please set S3_Access_Key_ID, S3_Secret_Access_Key, S3_Region, and S3_Bucket in .env');
  }

  // Start server regardless of MongoDB connection
  const PORT = process.env.PORT || 5000;
  if (!process.env.PORT) {
    console.warn('⚠️  PORT environment variable not set, using default: 5000');
  }
  app.listen(PORT, () => {
    console.log(`\n🚀 Server is running on port ${PORT}`);
    console.log(`📡 API: http://localhost:${PORT}/api`);
    if (!dbConnected) {
      console.log(`\n⚠️  WARNING: MongoDB is not connected. API endpoints will not work.`);
    }
  });
};

// Start the server
startServer();

