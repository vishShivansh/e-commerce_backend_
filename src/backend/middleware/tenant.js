const mongoose = require('mongoose');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const { getTenantConnectionFromRequest } = require('../config/tenantDatabase');
const {
  createProductModel,
  createCategoryModel,
  createSubcategoryModel,
  createProductAttributeModel,
  createOrderModel,
  createBlogModel,
  createBannerModel,
  createWorkshopModel,
  createSEOModel,
  createSettingsModel,
  createReviewModel,
  createCouponModel,
  createWorkshopBookingModel,
  createBillingModel,
  createAIConfigModel,
  createAutomationModel,
  createConversationModel,
  createWorkflowModel
} = require('../models/tenantModels');

/**
 * Extract tenant context from request
 * Priority: 1. User's tenantId, 2. Subdomain, 3. Custom domain, 4. Header
 */
exports.setTenantContext = async (req, res, next) => {
  try {
    // Superadmin bypass - can access all tenants
    if (req.user && req.user.role === 'superadmin') {
      // Superadmin can optionally specify tenantId in header
      if (req.headers['x-tenant-id']) {
        req.tenantId = req.headers['x-tenant-id'];
        // Load tenant for verification
        const tenant = await Tenant.findById(req.tenantId);
        if (tenant) {
          req.tenant = tenant;
        }
      }
      return next();
    }

    // For regular users/admins, get tenantId from user
    if (req.user && req.user.tenantId) {
      req.tenantId = req.user.tenantId;
      // Load tenant for subscription checks
      const tenant = await Tenant.findById(req.user.tenantId);
      if (tenant) {
        req.tenant = tenant;
        console.log(`✅ [Tenant Context] Set from user.tenantId - Tenant: ${tenant.name} (${tenant._id}), User: ${req.user.email}`);
      } else {
        console.warn(`⚠️ [Tenant Context] User has tenantId (${req.user.tenantId}) but tenant not found in main database`);
      }
      return next();
    }

    // Try to get tenant from subdomain or custom domain (for public routes or path-based access)
    const hostname = req.get('host') || req.get('x-frontend-host') || '';
    const subdomain = hostname.split('.')[0];
    
    // Also check X-Tenant-Identifier header (for path-based tenant access)
    const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
    
    if (xTenantIdentifier) {
      console.log(`🔍 [Tenant Context] Checking path-based tenant with identifier: ${xTenantIdentifier}`);
      const tenant = await Tenant.findOne({
        subdomain: xTenantIdentifier.toLowerCase().trim(),
        status: { $in: ['active', 'trial'] }
      });
      
      if (tenant) {
        req.tenantId = tenant._id;
        req.tenant = tenant;
        console.log(`✅ [Tenant Context] Set from X-Tenant-Identifier - Tenant: ${tenant.name} (${tenant._id})`);
        return next();
      }
    }
    
    if (subdomain && subdomain !== 'localhost' && !subdomain.includes(':')) {
      const tenant = await Tenant.findOne({ 
        $or: [
          { subdomain: subdomain.toLowerCase() },
          { customDomain: hostname.toLowerCase() }
        ],
        status: { $in: ['active', 'trial'] } // Only active/trial tenants
      });
      
      if (tenant) {
        req.tenantId = tenant._id;
        req.tenant = tenant; // Store tenant object for subscription checks
        console.log(`✅ [Tenant Context] Set from subdomain/domain - Tenant: ${tenant.name} (${tenant._id}), Subdomain: ${subdomain}`);
        return next();
      }
    }

    // If no tenant found and user is authenticated but not superadmin
    if (req.user && req.user.role !== 'superadmin') {
      console.error(`❌ [Tenant Context] Tenant context required but not found - User: ${req.user.email}, Role: ${req.user.role}, Has tenantId: ${!!req.user.tenantId}`);
      return res.status(403).json({
        success: false,
        message: 'Tenant context required. Please ensure you are accessing the correct tenant URL or your account is properly associated with a tenant.',
        error: 'TENANT_CONTEXT_MISSING'
      });
    }

    // For unauthenticated requests or superadmin without tenantId, continue
    // (public routes will handle tenant detection separately)
    next();
  } catch (error) {
    console.error(`❌ [Tenant Context] Error setting tenant context:`, error);
    res.status(500).json({
      success: false,
      message: 'Error setting tenant context',
      error: error.message
    });
  }
};

/**
 * Middleware to automatically filter queries by tenantId
 * This adds tenantId to req.query for automatic filtering
 */
