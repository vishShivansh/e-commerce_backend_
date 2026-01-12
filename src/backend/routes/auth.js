const express = require('express');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const { protect } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Helper function to get tenant from request (by subdomain, custom domain, or path-based identifier)
const getTenantFromRequest = async (req) => {
  try {
    // Check for path-based tenant first (via X-Tenant-Identifier header)
    const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
    
    if (xTenantIdentifier) {
      console.log('[Auth] Checking path-based tenant with identifier:', xTenantIdentifier);
      const tenant = await Tenant.findOne({
        subdomain: xTenantIdentifier.toLowerCase().trim(),
        status: { $in: ['active', 'trial'] }
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Auth] ✅ Found by path-based identifier:', tenant.name);
        return tenant;
      }
    }
    
    // Get hostname from various sources
    let hostname = req.get('host') || req.headers.host || '';
    const xFrontendHost = req.get('x-frontend-host') || req.headers['x-frontend-host'] || '';
    const origin = req.get('origin') || req.get('referer') || req.headers.origin || req.headers.referer || '';
    
    if (xFrontendHost) {
      if (!xFrontendHost.includes(':')) {
        const hostPort = req.get('host')?.includes(':') ? `:${req.get('host').split(':')[1]}` : '';
        hostname = xFrontendHost + hostPort;
      } else {
        hostname = xFrontendHost;
      }
    } else if (origin) {
      try {
        const originUrl = new URL(origin);
        hostname = originUrl.hostname + (originUrl.port ? `:${originUrl.port}` : '');
      } catch (e) {
        // Continue with original hostname
      }
    }
    
    const hostnameWithoutPort = hostname.split(':')[0];
    const subdomain = hostnameWithoutPort.split('.')[0];
    
    let tenant = null;
    
    // Try custom domain first
    if (hostnameWithoutPort && !hostnameWithoutPort.includes('localhost') && hostnameWithoutPort !== '127.0.0.1') {
      tenant = await Tenant.findOne({ 
        customDomain: hostnameWithoutPort.toLowerCase(),
        status: { $in: ['active', 'trial'] }
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Auth] ✅ Found by custom domain:', tenant.name);
        return tenant;
      }
    }
    
    // Try subdomain
    if (!tenant && subdomain && subdomain !== 'localhost' && subdomain !== '127' && subdomain !== 'www') {
      tenant = await Tenant.findOne({ 
        subdomain: subdomain.toLowerCase(),
        status: { $in: ['active', 'trial'] }
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Auth] ✅ Found by subdomain:', tenant.name);
        return tenant;
      }
    }
    
    console.log('[Auth] ❌ No tenant found for request');
    return null;
  } catch (error) {
    console.error('[Auth] ❌ Error getting tenant from request:', error);
    return null;
  }
};

// Generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
router.post('/register', 
  authLimiter,
  [
    body('username')
      .trim()
      .isLength({ min: 3, max: 30 })
      .withMessage('Username must be between 3 and 30 characters')
      .matches(/^[a-zA-Z0-9_]+$/)
      .withMessage('Username can only contain letters, numbers, and underscores'),
    body('email')
      .isEmail()
      .normalizeEmail()
      .withMessage('Please provide a valid email'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters long')
  ],
  async (req, res) => {
    try {
      // Check validation errors
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }

      // Get tenant from request
      const tenant = await getTenantFromRequest(req);
      if (!tenant) {
        return res.status(404).json({
          success: false,
          message: 'Tenant not found. Please access the site from a valid tenant URL.'
        });
      }

      const { username, email, password } = req.body;

      // Check if user exists (scoped to tenant for username, globally unique for email)
      const userExists = await User.findOne({ 
        $or: [
          { email },
          { username, tenantId: tenant._id }
        ]
      });
      if (userExists) {
        return res.status(400).json({
          success: false,
          message: userExists.email === email ? 'Email already registered' : 'Username already taken'
        });
      }

      // Create user with tenantId
      const user = await User.create({
        username,
        email,
        password,
        tenantId: tenant._id,
        role: 'user' // Default role for customer signups
      });

      const token = generateToken(user._id);

      res.status(201).json({
        success: true,
        token,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          tenantId: user.tenantId
        }
      });
    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login',
  authLimiter,
  [
    body('email')
      .isEmail()
      .normalizeEmail()
      .withMessage('Please provide a valid email'),
    body('password')
      .notEmpty()
      .withMessage('Password is required')
  ],
  async (req, res) => {
    try {
      // Check validation errors
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }

      const { email, password } = req.body;

      // Check for user (email is globally unique)
      const user = await User.findOne({ email }).select('+password');
      if (!user) {
        console.error('[Auth] Login failed - user not found:', email);
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }
      
      console.log('[Auth] User found:', {
        email: user.email,
        role: user.role,
        hasPassword: !!user.password,
        tenantId: user.tenantId
      });

      // For superadmin, allow login without tenant check
      if (user.role === 'superadmin') {
        // Check if password matches
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
          console.error('[Auth] Super admin login failed - password mismatch');
          console.error('[Auth] User email:', user.email);
          console.error('[Auth] User role:', user.role);
          return res.status(401).json({
            success: false,
            message: 'Invalid credentials'
          });
        }
        
        console.log('[Auth] ✅ Super admin login successful:', user.email);

        const token = generateToken(user._id);

        return res.json({
          success: true,
          token,
          user: {
            id: user._id,
            username: user.username,
            email: user.email,
            role: user.role,
            tenantId: user.tenantId
          }
        });
      }

      // For non-superadmin users, require tenant
      const tenant = await getTenantFromRequest(req);
      if (!tenant) {
        console.error('[Auth] Login failed - tenant not found for user:', user.email);
        return res.status(404).json({
          success: false,
          message: 'Tenant not found. Please access the site from a valid tenant URL.'
        });
      }

      // Verify user belongs to the tenant
      if (user.tenantId && user.tenantId.toString() !== tenant._id.toString()) {
        console.error('[Auth] Login failed - tenant mismatch:', {
          userEmail: user.email,
          userTenantId: user.tenantId?.toString(),
          requestTenantId: tenant._id.toString()
        });
        return res.status(403).json({
          success: false,
          message: 'Access denied. This account belongs to a different tenant.'
        });
      }

      // Check if password matches
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        console.error('[Auth] Login failed - password mismatch for user:', user.email);
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }
      
      console.log('[Auth] ✅ Tenant admin login successful:', {
        email: user.email,
        role: user.role,
        tenantId: user.tenantId?.toString()
      });

      const token = generateToken(user._id);

      res.json({
        success: true,
        token,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          tenantId: user.tenantId
        }
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

// @route   GET /api/auth/me
// @desc    Get current logged in user
// @access  Private
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    res.json({
      success: true,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone || user.profile?.phone,
        role: user.role,
        tenantId: user.tenantId,
        profile: user.profile
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

module.exports = router;

