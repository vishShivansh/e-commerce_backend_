const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { FRONTEND_BASE_URL, USER_FRONTEND_URL } = require('../config/urls');
const { createTenantDatabase, getTenantDatabaseName } = require('../config/tenantDatabase');

const router = express.Router();

/**
 * Generate path-based frontend URL for tenant
 * Format: https://domain.com/{subdomain} or http://localhost:3000/{subdomain}
 * Handles localhost with and without ports
 * @param {string} subdomain - Tenant subdomain
 * @returns {string|null} - Generated frontend URL or null if USER_FRONTEND_URL not set
 */
const generatePathBasedFrontendUrl = (subdomain) => {
  if (!USER_FRONTEND_URL || !subdomain) {
    return null;
  }
  
  try {
    // Parse the URL to handle ports properly
    const url = new URL(USER_FRONTEND_URL);
    
    // Remove trailing slash from pathname if present
    const pathname = url.pathname.replace(/\/$/, '');
    
    // Reconstruct URL with subdomain path
    // Preserve protocol, hostname, and port (if present)
    const port = url.port ? `:${url.port}` : '';
    const baseUrl = `${url.protocol}//${url.hostname}${port}${pathname}`;
    
    // Generate path-based URL: https://domain.com/{subdomain} or http://localhost:3000/{subdomain}
    return `${baseUrl}/${subdomain}`;
  } catch (error) {
    // If URL parsing fails, fallback to simple string concatenation
    // Remove trailing slash from base URL if present
    const baseUrl = USER_FRONTEND_URL.replace(/\/$/, '');
    // Generate path-based URL: https://domain.com/{subdomain}
    return `${baseUrl}/${subdomain}`;
  }
};

// All routes require superadmin
router.use((req, res, next) => {
  console.log('[SaaS Router] Request received:', {
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    params: req.params,
    query: req.query
  });
  next();
});
router.use(protect);
router.use(authorize('superadmin'));

/**
 * @route   GET /api/saas/dashboard/stats
 * @desc    Get platform dashboard statistics
 * @access  Super Admin
 */
