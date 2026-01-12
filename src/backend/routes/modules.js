const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const TenantModule = require('../models/TenantModule');
const Tenant = require('../models/Tenant');
const MODULE_DEFINITIONS = require('../config/modules');

const router = express.Router();

/**
 * @route   GET /api/modules/definitions
 * @desc    Get all available modules
 * @access  Authenticated users (admin, tenant_admin, superadmin)
 */
router.get('/definitions', protect, async (req, res) => {
  try {
    const modules = Object.values(MODULE_DEFINITIONS);
    res.json({
      success: true,
      modules
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/modules/tenant/:tenantId
 * @desc    Get modules for a specific tenant
 * @access  Super Admin or Tenant Admin (own tenant)
 */
router.get('/tenant/:tenantId', protect, async (req, res) => {
  try {
    const { tenantId } = req.params;
    
    // Check authorization: superadmin can view any, tenant_admin/admin can view their own
    const isSuperAdmin = req.user.role === 'superadmin';
    
    // Get user with tenantId populated
    const User = require('../models/User');
    const userWithTenant = await User.findById(req.user.id).select('role tenantId');
    
    if (!userWithTenant) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    // Compare tenantIds as strings
    const userTenantId = userWithTenant.tenantId?.toString();
    const requestedTenantId = tenantId.toString();
    
    // Allow if superadmin, or if tenant_admin/admin and tenantIds match
    // Also allow admin users without tenantId (legacy support - they can view any tenant's modules)
    const isAuthorized = isSuperAdmin || 
      (userWithTenant.role === 'admin' && !userTenantId) || // Legacy admin without tenantId
      ((userWithTenant.role === 'tenant_admin' || userWithTenant.role === 'admin') && 
       userTenantId && userTenantId === requestedTenantId);
    
    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view modules for this tenant',
        debug: {
          userRole: userWithTenant.role,
          userTenantId: userTenantId,
          requestedTenantId: requestedTenantId,
          isSuperAdmin: isSuperAdmin,
          isLegacyAdmin: userWithTenant.role === 'admin' && !userTenantId
        }
      });
    }
    
    const tenantModules = await TenantModule.find({ tenantId });
    const allModules = Object.values(MODULE_DEFINITIONS);
    
    // Merge with enabled status
    const modulesWithStatus = allModules.map(module => {
      const tenantModule = tenantModules.find(
        tm => tm.moduleCode === module.code
      );
      
      return {
        code: module.code,
        name: module.name,
        description: module.description,
        category: module.category,
        enabled: tenantModule?.enabled || false,
        config: tenantModule?.config || {},
        limits: tenantModule?.limits || {}
      };
    });
    
    res.json({
      success: true,
      modules: modulesWithStatus
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/modules/tenant/:tenantId/:moduleCode/toggle
 * @desc    Enable/disable module for tenant
 * @access  Super Admin OR Tenant Admin (own tenant only)
 */
router.post('/tenant/:tenantId/:moduleCode/toggle', protect, async (req, res) => {
  try {
    const { tenantId, moduleCode } = req.params;
    const { enabled, config, limits } = req.body;
    
    // Verify module exists
    if (!MODULE_DEFINITIONS[moduleCode.toUpperCase()]) {
      return res.status(400).json({
        success: false,
        message: 'Invalid module code'
      });
    }
    
    // Authorization check: Superadmin can toggle any tenant, tenant_admin can only toggle their own
    const isSuperAdmin = req.user.role === 'superadmin';
    const User = require('../models/User');
    const userWithTenant = await User.findById(req.user.id).select('role tenantId');
    
    if (!isSuperAdmin) {
      // For tenant admins, verify they're controlling their own tenant
      const userTenantId = userWithTenant?.tenantId?.toString();
      const requestedTenantId = tenantId.toString();
      
      if (!userTenantId || userTenantId !== requestedTenantId) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to control modules for this tenant'
        });
      }
      
      // Tenant admins can only toggle, not superadmins
      if (userWithTenant.role !== 'tenant_admin' && userWithTenant.role !== 'admin') {
        return res.status(403).json({
          success: false,
          message: 'Only tenant admins can control their modules'
        });
      }
    }
    
    const moduleDef = MODULE_DEFINITIONS[moduleCode.toUpperCase()];
    
    // Check dependencies if enabling
    if (enabled) {
      if (moduleDef.dependencies && moduleDef.dependencies.length > 0) {
        const tenantModules = await TenantModule.find({
          tenantId,
          moduleCode: { $in: moduleDef.dependencies },
          enabled: true
        });
        
        if (tenantModules.length !== moduleDef.dependencies.length) {
          return res.status(400).json({
            success: false,
            message: `Module requires dependencies: ${moduleDef.dependencies.join(', ')}`,
            missingDependencies: moduleDef.dependencies.filter(
              dep => !tenantModules.find(tm => tm.moduleCode === dep)
            )
          });
        }
      }
      
      // Check if tenant plan supports this module
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        return res.status(404).json({
          success: false,
          message: 'Tenant not found'
        });
      }
      
      const planHierarchy = { 'free': 0, 'basic': 1, 'pro': 2, 'enterprise': 3 };
      const requiredLevel = planHierarchy[moduleDef.requiredPlan] || 0;
      const currentLevel = planHierarchy[tenant.plan] || 0;
      
      if (currentLevel < requiredLevel) {
        return res.status(403).json({
          success: false,
          message: `Module requires ${moduleDef.requiredPlan} plan or higher. Your current plan is ${tenant.plan}.`
        });
      }
    }
    
    // Update or create tenant module
    const tenantModule = await TenantModule.findOneAndUpdate(
      { tenantId, moduleCode: moduleCode.toUpperCase() },
      {
        enabled,
        config: config || {},
        limits: limits || {},
        enabledAt: enabled ? new Date() : undefined,
        enabledBy: enabled ? req.user._id : undefined,
        disabledAt: !enabled ? new Date() : undefined,
        disabledBy: !enabled ? req.user._id : undefined
      },
      { upsert: true, new: true }
    );
    
    res.json({
      success: true,
      message: `Module ${enabled ? 'enabled' : 'disabled'} successfully`,
      tenantModule
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/modules/usage
 * @desc    Get module usage statistics
 * @access  Super Admin
 */
router.get('/usage', protect, authorize('superadmin'), async (req, res) => {
  try {
    const tenantModules = await TenantModule.find({ enabled: true });
    const allModules = Object.values(MODULE_DEFINITIONS);
    
    const usageStats = allModules.map(module => {
      const enabledModules = tenantModules.filter(tm => tm.moduleCode === module.code);
      
      return {
        moduleCode: module.code,
        name: module.name,
        category: module.category,
        tenantCount: enabledModules.length,
        totalUsage: enabledModules.reduce((sum, tm) => sum + (tm.usage?.usageCount || 0), 0),
        lastUsed: enabledModules.length > 0 
          ? new Date(Math.max(...enabledModules.map(tm => tm.usage?.lastUsed || 0).filter(d => d > 0)))
          : null
      };
    });
    
    res.json({
      success: true,
      usage: usageStats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

module.exports = router;