exports.filterByTenant = (req, res, next) => {
  // Superadmin can see all data (unless tenantId is specified)
  if (req.user && req.user.role === 'superadmin' && !req.tenantId) {
    return next(); // No filtering for superadmin
  }

  // Add tenantId to query if not already present
  if (req.tenantId && !req.query.tenantId) {
    req.query.tenantId = req.tenantId.toString();
  }

  next();
};

/**
 * Helper function to build tenant-aware query
 */
exports.buildTenantQuery = (req, baseQuery = {}) => {
  // Superadmin can see all data unless tenantId is specified
  if (req.user && req.user.role === 'superadmin' && !req.tenantId) {
    return baseQuery;
  }

  // For non-superadmin users, tenantId is required
  if (req.user && req.user.role !== 'superadmin' && !req.tenantId) {
    // This should not happen if setTenantContext middleware ran correctly
    // But we'll return an empty query that will match nothing to prevent data leakage
    console.warn('[buildTenantQuery] Warning: tenantId not set for non-superadmin user:', req.user?.email);
    return { ...baseQuery, tenantId: null }; // This will match nothing, preventing data leakage
  }

  // Validate tenantId is a valid ObjectId before adding to query
  if (req.tenantId) {
    // If tenantId is already an ObjectId, use it directly
    if (req.tenantId instanceof mongoose.Types.ObjectId) {
      return { ...baseQuery, tenantId: req.tenantId };
    }
    
    // If tenantId is a string, validate and convert to ObjectId
    if (typeof req.tenantId === 'string') {
      if (!mongoose.Types.ObjectId.isValid(req.tenantId)) {
        console.error('[buildTenantQuery] Invalid tenantId format:', req.tenantId);
        // Return query with invalid ObjectId that will match nothing
        return { ...baseQuery, tenantId: new mongoose.Types.ObjectId('000000000000000000000000') };
      }
      return { ...baseQuery, tenantId: new mongoose.Types.ObjectId(req.tenantId) };
    }
    
    // For other types, use as-is (shouldn't happen, but handle gracefully)
    return { ...baseQuery, tenantId: req.tenantId };
  }

  return baseQuery;
};

/**
 * Middleware to ensure tenantId is set when creating records
 */
exports.ensureTenantId = (req, res, next) => {
  console.log('[ensureTenantId] Checking tenantId:', {
    userRole: req.user?.role,
    hasTenantIdInBody: !!req.body.tenantId,
    hasTenantIdInHeader: !!req.headers['x-tenant-id'],
    reqTenantId: req.tenantId,
    userTenantId: req.user?.tenantId
  });

  // Superadmin can create records for any tenant if specified
  if (req.user && req.user.role === 'superadmin') {
    // Superadmin can specify tenantId in header
    if (req.headers['x-tenant-id']) {
      req.body.tenantId = req.headers['x-tenant-id'];
      console.log('[ensureTenantId] Superadmin: Using tenantId from header:', req.body.tenantId);
    }
    // For superadmin, tenantId can be set later (e.g., from category in product creation)
    // So we don't require it here
    return next();
  }

  // For regular users, automatically set tenantId from context
  if (req.tenantId && !req.body.tenantId) {
    req.body.tenantId = req.tenantId;
    console.log('[ensureTenantId] Regular user: Set tenantId from context:', req.body.tenantId);
  }

  // Validate tenantId is present for non-superadmin
  if (!req.body.tenantId && (!req.user || req.user.role !== 'superadmin')) {
    console.log('[ensureTenantId] ❌ Tenant ID is required for non-superadmin user');
    return res.status(400).json({
      success: false,
      message: 'Tenant ID is required'
    });
  }

  console.log('[ensureTenantId] ✅ TenantId check passed');
  next();
};

/**
 * Middleware to switch to tenant database and attach models to request
 * This should be used after setTenantContext and before routes that need tenant data
 */
