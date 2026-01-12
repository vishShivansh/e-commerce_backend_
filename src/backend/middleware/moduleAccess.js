const TenantModule = require('../models/TenantModule');
const MODULE_DEFINITIONS = require('../config/modules');

/**
 * Middleware to check if tenant has access to a specific module
 * @param {String} moduleCode - Module code to check (e.g., 'BLOGS', 'WORKSHOPS')
 */
exports.checkModuleAccess = (moduleCode) => {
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

      // Check if module exists
      const moduleDef = MODULE_DEFINITIONS[moduleCode.toUpperCase()];
      if (!moduleDef) {
        return res.status(400).json({
          success: false,
          message: 'Invalid module code'
        });
      }

      // Check if module is enabled for tenant
      const tenantModule = await TenantModule.findOne({
        tenantId: req.tenantId,
        moduleCode: moduleCode.toUpperCase(),
        enabled: true
      });

      if (!tenantModule) {
        return res.status(403).json({
          success: false,
          message: `Module '${moduleDef.name}' is not enabled for your tenant`,
          moduleCode: moduleCode.toUpperCase(),
          status: 'module_disabled'
        });
      }

      next();
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error checking module access',
        error: error.message
      });
    }
  };
};

