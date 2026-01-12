const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');

// Cache for tenant database connections
const tenantConnections = new Map();

/**
 * Get tenant database name from tenant subdomain or name
 * Format: tenant_{subdomain} or tenant_{sanitized_name}
 */
const getTenantDatabaseName = (tenant) => {
  // Use subdomain if available, otherwise use name (sanitized)
  let dbName;
  if (tenant.subdomain) {
    dbName = tenant.subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '_');
  } else {
    dbName = tenant.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
  }
  return `tenant_${dbName}`;
};

/**
 * Get or create connection to tenant database
 * @param {String|ObjectId} tenantId - Tenant ID
 * @param {Number} retryCount - Internal retry counter (for recursive retries)
 * @returns {Promise<Connection>} Mongoose connection to tenant database
 */
const getTenantConnection = async (tenantId, retryCount = 0) => {
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 1000; // 1 second
  
  try {
    const tenantIdStr = tenantId.toString();
    
    // Check cache first
    if (tenantConnections.has(tenantIdStr)) {
      const conn = tenantConnections.get(tenantIdStr);
      if (conn.readyState === 1) { // Connected
        console.log(`📊 [Tenant DB] Using cached connection - Database: ${conn.name}, Tenant ID: ${tenantIdStr}`);
        return conn;
      }
      // Connection closed, remove from cache
      tenantConnections.delete(tenantIdStr);
    }

    // Fetch tenant from main DB
    console.log(`🔍 [Tenant DB] Fetching tenant from main database - Tenant ID: ${tenantIdStr}`);
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found in main database`);
    }

    // Get database name
    const dbName = getTenantDatabaseName(tenant);
    console.log(`🔗 [Tenant DB] Connecting to tenant database - Database: ${dbName}, Tenant: ${tenant.name} (ID: ${tenantIdStr})`);
    
    // Get base MongoDB URI (without database name)
    const baseURI = process.env.MONGODB_URI;
    if (!baseURI) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }
    
    // Extract base URI without database name
    let uriWithoutDB;
    if (baseURI.includes('/?') || baseURI.includes('?')) {
      // URI with query parameters
      const uriParts = baseURI.split('?');
      const basePart = uriParts[0];
      const queryPart = uriParts[1] ? `?${uriParts[1]}` : '';
      const lastSlash = basePart.lastIndexOf('/');
      uriWithoutDB = basePart.substring(0, lastSlash) + '/' + dbName + queryPart;
    } else {
      // Simple URI
      const lastSlash = baseURI.lastIndexOf('/');
      uriWithoutDB = baseURI.substring(0, lastSlash) + '/' + dbName;
    }

    // Create new connection
    const conn = mongoose.createConnection(uriWithoutDB, {
      maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE) || 5,
      minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE) || 1,
      serverSelectionTimeoutMS: 10000, // Increased timeout for new databases
      socketTimeoutMS: 45000,
      connectTimeoutMS: 15000, // Increased timeout for new databases
    });

    // Cache the connection BEFORE waiting (so retries can check cache)
    tenantConnections.set(tenantIdStr, conn);

    try {
      // Wait for connection with timeout
      await conn.asPromise();
      
      // Verify connection is actually ready
      if (conn.readyState !== 1) {
        throw new Error(`Connection established but not ready. State: ${conn.readyState}`);
      }
      
      console.log(`✅ [Tenant DB] Connected successfully - Database: ${dbName}, Tenant: ${tenant.name}, Connection State: ${conn.readyState === 1 ? 'Connected' : 'Disconnected'}`);
      
      return conn;
    } catch (connectionError) {
      // Remove failed connection from cache
      tenantConnections.delete(tenantIdStr);
      
      // Try to close the connection if it exists
      try {
        if (conn && conn.readyState !== 0) {
          await conn.close();
        }
      } catch (closeError) {
        // Ignore close errors
      }
      
      // Retry logic for newly created databases
      if (retryCount < MAX_RETRIES && (
        connectionError.message.includes('timeout') ||
        connectionError.message.includes('ECONNREFUSED') ||
        connectionError.message.includes('MongoServerError') ||
        connectionError.message.includes('MongoNetworkError')
      )) {
        console.log(`🔄 [Tenant DB] Retry ${retryCount + 1}/${MAX_RETRIES} - Waiting ${RETRY_DELAY}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * (retryCount + 1))); // Exponential backoff
        return await getTenantConnection(tenantId, retryCount + 1);
      }
      
      throw connectionError;
    }
  } catch (error) {
    console.error(`❌ [Tenant DB] Error connecting to tenant database - Tenant ID: ${tenantId}, Error: ${error.message}`);
    throw error;
  }
};