exports.switchToTenantDatabase = async (req, res, next) => {
  try {
    // Skip for routes that use main database (tenant management, auth)
    if (req.path.startsWith('/api/saas/') || 
        req.path.startsWith('/api/auth/') ||
        (req.user?.role === 'superadmin' && !req.tenantId && !req.headers['x-tenant-id'])) {
      console.log(`📊 [Tenant DB] Skipping tenant database switch - Route: ${req.path}, Using main database`);
      return next();
    }

    // Log request details
    const tenantId = req.tenantId || req.headers['x-tenant-id'] || req.user?.tenantId;
    const userEmail = req.user?.email || 'anonymous';
    const userRole = req.user?.role || 'unknown';
    
    if (!tenantId) {
      console.error(`❌ [Tenant DB] No tenant ID found - Route: ${req.method} ${req.path}, User: ${userEmail} (${userRole})`);
      return res.status(403).json({
        success: false,
        message: 'Tenant context is required to access this resource. Please ensure you are accessing the correct tenant URL.',
        error: 'TENANT_ID_MISSING'
      });
    }
    
    console.log(`🔐 [Tenant DB] Authenticating tenant database access - Route: ${req.method} ${req.path}, User: ${userEmail} (${userRole}), Tenant ID: ${tenantId}`);

    // Get tenant connection with retry logic for newly created databases
    try {
      req.tenantConnection = await getTenantConnectionFromRequest(req);
    } catch (connectionError) {
      console.error(`❌ [Tenant DB] Failed to get tenant connection - Tenant ID: ${tenantId}, Error: ${connectionError.message}`);
      
      // Provide helpful error message
      if (connectionError.message.includes('not found in main database')) {
        return res.status(404).json({
          success: false,
          message: 'Tenant not found. Please verify the tenant exists and is active.',
          error: 'TENANT_NOT_FOUND'
        });
      }
      
      if (connectionError.message.includes('timeout') || connectionError.message.includes('ECONNREFUSED')) {
        return res.status(503).json({
          success: false,
          message: 'Tenant database is temporarily unavailable. Please try again in a few moments. If this is a newly created tenant, the database may still be initializing.',
          error: 'TENANT_DB_UNAVAILABLE',
          retryAfter: 5 // seconds
        });
      }
      
      return res.status(500).json({
        success: false,
        message: 'Error accessing tenant database',
        error: connectionError.message
      });
    }
    
    // Log database name
    const dbName = req.tenantConnection.name;
    console.log(`✅ [Tenant DB] Authenticated and switched to tenant database - Database: ${dbName}, Route: ${req.method} ${req.path}`);
    
    // Verify connection is ready
    if (req.tenantConnection.readyState !== 1) {
      console.error(`❌ [Tenant DB] Connection not ready - State: ${req.tenantConnection.readyState}, Database: ${dbName}`);
      return res.status(503).json({
        success: false,
        message: 'Tenant database connection is not ready. Please try again.',
        error: 'TENANT_DB_NOT_READY'
      });
    }
    
    // Attach model factories to request for easy access
    console.log(`🔧 [Tenant DB] Creating models for database: ${dbName}`);
    req.models = {
      Product: createProductModel(req.tenantConnection),
      Category: createCategoryModel(req.tenantConnection),
      Subcategory: createSubcategoryModel(req.tenantConnection),
      ProductAttribute: createProductAttributeModel(req.tenantConnection),
      Order: createOrderModel(req.tenantConnection),
      Blog: createBlogModel(req.tenantConnection),
      Banner: createBannerModel(req.tenantConnection),
      Workshop: createWorkshopModel(req.tenantConnection),
      SEO: createSEOModel(req.tenantConnection),
      Settings: createSettingsModel(req.tenantConnection),
      Review: createReviewModel(req.tenantConnection),
      Coupon: createCouponModel(req.tenantConnection),
      WorkshopBooking: createWorkshopBookingModel(req.tenantConnection),
      Billing: createBillingModel(req.tenantConnection),
      AIConfig: createAIConfigModel(req.tenantConnection),
      Automation: createAutomationModel(req.tenantConnection),
      Conversation: createConversationModel(req.tenantConnection),
      Workflow: createWorkflowModel(req.tenantConnection)
    };
    
    // Verify models are bound to correct connection
    const modelDbName = req.models.Category.db?.databaseName || req.models.Category.db?.name || 'unknown';
    console.log(`✅ [Tenant DB] Models created - Category model database: ${modelDbName}`);
    
    if (modelDbName !== dbName && modelDbName !== 'unknown') {
      console.warn(`⚠️ [Tenant DB] Model database mismatch - Expected: ${dbName}, Got: ${modelDbName}`);
    }
    
    next();
  } catch (error) {
    console.error(`❌ [Tenant DB] Error switching to tenant database - Route: ${req.method} ${req.path}, Error:`, error.message);
    console.error(`❌ [Tenant DB] Error stack:`, error.stack);
    return res.status(500).json({
      success: false,
      message: 'Error accessing tenant database',
      error: error.message
    });
  }
};

