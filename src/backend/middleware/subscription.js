const Tenant = require('../models/Tenant');

/**
 * Middleware to check if tenant subscription is active
 * Blocks access if tenant is suspended or expired
 */
exports.checkSubscriptionStatus = async (req, res, next) => {
  try {
    // Superadmin bypass
    if (req.user && req.user.role === 'superadmin') {
      return next();
    }

    // Get tenant from context
    if (!req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Tenant context required'
      });
    }

    const tenant = await Tenant.findById(req.tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    // Check subscription status
    const now = new Date();
    const isExpired = tenant.subscription?.endDate && tenant.subscription.endDate < now;

    // Block access if suspended or expired
    if (tenant.status === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended. Please contact support.',
        status: 'suspended',
        tenantId: tenant._id
      });
    }

    if (tenant.status === 'expired' || isExpired) {
      return res.status(403).json({
        success: false,
        message: 'Your subscription has expired. Please renew to continue.',
        status: 'expired',
        tenantId: tenant._id,
        endDate: tenant.subscription?.endDate
      });
    }

    // Allow access if active
    if (tenant.status === 'active') {
      return next();
    }

    // For trial status, allow access but could add limits
    if (tenant.status === 'trial') {
      return next();
    }

    // Default: block access
    return res.status(403).json({
      success: false,
      message: 'Access denied. Invalid subscription status.',
      status: tenant.status
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error checking subscription status',
      error: error.message
    });
  }
};

/**
 * Middleware to check if tenant plan supports a feature
 * @param {String} requiredPlan - Minimum plan required
 */
exports.checkPlanAccess = (requiredPlan) => {
  return async (req, res, next) => {
    try {
      // Superadmin bypass
      if (req.user && req.user.role === 'superadmin') {
        return next();
      }

      if (!req.tenantId) {
        return res.status(403).json({
          success: false,
          message: 'Tenant context required'
        });
      }

      const tenant = await Tenant.findById(req.tenantId);
      if (!tenant) {
        return res.status(404).json({
          success: false,
          message: 'Tenant not found'
        });
      }

      const planHierarchy = { 'free': 0, 'basic': 1, 'pro': 2, 'enterprise': 3 };
      const requiredLevel = planHierarchy[requiredPlan] || 0;
      const currentLevel = planHierarchy[tenant.plan] || 0;

      if (currentLevel < requiredLevel) {
        return res.status(403).json({
          success: false,
          message: `This feature requires ${requiredPlan} plan or higher. Your current plan is ${tenant.plan}.`,
          currentPlan: tenant.plan,
          requiredPlan: requiredPlan
        });
      }

      next();
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error checking plan access',
        error: error.message
      });
    }
  };
};