/**
 * Get tenant connection from request context
 * @param {Object} req - Express request object
 * @returns {Promise<Connection>} Mongoose connection to tenant database
 */
const getTenantConnectionFromRequest = async (req) => {
  // Superadmin can specify tenantId in header
  if (req.user && req.user.role === 'superadmin' && req.headers['x-tenant-id']) {
    return await getTenantConnection(req.headers['x-tenant-id']);
  }

  // Regular users - get from user's tenantId
  if (req.user && req.user.tenantId) {
    return await getTenantConnection(req.user.tenantId);
  }

  // Try from req.tenantId (set by middleware)
  if (req.tenantId) {
    return await getTenantConnection(req.tenantId);
  }

  throw new Error('Tenant context not found in request');
};

/**
 * Initialize collections in tenant database
 * Creates all necessary collections with indexes
 * @param {Connection} connection - Mongoose connection to tenant database
 */
const initializeTenantCollections = async (connection) => {
  try {
    console.log(`🔧 [Tenant DB] Initializing collections for database: ${connection.name}`);
    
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
    
    // Create all models to initialize collections and indexes
    const models = {
      Product: createProductModel(connection),
      Category: createCategoryModel(connection),
      Subcategory: createSubcategoryModel(connection),
      ProductAttribute: createProductAttributeModel(connection),
      Order: createOrderModel(connection),
      Blog: createBlogModel(connection),
      Banner: createBannerModel(connection),
      Workshop: createWorkshopModel(connection),
      SEO: createSEOModel(connection),
      Settings: createSettingsModel(connection),
      Review: createReviewModel(connection),
      Coupon: createCouponModel(connection),
      WorkshopBooking: createWorkshopBookingModel(connection),
      Billing: createBillingModel(connection),
      AIConfig: createAIConfigModel(connection),
      Automation: createAutomationModel(connection),
      Conversation: createConversationModel(connection),
      Workflow: createWorkflowModel(connection)
    };
    
    // Initialize collections by creating empty documents if needed
    // This ensures collections and indexes are created
    console.log(`✅ [Tenant DB] Collections initialized for database: ${connection.name}`);
    
    return models;
  } catch (error) {
    console.error(`❌ [Tenant DB] Error initializing collections:`, error);
    throw error;
  }
};

/**
 * Create tenant database when tenant is created
 * This function should ONLY be called during tenant creation (POST /api/saas/tenants)
 * @param {Object} tenant - Tenant document
 * @returns {Promise<Connection>} Mongoose connection to new tenant database
 */
const createTenantDatabase = async (tenant) => {
  try {
    const dbName = getTenantDatabaseName(tenant);
    console.log(`🔨 [Tenant DB] Creating new tenant database - Database: ${dbName}, Tenant: ${tenant.name} (ID: ${tenant._id})`);
    
    // Check if connection already exists (prevent duplicate creation)
    const tenantIdStr = tenant._id.toString();
    if (tenantConnections.has(tenantIdStr)) {
      const existingConn = tenantConnections.get(tenantIdStr);
      if (existingConn.readyState === 1) {
        console.log(`⚠️ [Tenant DB] Database already exists and is connected - Database: ${dbName}, Tenant: ${tenant.name}`);
        return existingConn;
      }
    }
    
    const baseURI = process.env.MONGODB_URI;
    
    if (!baseURI) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }
    
    // Extract base URI without database name
    let tenantURI;
    if (baseURI.includes('/?') || baseURI.includes('?')) {
      const uriParts = baseURI.split('?');
      const basePart = uriParts[0];
      const queryPart = uriParts[1] ? `?${uriParts[1]}` : '';
      const lastSlash = basePart.lastIndexOf('/');
      tenantURI = basePart.substring(0, lastSlash) + '/' + dbName + queryPart;
    } else {
      const lastSlash = baseURI.lastIndexOf('/');
      tenantURI = baseURI.substring(0, lastSlash) + '/' + dbName;
    }

    console.log(`🔗 [Tenant DB] Connecting to new tenant database - Database: ${dbName}, URI: ${tenantURI.replace(/\/\/[^:]+:[^@]+@/, '//***:***@')}`);

    // Create connection to new database
    const conn = mongoose.createConnection(tenantURI, {
      maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE) || 5,
      minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE) || 1,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 10000,
    });

    await conn.asPromise();
    
    console.log(`✅ [Tenant DB] Tenant database created and connected - Database: ${dbName}, Tenant: ${tenant.name}, Connection State: ${conn.readyState === 1 ? 'Connected' : 'Disconnected'}`);
    
    // Initialize all collections and indexes
    await initializeTenantCollections(conn);
    
    // Cache connection
    tenantConnections.set(tenantIdStr, conn);
    
    return conn;
  } catch (error) {
    console.error(`❌ [Tenant DB] Error creating tenant database - Tenant: ${tenant.name}, Database: ${getTenantDatabaseName(tenant)}, Error: ${error.message}`);
    throw error;
  }
};

