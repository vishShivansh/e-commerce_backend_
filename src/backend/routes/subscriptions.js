const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const subscriptionService = require('../services/subscriptionService');
const Tenant = require('../models/Tenant');

const router = express.Router();

// All routes require authentication
router.use(protect);

/**
 * @route   GET /api/subscriptions/status/:tenantId
 * @desc    Get subscription status for a tenant
 * @access  Private (Superadmin or Tenant Admin)
 */
router.get('/status/:tenantId', async (req, res) => {
  try {
    // Only superadmin or tenant admin can check status
    const isSuperAdmin = req.user.role === 'superadmin';
    const isTenantAdmin = req.user.role === 'tenant_admin' && req.user.tenantId?.toString() === req.params.tenantId;

    if (!isSuperAdmin && !isTenantAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view subscription status'
      });
    }

    const status = await subscriptionService.getSubscriptionStatus(req.params.tenantId);
    
    res.json({
      success: true,
      subscription: status
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching subscription status',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/subscriptions/status
 * @desc    Get subscription status for current tenant (tenant admin)
 * @access  Private (Tenant Admin)
 */
router.get('/status', async (req, res) => {
  try {
    if (req.user.role !== 'tenant_admin' || !req.user.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view subscription status'
      });
    }

    const status = await subscriptionService.getSubscriptionStatus(req.user.tenantId.toString());
    
    res.json({
      success: true,
      subscription: status
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching subscription status',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/subscriptions/activate
 * @desc    Activate subscription for a tenant
 * @access  Private (Superadmin only)
 */
router.post('/activate', authorize('superadmin'), async (req, res) => {
  try {
    const { tenantId, plan, billingCycle, startDate } = req.body;

    if (!tenantId || !plan) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID and plan are required'
      });
    }

    const tenant = await subscriptionService.activateSubscription(
      tenantId,
      plan,
      billingCycle || 'monthly',
      startDate ? new Date(startDate) : null
    );

    res.json({
      success: true,
      message: 'Subscription activated successfully',
      tenant: {
        id: tenant._id,
        plan: tenant.plan,
        status: tenant.status,
        subscription: tenant.subscription
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error activating subscription',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/subscriptions/suspend
 * @desc    Suspend a tenant subscription
 * @access  Private (Superadmin only)
 */
router.post('/suspend', authorize('superadmin'), async (req, res) => {
  try {
    const { tenantId, reason } = req.body;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const tenant = await subscriptionService.suspendSubscription(tenantId, reason);

    res.json({
      success: true,
      message: 'Subscription suspended successfully',
      tenant: {
        id: tenant._id,
        status: tenant.status
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error suspending subscription',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/subscriptions/reactivate
 * @desc    Reactivate a suspended subscription
 * @access  Private (Superadmin only)
 */
router.post('/reactivate', authorize('superadmin'), async (req, res) => {
  try {
    const { tenantId } = req.body;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const tenant = await subscriptionService.reactivateSubscription(tenantId);

    res.json({
      success: true,
      message: 'Subscription reactivated successfully',
      tenant: {
        id: tenant._id,
        status: tenant.status
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || 'Error reactivating subscription',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/subscriptions/renew
 * @desc    Manually renew a subscription
 * @access  Private (Superadmin only)
 */
router.post('/renew', authorize('superadmin'), async (req, res) => {
  try {
    const { tenantId } = req.body;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const tenant = await subscriptionService.renewSubscription(tenantId);

    if (!tenant) {
      return res.status(400).json({
        success: false,
        message: 'Subscription cannot be renewed. Auto-renew may be disabled or subscription is not active.'
      });
    }

    res.json({
      success: true,
      message: 'Subscription renewed successfully',
      tenant: {
        id: tenant._id,
        status: tenant.status,
        subscription: tenant.subscription
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error renewing subscription',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/subscriptions/plan
 * @desc    Update subscription plan
 * @access  Private (Superadmin only)
 */
router.put('/plan', authorize('superadmin'), async (req, res) => {
  try {
    const { tenantId, plan, billingCycle } = req.body;

    if (!tenantId || !plan) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID and plan are required'
      });
    }

    const tenant = await subscriptionService.updatePlan(tenantId, plan, billingCycle);

    res.json({
      success: true,
      message: 'Plan updated successfully',
      tenant: {
        id: tenant._id,
        plan: tenant.plan,
        subscription: tenant.subscription
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating plan',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/subscriptions/check-expired
 * @desc    Manually trigger expired subscription check (for testing)
 * @access  Private (Superadmin only)
 */
router.post('/check-expired', authorize('superadmin'), async (req, res) => {
  try {
    const results = await subscriptionService.checkExpiredSubscriptions();

    res.json({
      success: true,
      message: 'Expired subscriptions checked',
      results: {
        expired: results.expired.length,
        renewed: results.renewed.length,
        errors: results.errors.length,
        details: results
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error checking expired subscriptions',
      error: error.message
    });
  }
});

module.exports = router;

