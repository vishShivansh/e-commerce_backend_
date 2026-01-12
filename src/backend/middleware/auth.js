const jwt = require('jsonwebtoken');
const User = require('../models/User');

exports.protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    console.log('[Auth Middleware] Request:', {
      method: req.method,
      path: req.path,
      originalUrl: req.originalUrl,
      hasToken: !!token,
      tokenLength: token ? token.length : 0
    });

    if (!token) {
      console.log('[Auth Middleware] ❌ No token provided');
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route'
      });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id).select('-password');
      
      console.log('[Auth Middleware] User authenticated:', {
        userId: req.user?._id,
        role: req.user?.role,
        email: req.user?.email
      });
      
      if (!req.user) {
        console.log('[Auth Middleware] ❌ User not found in database');
        return res.status(401).json({
          success: false,
          message: 'User not found'
        });
      }

      // Add tenantId to request if user has one (except superadmin)
      if (req.user && req.user.tenantId && req.user.role !== 'superadmin') {
        req.tenantId = req.user.tenantId;
      }

      next();
    } catch (error) {
      console.log('[Auth Middleware] ❌ Token verification failed:', error.message);
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

exports.authorize = (...roles) => {
  return (req, res, next) => {
    console.log('[Auth Middleware] Authorize check:', {
      userRole: req.user?.role,
      requiredRoles: roles,
      authorized: roles.includes(req.user?.role) || req.user?.role === 'superadmin'
    });
    
    // Superadmin has access to all routes
    if (req.user && req.user.role === 'superadmin') {
      console.log('[Auth Middleware] ✅ Superadmin access granted');
      return next();
    }
    
    if (!roles.includes(req.user.role)) {
      console.log('[Auth Middleware] ❌ Unauthorized role:', req.user.role);
      return res.status(403).json({
        success: false,
        message: `User role '${req.user.role}' is not authorized to access this route`
      });
    }
    
    console.log('[Auth Middleware] ✅ Authorization passed');
    next();
  };
};