router.get('/dashboard/stats', async (req, res) => {
  try {
    const totalTenants = await Tenant.countDocuments();
    const activeTenants = await Tenant.countDocuments({ status: 'active' });
    const totalUsers = await User.countDocuments({ role: { $ne: 'superadmin' } });
    
    // TODO: Calculate total revenue from subscriptions
    const totalRevenue = 0;

    res.json({
      success: true,
      stats: {
        totalTenants,
        activeTenants,
        totalUsers,
        totalRevenue
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard stats',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/saas/tenants
 * @desc    Get all tenants with filters
 * @access  Super Admin
 */
router.get('/tenants', async (req, res) => {
  try {
    const { status, plan, search } = req.query;
    
    let query = {};
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    if (plan && plan !== 'all') {
      query.plan = plan;
    }
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { subdomain: { $regex: search, $options: 'i' } },
        { customDomain: { $regex: search, $options: 'i' } }
      ];
    }
    
    const tenants = await Tenant.find(query)
      .populate('owner', 'email username')
      .sort({ createdAt: -1 });
    
    // Add database name to each tenant
    const tenantsWithDbName = tenants.map(tenant => {
      const tenantObj = tenant.toObject();
      tenantObj.databaseName = getTenantDatabaseName(tenant);
      return tenantObj;
    });
    
    res.json({
      success: true,
      tenants: tenantsWithDbName
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching tenants',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/saas/tenants/:id
 * @desc    Get tenant by ID
 * @access  Super Admin
 */
router.get('/tenants/:id', async (req, res) => {
  try {
    const tenantId = req.params.id;
    console.log('Fetching tenant:', tenantId);
    
    const tenant = await Tenant.findById(tenantId)
      .populate('owner', 'email username');
    
    if (!tenant) {
      console.log('Tenant not found:', tenantId);
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    console.log('Tenant found:', tenant.name);
    
    // Fetch tenant settings (try by reference first, then by tenantId)
    let tenantSettings = null;
    const TenantSettings = require('../models/TenantSettings');
    
    try {
      // Check if tenant has settings reference
      const settingsRef = tenant.settings;
      console.log('Tenant settings reference:', settingsRef);
      
      if (settingsRef) {
        // Try to fetch by reference (could be ObjectId string or ObjectId object)
        try {
          if (typeof settingsRef === 'string') {
            tenantSettings = await TenantSettings.findById(settingsRef);
          } else if (settingsRef._id) {
            tenantSettings = await TenantSettings.findById(settingsRef._id);
          } else if (settingsRef.tenantId) {
            // Already populated object
            tenantSettings = settingsRef;
          }
        } catch (error) {
          console.error('Error fetching settings by reference:', error.message);
        }
      }
      
      // If not found by reference, try by tenantId
      if (!tenantSettings) {
        console.log('Fetching settings by tenantId:', tenant._id);
        tenantSettings = await TenantSettings.findOne({ tenantId: tenant._id });
        
        // If still not found, check if there's a global Settings that should be migrated
        if (!tenantSettings) {
          console.log('No TenantSettings found, checking for global Settings to migrate...');
          const Settings = require('../models/Settings');
          const globalSettings = await Settings.findOne();
          
          if (globalSettings) {
            console.log('Found global Settings, migrating to TenantSettings...');
            // Migrate global settings to TenantSettings
            const globalSettingsObj = globalSettings.toObject();
            delete globalSettingsObj._id;
            delete globalSettingsObj.__v;
            
            tenantSettings = await TenantSettings.create({
              tenantId: tenant._id,
              ...globalSettingsObj
            });
            
            // Link to tenant
            tenant.settings = tenantSettings._id;
            await tenant.save();
            console.log('Migrated Settings to TenantSettings and linked to tenant');
          }
        } else {
          // If found, link it to tenant
          if (!tenant.settings) {
            tenant.settings = tenantSettings._id;
            await tenant.save();
            console.log('Linked settings to tenant');
          }
        }
      }
      
      // Process logo with pre-signed URL if it exists
      if (tenantSettings) {
        // Convert to plain object
        tenantSettings = tenantSettings.toObject ? tenantSettings.toObject() : JSON.parse(JSON.stringify(tenantSettings));
        
        if (tenantSettings.logo) {
          try {
            const { getPreSignedURLFromURL } = require('../config/s3');
            tenantSettings.logo = await getPreSignedURLFromURL(tenantSettings.logo, 3600); // 1 hour expiry
          } catch (error) {
            console.error('Error processing logo:', error.message);
            // Continue even if logo processing fails
          }
        }
        
        console.log('Tenant settings found with keys:', Object.keys(tenantSettings));
        console.log('Company name:', tenantSettings.companyName);
        console.log('Email:', tenantSettings.email);
        console.log('Address:', tenantSettings.address);
      } else {
        console.log('No tenant settings found for tenant:', tenant._id);
      }
    } catch (settingsError) {
      console.error('Error fetching tenant settings:', settingsError.message);
      console.error('Settings error stack:', settingsError.stack);
      // Continue without settings if there's an error
      tenantSettings = null;
    }
    
    // Convert tenant to object and add settings
    const tenantObj = tenant.toObject();
    tenantObj.settings = tenantSettings;
    tenantObj.databaseName = getTenantDatabaseName(tenant);
    
    console.log('Returning tenant data, settings:', tenantSettings ? 'present' : 'null');
    console.log('Tenant database name:', tenantObj.databaseName);
    
    res.json({
      success: true,
      tenant: tenantObj
    });
  } catch (error) {
    console.error('Error in tenant detail route:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Error fetching tenant',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

/**
 * @route   POST /api/saas/tenants
 * @desc    Create new tenant
 * @access  Super Admin
 */
router.post('/tenants', async (req, res) => {
  let owner = null; // Declare outside try block for cleanup in catch
  let tempTenant = null; // Declare outside try block for cleanup in catch
  try {
    const { name, subdomain, customDomain, plan, ownerEmail, ownerPassword } = req.body;
    
    // Validate required fields
    if (!name || !subdomain || !ownerEmail || !ownerPassword) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }
    
    // Check if subdomain already exists
    const existingSubdomain = await Tenant.findOne({ subdomain });
    if (existingSubdomain) {
      return res.status(400).json({
        success: false,
        message: 'Subdomain already exists'
      });
    }
    
    // Normalize customDomain - convert empty string to undefined (not null)
    // Using undefined prevents MongoDB unique index issues with null values
    const normalizedCustomDomain = customDomain && typeof customDomain === 'string' && customDomain.trim() 
      ? customDomain.trim().toLowerCase() 
      : undefined;
    
    // Check if custom domain already exists (only if provided)
    if (normalizedCustomDomain) {
      const existingDomain = await Tenant.findOne({ customDomain: normalizedCustomDomain });
      if (existingDomain) {
        return res.status(400).json({
          success: false,
          message: 'Custom domain already exists'
        });
      }
    }
    
    // Check if owner email already exists
    const existingOwner = await User.findOne({ email: ownerEmail });
    if (existingOwner) {
      return res.status(400).json({
        success: false,
        message: 'Owner email already exists'
      });
    }
    
    // Create owner user first (without tenantId, will be updated after tenant creation)
    // Generate username from email if not provided
    let username = ownerEmail.split('@')[0];
    
    // Check if username already exists, if so, append a number
    let usernameExists = await User.findOne({ username });
    let counter = 1;
    while (usernameExists) {
      username = `${ownerEmail.split('@')[0]}${counter}`;
      usernameExists = await User.findOne({ username });
      counter++;
    }
    
    // Create tenant first (without owner, we'll update it)
    // This gives us tenantId to use for owner creation
    // Use collection.insertOne to bypass Mongoose validation (owner is required)
    // Use valid subdomain format (lowercase, numbers, hyphens only - no underscores)
    const tempSubdomain = `temp-${Date.now()}`;
    const tempTenantData = {
      name: `temp-${Date.now()}`,
      subdomain: tempSubdomain,
      plan: 'free',
      status: 'trial',
      createdAt: new Date(),
      updatedAt: new Date()
      // owner will be set after owner creation
    };
    const tempTenantInsertResult = await Tenant.collection.insertOne(tempTenantData);
    tempTenant = await Tenant.findById(tempTenantInsertResult.insertedId);
    
    // Hash password manually (since we'll use collection.insertOne to bypass tenantId validation)
    const bcrypt = require('bcryptjs');
    const hashedPassword = await bcrypt.hash(ownerPassword, 10);
    
    // Create owner user using collection.insertOne to bypass Mongoose validation
    // (tenantId is required but tenant doesn't exist yet with final data)
    const ownerData = {
      username: username,
      email: ownerEmail.toLowerCase().trim(),
      password: hashedPassword, // Manually hashed
      role: 'tenant_admin',
      tenantId: tempTenant._id, // Temporary tenantId
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    const insertResult = await User.collection.insertOne(ownerData);
    owner = await User.findById(insertResult.insertedId);
    
    console.log('[Tenant Creation] Owner user created:', {
      email: owner.email,
      username: owner.username,
      role: owner.role,
      tempTenantId: tempTenant._id.toString(),
      hasPassword: !!owner.password
    });
    
    // Generate frontendUrl if not provided
    // Priority: 1. Explicit frontendUrl from request (if provided and not empty), 2. Path-based URL (if USER_FRONTEND_URL set), 3. null
    let frontendUrl = req.body.frontendUrl && req.body.frontendUrl.trim() ? req.body.frontendUrl.trim() : null;
    
    // If no explicit frontendUrl and no custom domain, always try to generate path-based URL
    if (!frontendUrl && !normalizedCustomDomain) {
      // Auto-generate path-based URL if USER_FRONTEND_URL is configured
      frontendUrl = generatePathBasedFrontendUrl(subdomain);
      
      // Log if URL generation failed (USER_FRONTEND_URL not set)
      if (!frontendUrl && USER_FRONTEND_URL) {
        console.warn(`[Tenant Creation] Failed to generate path-based URL for subdomain: ${subdomain}`);
      } else if (!frontendUrl) {
        console.warn(`[Tenant Creation] USER_FRONTEND_URL not set. Cannot auto-generate path-based URL for subdomain: ${subdomain}`);
      } else {
        console.log(`[Tenant Creation] Auto-generated path-based frontendUrl: ${frontendUrl}`);
      }
    }
    
    // Update temporary tenant with actual data and owner reference
    // Use collection.updateOne to bypass Mongoose validation
    const updateData = {
      $set: {
        name: name,
        subdomain: subdomain,
        frontendUrl: frontendUrl,
        plan: plan || 'free',
        status: 'trial',
        owner: owner._id,
        limits: {
          products: 50,
          orders: 100,
          storage: 1024,
          users: 5
        },
        updatedAt: new Date()
      }
    };
    
    // Only set customDomain if it has a value, otherwise unset it to avoid null index issues
    if (normalizedCustomDomain) {
      updateData.$set.customDomain = normalizedCustomDomain;
    } else {
      updateData.$unset = { customDomain: '' }; // Remove customDomain field
    }
    
    await Tenant.collection.updateOne(
      { _id: tempTenant._id },
      updateData
    );
    
    // Refresh the tenant document to get updated data
    tempTenant = await Tenant.findById(tempTenant._id);
    
    // Update owner with correct tenantId (tenant now has correct data)
    owner.tenantId = tempTenant._id;
    await owner.save();
    
    const tenant = tempTenant; // Use the updated tenant
    
    console.log('[Tenant Creation] Tenant and owner updated:', {
      tenantId: tenant._id.toString(),
      tenantName: tenant.name,
      ownerEmail: owner.email,
      ownerTenantId: owner.tenantId.toString()
    });
    
    // Create tenant database (ONLY triggered when create button is clicked)
    // This is the ONLY place where createTenantDatabase should be called
    console.log('[Tenant Creation] 🚀 Triggering tenant database creation...');
    try {
      await createTenantDatabase(tenant);
      console.log(`[Tenant Creation] ✅ Tenant database created successfully for: ${tenant.name}`);
    } catch (dbError) {
      console.error('[Tenant Creation] ❌ Failed to create tenant database:', dbError);
      // Clean up tenant and owner if DB creation fails
      await Tenant.findByIdAndDelete(tenant._id);
      await User.findByIdAndDelete(owner._id);
      return res.status(500).json({
        success: false,
        message: 'Failed to create tenant database',
        error: dbError.message
      });
    }
    
    // Initialize default modules for tenant
    const moduleService = require('../services/moduleService');
    await moduleService.initializeTenantModules(tenant._id, plan || 'free');
    
    // Create default tenant settings
    const TenantSettings = require('../models/TenantSettings');
    const tenantSettings = await TenantSettings.create({
      tenantId: tenant._id,
      companyName: name // Use tenant name as default company name
    });
    
    // Link settings to tenant
    tenant.settings = tenantSettings._id;
    await tenant.save();
    
    const populatedTenant = await Tenant.findById(tenant._id)
      .populate('owner', 'email username')
      .populate('settings');
    
    res.status(201).json({
      success: true,
      message: 'Tenant created successfully',
      tenant: populatedTenant,
      frontendUrl: populatedTenant.frontendUrl || `${FRONTEND_BASE_URL}`,
      accessInfo: {
        userFrontend: populatedTenant.frontendUrl || `${FRONTEND_BASE_URL}`,
        note: 'Access the tenant storefront using the frontendUrl above. Make sure the user frontend is running on port 3000.'
      }
    });
  } catch (error) {
    console.error('Error creating tenant:', error);
    console.error('Error stack:', error.stack);
    
    // If owner was created but tenant creation failed, clean up
    if (owner && owner._id) {
      try {
        await User.findByIdAndDelete(owner._id);
        console.log('Cleaned up owner user due to tenant creation failure');
      } catch (cleanupError) {
        console.error('Error cleaning up owner user:', cleanupError);
      }
    }
    
    // If temp tenant was created but tenant creation failed, clean up
    if (tempTenant && tempTenant._id) {
      try {
        await Tenant.findByIdAndDelete(tempTenant._id);
        console.log('Cleaned up temp tenant due to tenant creation failure');
      } catch (cleanupError) {
        console.error('Error cleaning up temp tenant:', cleanupError);
      }
    }
    
    // Handle specific MongoDB duplicate key errors
    if (error.code === 11000) {
      const field = error.keyPattern ? Object.keys(error.keyPattern)[0] : 'field';
      let message = 'Duplicate value error';
      
      if (field === 'customDomain') {
        message = 'Custom domain already exists. Please use a different domain or leave it empty.';
      } else if (field === 'subdomain') {
        message = 'Subdomain already exists. Please choose a different subdomain.';
      } else {
        message = `${field} already exists`;
      }
      
      return res.status(400).json({
        success: false,
        message: message,
        error: error.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error creating tenant',
      error: error.message,
      ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
    });
  }
});

/**
 * @route   PUT /api/saas/tenants/:id/owner/password
 * @desc    Reset tenant owner password (Super Admin only)
 * @access  Super Admin
 */
router.put('/tenants/:id/owner/password', async (req, res) => {
  try {
    const { newPassword } = req.body;
    
    // Validate password
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }
    
    // Find tenant
    const tenant = await Tenant.findById(req.params.id).populate('owner');
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    if (!tenant.owner) {
      return res.status(404).json({
        success: false,
        message: 'Tenant owner not found'
      });
    }
    
    // Update owner password
    // Set password directly - User model's pre-save hook will hash it
    const owner = await User.findById(tenant.owner._id);
    owner.password = newPassword;
    await owner.save();
    
    console.log('[Super Admin] Owner password reset:', {
      tenantId: tenant._id.toString(),
      tenantName: tenant.name,
      ownerEmail: owner.email,
      ownerId: owner._id.toString()
    });
    
    res.json({
      success: true,
      message: 'Owner password reset successfully',
      data: {
        tenantId: tenant._id,
        tenantName: tenant.name,
        ownerEmail: owner.email,
        ownerId: owner._id
      }
    });
  } catch (error) {
    console.error('Error resetting owner password:', error);
    res.status(500).json({
      success: false,
      message: 'Error resetting owner password',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/saas/tenants/:id/owner/email
 * @desc    Reset tenant owner email (Super Admin only)
 * @access  Super Admin
 */
router.put('/tenants/:id/owner/email', async (req, res) => {
  try {
    const { newEmail } = req.body;
    
    // Validate email
    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address'
      });
    }
    
    // Check if email already exists
    const emailExists = await User.findOne({ 
      email: newEmail.toLowerCase().trim(),
      _id: { $ne: req.body.ownerId } // Exclude current owner if provided
    });
    
    if (emailExists) {
      return res.status(400).json({
        success: false,
        message: 'Email already exists. Please use a different email.'
      });
    }
    
    // Find tenant
    const tenant = await Tenant.findById(req.params.id).populate('owner');
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    if (!tenant.owner) {
      return res.status(404).json({
        success: false,
        message: 'Tenant owner not found'
      });
    }
    
    // Update owner email
    const owner = await User.findById(tenant.owner._id);
    const oldEmail = owner.email;
    owner.email = newEmail.toLowerCase().trim();
    
    // Update username if it was based on email
    const emailUsername = newEmail.split('@')[0];
    if (owner.username === oldEmail.split('@')[0] || !owner.username) {
      // Check if new username is available
      let newUsername = emailUsername;
      let counter = 1;
      while (await User.findOne({ username: newUsername, _id: { $ne: owner._id } })) {
        newUsername = `${emailUsername}${counter}`;
        counter++;
      }
      owner.username = newUsername;
    }
    
    await owner.save();
    
    console.log('[Super Admin] Owner email reset:', {
      tenantId: tenant._id.toString(),
      tenantName: tenant.name,
      oldEmail: oldEmail,
      newEmail: owner.email,
      ownerId: owner._id.toString()
    });
    
    res.json({
      success: true,
      message: 'Owner email reset successfully',
      data: {
        tenantId: tenant._id,
        tenantName: tenant.name,
        oldEmail: oldEmail,
        newEmail: owner.email,
        ownerId: owner._id,
        username: owner.username
      }
    });
  } catch (error) {
    console.error('Error resetting owner email:', error);
    
    // Handle duplicate email error
    if (error.code === 11000 && error.keyPattern?.email) {
      return res.status(400).json({
        success: false,
        message: 'Email already exists. Please use a different email.'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error resetting owner email',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/saas/tenants/:id/owner/credentials
 * @desc    Reset tenant owner email and/or password (Super Admin only)
 * @access  Super Admin
 */
router.put('/tenants/:id/owner/credentials', async (req, res) => {
  console.log('[Route] PUT /tenants/:id/owner/credentials hit', {
    tenantId: req.params.id,
    hasEmail: !!req.body.newEmail,
    hasPassword: !!req.body.newPassword
  });
  try {
    const { newEmail, newPassword } = req.body;
    
    // Validate at least one field is provided
    if (!newEmail && !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide either newEmail or newPassword (or both)'
      });
    }
    
    // Validate password if provided
    if (newPassword && newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }
    
    // Validate email if provided
    if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address'
      });
    }
    
    // Find tenant
    const tenant = await Tenant.findById(req.params.id).populate('owner');
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    if (!tenant.owner) {
      return res.status(404).json({
        success: false,
        message: 'Tenant owner not found'
      });
    }
    
    const owner = await User.findById(tenant.owner._id);
    const updates = {};
    const oldEmail = owner.email;
    
    // Update email if provided
    if (newEmail) {
      // Check if email already exists
      const emailExists = await User.findOne({ 
        email: newEmail.toLowerCase().trim(),
        _id: { $ne: owner._id }
      });
      
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists. Please use a different email.'
        });
      }
      
      owner.email = newEmail.toLowerCase().trim();
      
      // Update username if it was based on email
      const emailUsername = newEmail.split('@')[0];
      if (owner.username === oldEmail.split('@')[0] || !owner.username) {
        let newUsername = emailUsername;
        let counter = 1;
        while (await User.findOne({ username: newUsername, _id: { $ne: owner._id } })) {
          newUsername = `${emailUsername}${counter}`;
          counter++;
        }
        owner.username = newUsername;
        updates.username = owner.username;
      }
      
      updates.email = owner.email;
    }
    
    // Update password if provided
    if (newPassword) {
      owner.password = newPassword; // User model will hash it
      updates.password = '***'; // Don't return actual password
    }
    
    await owner.save();
    
    console.log('[Super Admin] Owner credentials reset:', {
      tenantId: tenant._id.toString(),
      tenantName: tenant.name,
      oldEmail: oldEmail,
      updates: Object.keys(updates)
    });
    
    res.json({
      success: true,
      message: 'Owner credentials updated successfully',
      data: {
        tenantId: tenant._id,
        tenantName: tenant.name,
        oldEmail: oldEmail,
        newEmail: owner.email,
        ownerId: owner._id,
        username: owner.username,
        updatedFields: Object.keys(updates)
      }
    });
  } catch (error) {
    console.error('Error resetting owner credentials:', error);
    
    // Handle duplicate email error
    if (error.code === 11000 && error.keyPattern?.email) {
      return res.status(400).json({
        success: false,
        message: 'Email already exists. Please use a different email.'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error resetting owner credentials',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/saas/tenants/:id/status
 * @desc    Update tenant status
 * @access  Super Admin
 */
router.put('/tenants/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!['active', 'suspended', 'trial', 'expired'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status'
      });
    }
    
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).populate('owner', 'email username');
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Tenant status updated',
      tenant
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating tenant status',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/saas/tenants/:id
 * @desc    Update tenant
 * @access  Super Admin
 */
router.put('/tenants/:id', async (req, res) => {
  try {
    const { name, subdomain, customDomain, plan, status } = req.body;
    
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Check subdomain uniqueness if changed
    if (subdomain && subdomain !== tenant.subdomain) {
      const existing = await Tenant.findOne({ subdomain, _id: { $ne: tenant._id } });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Subdomain already exists'
        });
      }
    }
    
    // Normalize customDomain - convert empty string to undefined (not null)
    // Using undefined prevents MongoDB unique index issues with null values
    const normalizedCustomDomain = customDomain && typeof customDomain === 'string' && customDomain.trim() 
      ? customDomain.trim().toLowerCase() 
      : undefined;
    
    // Check custom domain uniqueness if changed
    if (normalizedCustomDomain && normalizedCustomDomain !== tenant.customDomain) {
      const existing = await Tenant.findOne({ customDomain: normalizedCustomDomain, _id: { $ne: tenant._id } });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Custom domain already exists'
        });
      }
    }
    
    // Update tenant
    if (name) tenant.name = name;
    if (subdomain) {
      tenant.subdomain = subdomain.toLowerCase().trim();
      // Auto-update frontendUrl if subdomain changed and frontendUrl wasn't explicitly provided or is empty
      if (req.body.frontendUrl === undefined || (req.body.frontendUrl && !req.body.frontendUrl.trim())) {
        // If custom domain is being set or already exists, don't auto-generate path-based URL
        if (normalizedCustomDomain || tenant.customDomain) {
          // Keep existing frontendUrl or set to null if custom domain is being removed
          if (!normalizedCustomDomain) {
            tenant.frontendUrl = null;
          }
        } else {
          // Generate path-based URL for path-based tenants
          tenant.frontendUrl = generatePathBasedFrontendUrl(tenant.subdomain);
          if (tenant.frontendUrl) {
            console.log(`[Tenant Update] Auto-generated path-based frontendUrl: ${tenant.frontendUrl}`);
          } else {
            console.warn(`[Tenant Update] Failed to generate path-based URL for subdomain: ${tenant.subdomain}`);
          }
        }
      }
    }
    if (customDomain !== undefined) {
      // Only set customDomain if it has a value, otherwise unset it
      if (normalizedCustomDomain) {
        tenant.customDomain = normalizedCustomDomain;
      } else {
        tenant.customDomain = undefined; // This will be omitted from the document
      }
      // If custom domain is removed, regenerate path-based URL
      if (!normalizedCustomDomain && (req.body.frontendUrl === undefined || (req.body.frontendUrl && !req.body.frontendUrl.trim()))) {
        tenant.frontendUrl = generatePathBasedFrontendUrl(tenant.subdomain);
        if (tenant.frontendUrl) {
          console.log(`[Tenant Update] Regenerated path-based frontendUrl after custom domain removal: ${tenant.frontendUrl}`);
        }
      }
    }
    // Only update frontendUrl if explicitly provided and not empty
    if (req.body.frontendUrl !== undefined) {
      tenant.frontendUrl = req.body.frontendUrl && req.body.frontendUrl.trim() ? req.body.frontendUrl.trim() : null;
    }
    if (plan) tenant.plan = plan;
    if (status) tenant.status = status;
    
    await tenant.save();
    
    // Update modules if plan changed
    if (plan && plan !== tenant.plan) {
      const moduleService = require('../services/moduleService');
      await moduleService.updateModulesForPlan(tenant._id, plan);
    }
    
    const populatedTenant = await Tenant.findById(tenant._id)
      .populate('owner', 'email username');
    
    res.json({
      success: true,
      message: 'Tenant updated successfully',
      tenant: populatedTenant,
      frontendUrl: populatedTenant.frontendUrl,
      accessInfo: populatedTenant.frontendUrl ? {
        userFrontend: populatedTenant.frontendUrl,
        note: 'Access the tenant storefront using the frontendUrl above.'
      } : null
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating tenant',
      error: error.message
    });
  }
});

// Debug: Log all registered routes
console.log('[SaaS Routes] Registered PUT routes:');
router.stack.forEach((middleware) => {
  if (middleware.route && middleware.route.methods.put) {
    console.log(`  PUT ${middleware.route.path}`);
  }
});

module.exports = router;