/**
 * Close all tenant connections
 * Useful for cleanup or graceful shutdown
 */
const closeAllTenantConnections = async () => {
  console.log(`🔄 Closing ${tenantConnections.size} tenant database connections...`);
  for (const [tenantId, conn] of tenantConnections.entries()) {
    try {
      if (conn.readyState === 1) {
        await conn.close();
        console.log(`✅ Closed connection for tenant: ${tenantId}`);
      }
    } catch (error) {
      console.error(`❌ Error closing connection for tenant ${tenantId}:`, error.message);
    }
  }
  tenantConnections.clear();
  console.log('✅ All tenant connections closed');
};

/**
 * Get connection status for all tenant databases
 */
const getConnectionStatus = () => {
  const status = {};
  for (const [tenantId, conn] of tenantConnections.entries()) {
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };
    status[tenantId] = {
      state: states[conn.readyState] || 'unknown',
      readyState: conn.readyState,
      name: conn.name
    };
  }
  return status;
};

/**
 * Check if tenant database exists in MongoDB
 * @param {Object} tenant - Tenant document
 * @returns {Promise<Object>} Object with exists flag and database name
 */
const checkTenantDatabaseExists = async (tenant) => {
  try {
    const dbName = getTenantDatabaseName(tenant);
    const baseURI = process.env.MONGODB_URI;
    
    if (!baseURI) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }
    
    // Extract base URI without database name
    let tenantURI;
    if (baseURI.includes('/?') || baseURI.includes('?')) {
      const uriParts = baseURI.split('?');
      const basePart = uriParts[0];
      const queryPart = uriParts[1] ? `?${uriParts[1]}` : '';
      const lastSlash = basePart.lastIndexOf('/');
      tenantURI = basePart.substring(0, lastSlash) + '/' + dbName + queryPart;
    } else {
      const lastSlash = baseURI.lastIndexOf('/');
      tenantURI = baseURI.substring(0, lastSlash) + '/' + dbName;
    }

    // Create temporary connection to check if database exists
    const tempConn = mongoose.createConnection(tenantURI, {
      serverSelectionTimeoutMS: 3000,
      connectTimeoutMS: 3000,
    });

    try {
      await tempConn.asPromise();
      
      // List collections to verify database exists and has structure
      const collections = await tempConn.db.listCollections().toArray();
      const collectionNames = collections.map(c => c.name);
      
      await tempConn.close();
      
      return {
        exists: true,
        databaseName: dbName,
        collections: collectionNames,
        collectionCount: collectionNames.length
      };
    } catch (error) {
      // If connection fails, database might not exist
      try {
        await tempConn.close();
      } catch (closeError) {
        // Ignore close errors
      }
      
      // Check if it's a connection error (database doesn't exist) or other error
      if (error.message.includes('ECONNREFUSED') || error.message.includes('authentication failed')) {
        return {
          exists: false,
          databaseName: dbName,
          error: 'Database connection failed - database may not exist'
        };
      }
      
      return {
        exists: false,
        databaseName: dbName,
        error: error.message
      };
    }
  } catch (error) {
    return {
      exists: false,
      databaseName: getTenantDatabaseName(tenant),
      error: error.message
    };
  }
};

/**
 * Check all tenant databases
 * @returns {Promise<Array>} Array of tenant database status objects
 */
const checkAllTenantDatabases = async () => {
  try {
    const tenants = await Tenant.find({}).select('_id name subdomain');
    const results = [];
    
    for (const tenant of tenants) {
      const status = await checkTenantDatabaseExists(tenant);
      results.push({
        tenantId: tenant._id.toString(),
        tenantName: tenant.name,
        subdomain: tenant.subdomain,
        ...status
      });
    }
    
    return results;
  } catch (error) {
    console.error('Error checking tenant databases:', error);
    throw error;
  }
};

// Handle graceful shutdown
process.on('SIGINT', async () => {
  await closeAllTenantConnections();
});

process.on('SIGTERM', async () => {
  await closeAllTenantConnections();
});

module.exports = {
  getTenantConnection,
  getTenantConnectionFromRequest,
  createTenantDatabase,
  closeAllTenantConnections,
  getTenantDatabaseName,
  getConnectionStatus,
  checkTenantDatabaseExists,
  checkAllTenantDatabases
};

