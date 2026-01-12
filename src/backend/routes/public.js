const express = require('express');
const Tenant = require('../models/Tenant');
const { getTenantConnection } = require('../config/tenantDatabase');
const {
  createProductModel,
  createCategoryModel,
  createSubcategoryModel,
  createBlogModel,
  createBannerModel,
  createWorkshopModel,
  createSEOModel,
  createSettingsModel
} = require('../models/tenantModels');
const { getPreSignedURLFromURL, isS3Configured, getBucketName } = require('../config/s3');

const router = express.Router();

// Helper function to get tenant from request (by subdomain, custom domain, or path-based identifier)
const getTenantFromRequest = async (req) => {
  try {
    // Check for path-based tenant first (via X-Tenant-Identifier header)
    // This is used when tenants are accessed via path: https://domain.com/tenant-name
    const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
    
    if (xTenantIdentifier) {
      console.log('[Tenant Detection] Checking path-based tenant with identifier:', xTenantIdentifier);
      const tenant = await Tenant.findOne({
        subdomain: xTenantIdentifier.toLowerCase().trim(),
        status: { $in: ['active', 'trial'] }
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Tenant Detection] ✅ Found by path-based identifier:', tenant.name, 'Status:', tenant.status);
        return tenant;
      } else {
        console.log('[Tenant Detection] ❌ No tenant found for path-based identifier:', xTenantIdentifier);
      }
    }
    
    // Get hostname from various sources - check Origin/Referer/X-Frontend-Host first for frontend requests
    let hostname = req.get('host') || req.headers.host || '';
    
    // If request is from frontend (Origin/Referer/X-Frontend-Host header), use that instead
    const xFrontendHost = req.get('x-frontend-host') || req.headers['x-frontend-host'] || '';
    const origin = req.get('origin') || req.get('referer') || req.headers.origin || req.headers.referer || '';
    
    // Prefer X-Frontend-Host header (explicitly set by frontend)
    if (xFrontendHost) {
      // Don't add port if X-Frontend-Host already contains a port or if it's just hostname
      // X-Frontend-Host from frontend is typically just hostname (e.g., "tenant.localhost" or "tenant.example.com")
      if (!xFrontendHost.includes(':')) {
        // Only add port from Host header if X-Frontend-Host doesn't have one
        const hostPort = req.get('host')?.includes(':') ? `:${req.get('host').split(':')[1]}` : '';
        hostname = xFrontendHost + hostPort;
      } else {
        hostname = xFrontendHost;
      }
      console.log('[Tenant Detection] Using X-Frontend-Host:', hostname);
    } else if (origin) {
      try {
        const originUrl = new URL(origin);
        hostname = originUrl.hostname + (originUrl.port ? `:${originUrl.port}` : '');
        console.log('[Tenant Detection] Using Origin/Referer:', hostname);
      } catch (e) {
        // If URL parsing fails, continue with original hostname
        console.log('[Tenant Detection] Failed to parse Origin URL:', e.message);
      }
    }
    
    // Remove port if present for domain matching
    const hostnameWithoutPort = hostname.split(':')[0];
    const subdomain = hostnameWithoutPort.split('.')[0];
    
    // Enhanced debug logging
    console.log('[Tenant Detection] ========================================');
    console.log('[Tenant Detection] Request Headers:');
    console.log('[Tenant Detection]   Host:', req.get('host'));
    console.log('[Tenant Detection]   X-Tenant-Identifier:', xTenantIdentifier || 'not set');
    console.log('[Tenant Detection]   X-Frontend-Host:', xFrontendHost || 'not set');
    console.log('[Tenant Detection]   Origin:', origin || 'not set');
    console.log('[Tenant Detection] Final Hostname:', hostname);
    console.log('[Tenant Detection] Hostname without port:', hostnameWithoutPort);
    console.log('[Tenant Detection] Extracted subdomain:', subdomain);
    
    let tenant = null;
    
    // Try to find by custom domain first (full hostname match)
    if (hostnameWithoutPort && !hostnameWithoutPort.includes('localhost') && hostnameWithoutPort !== '127.0.0.1') {
      tenant = await Tenant.findOne({ 
        customDomain: hostnameWithoutPort.toLowerCase(),
        status: { $in: ['active', 'trial'] } // Allow both active and trial
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Tenant Detection] ✅ Found by custom domain:', tenant.name, 'Status:', tenant.status);
      } else {
        // Check if tenant exists but with wrong status
        const inactiveTenant = await Tenant.findOne({ 
          customDomain: hostnameWithoutPort.toLowerCase()
        }).select('_id name subdomain status customDomain');
        if (inactiveTenant) {
          console.log('[Tenant Detection] ⚠️  Tenant exists with custom domain but status is:', inactiveTenant.status);
        }
      }
    }
    
    // If not found, try subdomain (for subdomain.yoursaas.com or subdomain.localhost)
    if (!tenant && subdomain && subdomain !== 'localhost' && subdomain !== '127' && subdomain !== 'www') {
      // Handle subdomain.localhost pattern
      if (hostnameWithoutPort.includes('localhost') && subdomain !== 'localhost') {
        // Try exact match first (case-sensitive) - subdomain is stored lowercase in DB
        tenant = await Tenant.findOne({ 
          subdomain: subdomain.toLowerCase(),
          status: { $in: ['active', 'trial'] }
        }).select('_id name subdomain status customDomain');
        
        // If not found, try case-insensitive match (shouldn't be needed but for safety)
        if (!tenant) {
          tenant = await Tenant.findOne({ 
            subdomain: { $regex: new RegExp(`^${subdomain}$`, 'i') },
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
          
          if (tenant) {
            console.log('[Tenant Detection] ✅ Found by subdomain (case-insensitive match):', tenant.name, 'Status:', tenant.status);
            console.log('[Tenant Detection]   Requested subdomain:', subdomain, 'Matched subdomain:', tenant.subdomain);
          }
        }
        
        if (tenant) {
          console.log('[Tenant Detection] ✅ Found by subdomain (localhost):', tenant.name, 'Status:', tenant.status);
        } else {
          console.log('[Tenant Detection] ❌ No tenant found for subdomain:', subdomain);
          // Check if tenant exists but status is not active/trial (case-insensitive)
          const inactiveTenant = await Tenant.findOne({ 
            subdomain: { $regex: new RegExp(`^${subdomain}$`, 'i') }
          }).select('_id name subdomain status customDomain');
          if (inactiveTenant) {
            console.log('[Tenant Detection] ⚠️  Tenant exists but status is:', inactiveTenant.status, '- Access blocked');
            console.log('[Tenant Detection]   Tenant subdomain in DB:', inactiveTenant.subdomain, 'Requested:', subdomain);
          } else {
            // List all available subdomains for debugging
            const allTenants = await Tenant.find({}).select('subdomain name status').limit(10);
            console.log('[Tenant Detection] Available tenant subdomains:', allTenants.map(t => `"${t.subdomain}" (${t.name}, ${t.status})`).join(', '));
          }
        }
      } else if (!hostnameWithoutPort.includes('localhost')) {
        // Production subdomain pattern
        // Try exact match first (subdomain is stored lowercase in DB)
        tenant = await Tenant.findOne({ 
          subdomain: subdomain.toLowerCase(),
          status: { $in: ['active', 'trial'] }
        }).select('_id name subdomain status customDomain');
        
        // If not found, try case-insensitive match (shouldn't be needed but for safety)
        if (!tenant) {
          tenant = await Tenant.findOne({ 
            subdomain: { $regex: new RegExp(`^${subdomain}$`, 'i') },
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
          
          if (tenant) {
            console.log('[Tenant Detection] ✅ Found by subdomain (production, case-insensitive):', tenant.name, 'Status:', tenant.status);
          }
        } else {
          console.log('[Tenant Detection] ✅ Found by subdomain (production):', tenant.name, 'Status:', tenant.status);
        }
      }
    }
    
    if (!tenant) {
      console.log('[Tenant Detection] ❌ No tenant found for request');
      console.log('[Tenant Detection] ========================================');
    } else {
      console.log('[Tenant Detection] ========================================');
    }
    
    return tenant;
  } catch (error) {
    console.error('[Tenant Detection] ❌ Error getting tenant from request:', error);
    console.error('[Tenant Detection] Error stack:', error.stack);
    return null;
  }
};

// @route   GET /api/public/tenant
// @desc    Get tenant info by subdomain or custom domain (PUBLIC)
// @access  Public
router.get('/tenant', async (req, res) => {
  try {
    const tenant = await getTenantFromRequest(req);
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get full tenant info
    const fullTenant = await Tenant.findById(tenant._id)
      .select('name subdomain customDomain frontendUrl status plan subscription');
    
    res.json({
      success: true,
      tenant: {
        id: fullTenant._id,
        _id: fullTenant._id, // Add _id for frontend compatibility
        name: fullTenant.name,
        subdomain: fullTenant.subdomain,
        customDomain: fullTenant.customDomain,
        frontendUrl: fullTenant.frontendUrl,
        status: fullTenant.status,
        plan: fullTenant.plan,
        subscription: fullTenant.subscription
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching tenant info',
      error: error.message
    });
  }
});

// @route   GET /api/public/tenant/modules
// @desc    Get enabled modules for tenant (PUBLIC)
// @access  Public
router.get('/tenant/modules', async (req, res) => {
  try {
    const TenantModule = require('../models/TenantModule');
    const MODULE_DEFINITIONS = require('../config/modules');
    
    // Get tenant from request using helper function
    const tenant = await getTenantFromRequest(req);
    
    if (!tenant) {
      return res.json({
        success: true,
        modules: []
      });
    }
    
    // Get enabled modules for tenant
    const tenantModules = await TenantModule.find({ 
      tenantId: tenant._id,
      enabled: true
    }).select('moduleCode enabled');
    
    // Map to module codes
    const enabledModuleCodes = tenantModules.map(tm => tm.moduleCode);
    
    // Return module info with enabled status
    const modules = Object.values(MODULE_DEFINITIONS).map(module => ({
      code: module.code,
      name: module.name,
      enabled: enabledModuleCodes.includes(module.code),
      frontendComponents: module.frontendComponents || []
    }));
    
    res.json({
      success: true,
      modules
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching tenant modules',
      error: error.message
    });
  }
});

// Review routes
router.use('/reviews', require('./reviews'));

// Helper function to calculate product ratings
const calculateProductRatings = async (productId, tenantId) => {
  const Review = require('../models/Review');
  try {
    const reviews = await Review.find({ 
      product: productId, 
      isApproved: true,
      tenantId: tenantId // Filter by tenant
    }).select('rating');
    
    if (reviews.length === 0) {
      return { averageRating: 0, reviewCount: 0 };
    }
    
    const averageRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    return {
      averageRating: parseFloat(averageRating.toFixed(1)),
      reviewCount: reviews.length
    };
  } catch (error) {
    console.error('Error calculating product ratings:', error);
    return { averageRating: 0, reviewCount: 0 };
  }
};

// Helper function to generate pre-signed URLs for product images
const processProductImages = async (product) => {
  if (!product) {
    console.warn('[processProductImages] Product is null or undefined');
    return product;
  }

  // Convert to object first to ensure we have all fields
  const productObj = product.toObject ? product.toObject() : { ...product };
  
  // Log what we received from database (always log warnings for missing images)
  const hasImagesField = 'images' in productObj;
  const isArray = Array.isArray(productObj.images);
  
  if (!hasImagesField || !isArray || (isArray && productObj.images.length === 0)) {
    console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} image status:`, {
      hasImagesField,
      imagesType: typeof productObj.images,
      isArray,
      imagesLength: isArray ? productObj.images.length : 'N/A',
      imagesValue: productObj.images
    });
  }
  
  if (process.env.NODE_ENV === 'development' || process.env.LOG_IMAGES === 'true') {
    console.log(`[processProductImages] Processing product ${product._id || product.name || 'unknown'}:`, {
      hasImagesField,
      imagesValue: productObj.images,
      imagesType: typeof productObj.images,
      isArray,
      imagesLength: isArray ? productObj.images.length : 'N/A'
    });
  }

  // Ensure images is always an array (even if empty)
  // Handle cases where images might be null, undefined, or not an array
  // Also handle legacy data where images might be stored as a single string
  if (!productObj.images || !Array.isArray(productObj.images)) {
    // If images is a string (legacy format), convert it to an array
    if (typeof productObj.images === 'string' && productObj.images.trim().length > 0) {
      console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} has images as string (legacy format). Converting to array.`);
      productObj.images = [productObj.images];
    } else {
      console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} has no valid images array. Original value:`, productObj.images, 'Type:', typeof productObj.images);
      productObj.images = [];
      return productObj;
    }
  }

  // Filter out null, undefined, and empty string values before processing
  // Use productObj.images (not product.images) since we've already converted to object
  const validImages = productObj.images.filter(img => img && typeof img === 'string' && img.trim().length > 0);
  
  if (validImages.length === 0) {
    console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} has no valid image URLs. Original images:`, productObj.images);
    // Ensure images is always an array before returning
    productObj.images = [];
    return productObj;
  }

  try {
    // Generate pre-signed URLs for all valid images
    const processedImages = await Promise.all(
      validImages.map(async (imageUrl) => {
        if (!imageUrl || typeof imageUrl !== 'string') {
          console.warn(`[processProductImages] Invalid image URL for product ${product._id || product.name || 'unknown'}:`, imageUrl);
          return null;
        }
        
        try {
          const preSignedUrl = await getPreSignedURLFromURL(imageUrl, 86400); // 24 hour expiry
          
          // Log for debugging
          if (process.env.NODE_ENV === 'development' || process.env.LOG_IMAGES === 'true') {
            console.log(`[processProductImages] Generated presigned URL for product ${product._id || product.name || 'unknown'}:`, {
              original: imageUrl.substring(0, 100),
              presigned: preSignedUrl ? preSignedUrl.substring(0, 100) : 'null',
              isPresigned: preSignedUrl && preSignedUrl.includes('X-Amz-Algorithm')
            });
          }
          
          if (!preSignedUrl) {
            console.warn(`[processProductImages] getPreSignedURLFromURL returned null for:`, imageUrl);
            return imageUrl; // Return original URL as fallback
          }
          
          return preSignedUrl;
        } catch (error) {
          console.error(`[processProductImages] Error generating pre-signed URL for product ${product._id || product.name || 'unknown'}:`, error.message, 'URL:', imageUrl);
          return imageUrl; // Return original URL if pre-signed URL generation fails
        }
      })
    );

    // Filter out any null values that might have been returned
    const finalImages = processedImages.filter(img => img !== null && img !== undefined && img !== '');

    // Ensure images is always set (even if empty array)
    productObj.images = finalImages.length > 0 ? finalImages : [];
    
    if (finalImages.length === 0) {
      console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} ended up with no valid images after processing. Original images count: ${validImages.length}`);
    } else {
      if (process.env.NODE_ENV === 'development' || process.env.LOG_IMAGES === 'true') {
        console.log(`[processProductImages] ✅ Product ${product._id || product.name || 'unknown'} processed successfully. Final images count: ${finalImages.length}`);
      }
    }
    
    return productObj;
  } catch (error) {
    console.error(`[processProductImages] Error processing product images for product ${product._id || product.name || 'unknown'}:`, error);
    const productObj = product.toObject ? product.toObject() : { ...product };
    // Ensure images is always an array, never null or undefined
    if (!Array.isArray(productObj.images)) {
      // Handle legacy string format
      if (typeof productObj.images === 'string' && productObj.images.trim().length > 0) {
        productObj.images = [productObj.images];
      } else {
        productObj.images = [];
      }
    }
    return productObj;
  }
};

// @route   GET /api/public/products
// @desc    Get all active products (PUBLIC - No authentication required)
// @access  Public
router.get('/products', async (req, res) => {
  try {
    console.log('[Public Products] Request received - Headers:', {
      'x-tenant-identifier': req.get('x-tenant-identifier'),
      'x-frontend-host': req.get('x-frontend-host'),
      host: req.get('host'),
      query: req.query
    });
    
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      console.log('[Public Products] ❌ Tenant not found');
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    console.log('[Public Products] ✅ Tenant found:', tenant.name, tenant._id);
    
    // Get tenant database connection
    let tenantConnection;
    try {
      tenantConnection = await getTenantConnection(tenant._id);
      console.log('[Public Products] ✅ Tenant database connected:', tenantConnection.name);
    } catch (dbError) {
      console.error('[Public Products] ❌ Failed to connect to tenant database:', dbError.message);
      return res.status(500).json({
        success: false,
        message: 'Failed to connect to tenant database',
        error: dbError.message
      });
    }
    
    // Create tenant-specific models
    const Product = createProductModel(tenantConnection);
    const Category = createCategoryModel(tenantConnection);
    
    const { category, search, subcategory, page = 1, limit = 12 } = req.query;
    let query = { 
      isActive: true
    };

    if (category) {
      query.category = category;
    }

    if (subcategory) {
      query.subcategory = subcategory;
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Get total count
    console.log('[Public Products] Querying products with:', query);
    const total = await Product.countDocuments(query);
    console.log('[Public Products] Total products found:', total);

    // Get products with pagination
    // Explicitly select images field to ensure it's always included, even if null
    const products = await Product.find(query)
      .select('+images') // Force include images field even if null
      .populate('category', 'name description image')
      .populate('subcategory', 'name description')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    // Generate pre-signed URLs for all product images and add ratings
    const processedProducts = await Promise.all(
      products.map(async (product) => {
        try {
          const processed = await processProductImages(product);
          const ratings = await calculateProductRatings(product._id, tenant._id);
          
          // Ensure images is always an array in the final response
          // Explicitly set images to ensure it's never missing
          const finalProduct = {
            ...processed,
            ...ratings
          };
          
          // Force set images array - this ensures it's always present
          if (!Array.isArray(finalProduct.images)) {
            console.warn(`[GET /products] Product ${product._id || product.name || 'unknown'} images is not an array after processing. Setting to empty array. Value:`, finalProduct.images);
            finalProduct.images = [];
          }
          
          return finalProduct;
        } catch (error) {
          console.error(`[GET /products] Error processing product ${product._id || product.name || 'unknown'}:`, error.message);
          // Return product with original images if processing fails
          const productObj = product.toObject ? product.toObject() : { ...product };
          const ratings = await calculateProductRatings(product._id, tenant._id);
          
          // Ensure images is always an array, never null or undefined
          const finalProduct = {
            ...productObj,
            ...ratings
          };
          
          // Force set images array - this ensures it's always present
          if (!Array.isArray(finalProduct.images)) {
            console.warn(`[GET /products] Product ${product._id || product.name || 'unknown'} images is not an array in error handler. Setting to empty array. Value:`, finalProduct.images);
            finalProduct.images = [];
          }
          
          return finalProduct;
        }
      })
    );

    console.log('[Public Products] ✅ Returning products:', processedProducts.length, 'out of', total);
    res.json({
      success: true,
      count: processedProducts.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: processedProducts
    });
  } catch (error) {
    console.error('[Public Products] ❌ Error:', error.message);
    console.error('[Public Products] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/products/:id
// @desc    Get single product by ID (PUBLIC - No authentication required)
// @access  Public
router.get('/products/:id', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    
    // Create tenant-specific models
    const Product = createProductModel(tenantConnection);
    const Category = createCategoryModel(tenantConnection);
    const Review = require('../models/Review'); // Review model still uses main DB with tenantId
    
    const product = await Product.findOne({ 
      _id: req.params.id, 
      isActive: true
    })
      .select('+images') // Force include images field even if null
      .populate('category', 'name description image')
      .populate('subcategory', 'name description');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Generate pre-signed URLs for product images and add ratings
    const processedProduct = await processProductImages(product);
    // Review model still uses main DB with tenantId filter
    const ratings = await calculateProductRatings(product._id, tenant._id);
    
    // Ensure images is always an array in the final response
    const productWithRatings = {
      ...processedProduct,
      ...ratings
    };
    
    // Force set images array - this ensures it's always present
    if (!Array.isArray(productWithRatings.images)) {
      console.warn(`[GET /products/:id] Product ${product._id || product.name || 'unknown'} images is not an array. Setting to empty array. Value:`, productWithRatings.images);
      productWithRatings.images = [];
    }

    res.json({
      success: true,
      data: productWithRatings
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/categories
// @desc    Get all active categories (PUBLIC - No authentication required)
// @access  Public
router.get('/categories', async (req, res) => {
  try {
    console.log('[Public Categories] Request received - Headers:', {
      'x-tenant-identifier': req.get('x-tenant-identifier'),
      'x-frontend-host': req.get('x-frontend-host'),
      host: req.get('host')
    });
    
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      console.log('[Public Categories] ❌ Tenant not found');
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    console.log('[Public Categories] ✅ Tenant found:', tenant.name, tenant._id);
    
    // Get tenant database connection
    let tenantConnection;
    try {
      tenantConnection = await getTenantConnection(tenant._id);
      console.log('[Public Categories] ✅ Tenant database connected:', tenantConnection.name);
    } catch (dbError) {
      console.error('[Public Categories] ❌ Failed to connect to tenant database:', dbError.message);
      return res.status(500).json({
        success: false,
        message: 'Failed to connect to tenant database',
        error: dbError.message
      });
    }
    
    // Create tenant-specific models
    const Category = createCategoryModel(tenantConnection);
    const Subcategory = createSubcategoryModel(tenantConnection);
    const Product = createProductModel(tenantConnection);
    
    // Query tenant database (no tenantId filter needed - data is isolated by database)
    console.log('[Public Categories] Querying categories from tenant database...');
    const categories = await Category.find({ 
      isActive: true
    })
      .populate({
        path: 'subcategories',
        match: { isActive: true },
        select: 'name description image isActive',
        populate: {
          path: 'subcategories',
          match: { isActive: true },
          select: 'name description image isActive'
        }
      })
      .sort({ createdAt: -1 });
    
    console.log('[Public Categories] Found categories:', categories.length);
    
    // Get product count for each category and process images
    const { getPreSignedURLFromURL } = require('../config/s3');
    const categoriesWithCount = await Promise.all(
      categories.map(async (category) => {
        const productCount = await Product.countDocuments({ 
          category: category._id, 
          isActive: true
        });
        const categoryObj = category.toObject();
        categoryObj.productCount = productCount;
        
        // Process category image
        if (categoryObj.image && typeof categoryObj.image === 'string' && categoryObj.image.trim().length > 0) {
          try {
            const preSignedUrl = await getPreSignedURLFromURL(categoryObj.image, 86400);
            if (preSignedUrl) {
              categoryObj.image = preSignedUrl;
            } else {
              console.warn(`[Categories] getPreSignedURLFromURL returned null for category ${category._id || category.name || 'unknown'}, using original URL`);
              // Keep original URL as fallback
            }
          } catch (error) {
            console.error(`[Categories] Error processing category image for ${category._id || category.name || 'unknown'}:`, error.message);
            // Keep original URL as fallback
          }
        } else {
          console.warn(`[Categories] Category ${category._id || category.name || 'unknown'} has no valid image URL`);
          categoryObj.image = categoryObj.image || null;
        }
        
        // Process subcategory images
        if (categoryObj.subcategories && categoryObj.subcategories.length > 0) {
          categoryObj.subcategories = await Promise.all(
            categoryObj.subcategories.map(async (subcat) => {
              if (subcat.image && typeof subcat.image === 'string' && subcat.image.trim().length > 0) {
                try {
                  const preSignedUrl = await getPreSignedURLFromURL(subcat.image, 86400);
                  if (preSignedUrl) {
                    subcat.image = preSignedUrl;
                  } else {
                    console.warn(`[Categories] getPreSignedURLFromURL returned null for subcategory ${subcat._id || subcat.name || 'unknown'}, using original URL`);
                    // Keep original URL as fallback
                  }
                } catch (error) {
                  console.error(`[Categories] Error processing subcategory image for ${subcat._id || subcat.name || 'unknown'}:`, error.message);
                  // Keep original URL as fallback
                }
              } else {
                subcat.image = subcat.image || null;
              }
              
              // Process nested subcategory images
              if (subcat.subcategories && subcat.subcategories.length > 0) {
                subcat.subcategories = await Promise.all(
                  subcat.subcategories.map(async (nestedSubcat) => {
                    if (nestedSubcat.image && typeof nestedSubcat.image === 'string' && nestedSubcat.image.trim().length > 0) {
                      try {
                        const preSignedUrl = await getPreSignedURLFromURL(nestedSubcat.image, 86400);
                        if (preSignedUrl) {
                          nestedSubcat.image = preSignedUrl;
                        } else {
                          console.warn(`[Categories] getPreSignedURLFromURL returned null for nested subcategory ${nestedSubcat._id || nestedSubcat.name || 'unknown'}, using original URL`);
                          // Keep original URL as fallback
                        }
                      } catch (error) {
                        console.error(`[Categories] Error processing nested subcategory image for ${nestedSubcat._id || nestedSubcat.name || 'unknown'}:`, error.message);
                        // Keep original URL as fallback
                      }
                    } else {
                      nestedSubcat.image = nestedSubcat.image || null;
                    }
                    return nestedSubcat;
                  })
                );
              }
              
              return subcat;
            })
          );
        }
        
        return categoryObj;
      })
    );

    console.log('[Public Categories] ✅ Returning categories:', categoriesWithCount.length);
    res.json({
      success: true,
      count: categoriesWithCount.length,
      data: categoriesWithCount
    });
  } catch (error) {
    console.error('[Public Categories] ❌ Error:', error.message);
    console.error('[Public Categories] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/categories/:id
// @desc    Get single category by ID (PUBLIC - No authentication required)
// @access  Public
router.get('/categories/:id', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    
    // Create tenant-specific models
    const Category = createCategoryModel(tenantConnection);
    const Product = createProductModel(tenantConnection);
    
    const category = await Category.findOne({ 
      _id: req.params.id, 
      isActive: true
    })
      .populate('subcategories', 'name description image');
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Get product count (data is already isolated by database)
    const productCount = await Product.countDocuments({ 
      category: category._id, 
      isActive: true
    });
    
    const categoryObj = category.toObject();
    categoryObj.productCount = productCount;
    
    // Process category image
    if (categoryObj.image && typeof categoryObj.image === 'string' && categoryObj.image.trim().length > 0) {
      try {
        const preSignedUrl = await getPreSignedURLFromURL(categoryObj.image, 86400);
        if (preSignedUrl) {
          categoryObj.image = preSignedUrl;
        } else {
          console.warn(`[Categories] getPreSignedURLFromURL returned null for category ${category._id || category.name || 'unknown'}, using original URL`);
        }
      } catch (error) {
        console.error(`[Categories] Error processing category image for ${category._id || category.name || 'unknown'}:`, error.message);
      }
    }
    
    // Process subcategory images
    if (categoryObj.subcategories && categoryObj.subcategories.length > 0) {
      categoryObj.subcategories = await Promise.all(
        categoryObj.subcategories.map(async (subcat) => {
          if (subcat.image && typeof subcat.image === 'string' && subcat.image.trim().length > 0) {
            try {
              const preSignedUrl = await getPreSignedURLFromURL(subcat.image, 86400);
              if (preSignedUrl) {
                subcat.image = preSignedUrl;
              } else {
                console.warn(`[Categories] getPreSignedURLFromURL returned null for subcategory ${subcat._id || subcat.name || 'unknown'}, using original URL`);
              }
            } catch (error) {
              console.error(`[Categories] Error processing subcategory image for ${subcat._id || subcat.name || 'unknown'}:`, error.message);
              // Keep original URL as fallback
            }
          }
          return subcat;
        })
      );
    }

    res.json({
      success: true,
      data: categoryObj
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/banners
// @desc    Get active banners (PUBLIC - No authentication required)
// @access  Public
router.get('/banners', async (req, res) => {
  try {
    console.log('[Public Banners] Request received:', {
      host: req.get('host'),
      'x-frontend-host': req.get('x-frontend-host'),
      'x-tenant-identifier': req.get('x-tenant-identifier'),
      type: req.query.type
    });
    
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      console.log('[Public Banners] ❌ Tenant not found');
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    console.log('[Public Banners] ✅ Tenant found:', tenant.name, `(${tenant.subdomain})`);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    const Banner = createBannerModel(tenantConnection);
    
    const { type } = req.query;
    let query = { isActive: true };
    
    if (type) {
      query.type = type;
    }
    
    // Fetch banners from tenant database only (no fallback to main DB)
    const banners = await Banner.find(query);
    console.log(`[Public Banners] Found ${banners.length} banner(s) in tenant database`);
    
    // Custom sort to ensure 'hero' type comes first
    banners.sort((a, b) => {
      // Hero banners come first
      if (a.type === 'hero' && b.type !== 'hero') return -1;
      if (a.type !== 'hero' && b.type === 'hero') return 1;
      // Then sort by order (lower numbers first)
      if (a.order !== b.order) return a.order - b.order;
      // Finally sort by createdAt (newer first)
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    
    // Generate pre-signed URLs for banner images
    const processedBanners = await Promise.all(
      banners.map(async (banner) => {
        try {
          const bannerObj = banner.toObject ? banner.toObject() : { ...banner };
          
          // Process banner image if it exists and is valid
          if (bannerObj.image && typeof bannerObj.image === 'string' && bannerObj.image.trim().length > 0) {
            try {
              const preSignedUrl = await getPreSignedURLFromURL(bannerObj.image, 86400); // 24 hour expiry
              
              if (preSignedUrl) {
                bannerObj.image = preSignedUrl;
              } else {
                // If presigned URL generation fails, keep original URL as fallback
                console.warn(`[Banners] getPreSignedURLFromURL returned null for banner ${banner._id || 'unknown'}, using original URL`);
                // bannerObj.image remains as original URL
              }
            } catch (error) {
              console.error(`[Banners] Error generating pre-signed URL for banner ${banner._id || 'unknown'}:`, error.message);
              // Keep original URL as fallback
            }
          } else {
            // No valid image URL, set to null or empty string
            console.warn(`[Banners] Banner ${banner._id || 'unknown'} has no valid image URL`);
            bannerObj.image = bannerObj.image || null;
          }
          
          return bannerObj;
        } catch (error) {
          console.error(`[Banners] Error processing banner ${banner._id || 'unknown'}:`, error.message);
          const bannerObj = banner.toObject ? banner.toObject() : { ...banner };
          return bannerObj;
        }
      })
    );
    
    console.log(`[Public Banners] Returning ${processedBanners.length} banner(s) for tenant: ${tenant.name}`);
    
    res.json({
      success: true,
      count: processedBanners.length,
      data: processedBanners
    });
  } catch (error) {
    console.error('[Public Banners] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/blogs
// @desc    Get published blogs (PUBLIC - No authentication required)
// @access  Public
router.get('/blogs', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    
    // Create tenant-specific models
    const Blog = createBlogModel(tenantConnection);
    
    const { page = 1, limit = 10, category, search } = req.query;
    let query = { 
      isPublished: true
    };
    
    if (category) {
      query.category = category;
    }
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { excerpt: { $regex: search, $options: 'i' } },
        { content: { $regex: search, $options: 'i' } }
      ];
    }
    
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;
    
    const total = await Blog.countDocuments(query);
    
    const blogs = await Blog.find(query)
      .sort({ publishedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .select('-content'); // Exclude full content for listing
    
    // Generate pre-signed URLs for blog images
    const processedBlogs = await Promise.all(
      blogs.map(async (blog) => {
        try {
          const blogObj = blog.toObject ? blog.toObject() : { ...blog };
          
          // Process blog image if it exists and is valid
          if (blogObj.image && typeof blogObj.image === 'string' && blogObj.image.trim().length > 0) {
            try {
              const preSignedUrl = await getPreSignedURLFromURL(blogObj.image, 86400); // 24 hour expiry
              
              if (preSignedUrl) {
                blogObj.image = preSignedUrl;
              } else {
                // If presigned URL generation fails, keep original URL as fallback
                console.warn(`[Blogs] getPreSignedURLFromURL returned null for blog ${blog._id || blog.title || 'unknown'}, using original URL`);
                // blogObj.image remains as original URL
              }
            } catch (error) {
              console.error(`[Blogs] Error generating pre-signed URL for blog ${blog._id || blog.title || 'unknown'}:`, error.message);
              // Keep original URL as fallback
            }
          } else {
            // No valid image URL, set to null or empty string
            console.warn(`[Blogs] Blog ${blog._id || blog.title || 'unknown'} has no valid image URL`);
            blogObj.image = blogObj.image || null;
          }
          
          return blogObj;
        } catch (error) {
          console.error(`[Blogs] Error processing blog ${blog._id || blog.title || 'unknown'}:`, error.message);
          const blogObj = blog.toObject ? blog.toObject() : { ...blog };
          return blogObj;
        }
      })
    );
    
    res.json({
      success: true,
      count: processedBlogs.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: processedBlogs
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/blogs/:id
// @desc    Get single published blog (PUBLIC - No authentication required)
// @access  Public
router.get('/blogs/:id', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    
    // Create tenant-specific models
    const Blog = createBlogModel(tenantConnection);
    
    const blog = await Blog.findOne({ 
      _id: req.params.id, 
      isPublished: true
    });
    
    if (!blog) {
      return res.status(404).json({
        success: false,
        message: 'Blog not found'
      });
    }
    
    // Increment views
    blog.views += 1;
    await blog.save();
    
    // Generate pre-signed URL for blog image
    let processedBlog = blog.toObject ? blog.toObject() : { ...blog };
    if (processedBlog.image && typeof processedBlog.image === 'string' && processedBlog.image.trim().length > 0) {
      try {
        const preSignedUrl = await getPreSignedURLFromURL(processedBlog.image, 3600);
        if (preSignedUrl) {
          processedBlog.image = preSignedUrl;
        } else {
          console.warn(`[Blogs] getPreSignedURLFromURL returned null for blog ${blog._id || blog.title || 'unknown'}, using original URL`);
          // Keep original URL as fallback
        }
      } catch (error) {
        console.error(`[Blogs] Error processing blog image for ${blog._id || blog.title || 'unknown'}:`, error.message);
        // Keep original URL as fallback
      }
    } else {
      processedBlog.image = processedBlog.image || null;
    }
    
    res.json({
      success: true,
      data: processedBlog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/workshops
// @desc    Get published workshops (PUBLIC - No authentication required)
// @access  Public
router.get('/workshops', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    const Workshop = createWorkshopModel(tenantConnection);
    
    const { page = 1, limit = 10, contentType, search } = req.query;
    let query = { 
      isPublished: true, 
      isActive: true
      // No tenantId needed - data isolated by database
    };
    
    if (contentType) {
      query.contentType = contentType;
    }
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;
    
    const total = await Workshop.countDocuments(query);
    
    const workshops = await Workshop.find(query)
      .sort({ date: 1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum);
    
    // Generate pre-signed URLs for workshop images
    const processedWorkshops = await Promise.all(
      workshops.map(async (workshop) => {
        try {
          const workshopObj = workshop.toObject ? workshop.toObject() : { ...workshop };
          
          // Process workshop image if it exists and is valid
          if (workshopObj.image && typeof workshopObj.image === 'string' && workshopObj.image.trim().length > 0) {
            try {
              const preSignedUrl = await getPreSignedURLFromURL(workshopObj.image, 86400); // 24 hour expiry
              
              if (preSignedUrl) {
                workshopObj.image = preSignedUrl;
              } else {
                // If presigned URL generation fails, keep original URL as fallback
                console.warn(`[Workshops] getPreSignedURLFromURL returned null for workshop ${workshop._id || workshop.title || 'unknown'}, using original URL`);
                // workshopObj.image remains as original URL
              }
            } catch (error) {
              console.error(`[Workshops] Error generating pre-signed URL for workshop ${workshop._id || workshop.title || 'unknown'}:`, error.message);
              // Keep original URL as fallback
            }
          } else {
            // No valid image URL, set to null or empty string
            console.warn(`[Workshops] Workshop ${workshop._id || workshop.title || 'unknown'} has no valid image URL`);
            workshopObj.image = workshopObj.image || null;
          }
          
          return workshopObj;
        } catch (error) {
          console.error(`[Workshops] Error processing workshop ${workshop._id || workshop.title || 'unknown'}:`, error.message);
          const workshopObj = workshop.toObject ? workshop.toObject() : { ...workshop };
          return workshopObj;
        }
      })
    );
    
    res.json({
      success: true,
      count: processedWorkshops.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: processedWorkshops
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/workshops/:id
// @desc    Get single published workshop (PUBLIC - No authentication required)
// @access  Public
router.get('/workshops/:id', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    const Workshop = createWorkshopModel(tenantConnection);
    
    const workshop = await Workshop.findOne({ 
      _id: req.params.id, 
      isPublished: true,
      isActive: true
      // No tenantId needed - data isolated by database
    });
    
    if (!workshop) {
      return res.status(404).json({
        success: false,
        message: 'Workshop not found'
      });
    }
    
    // Generate pre-signed URL for workshop image
    let processedWorkshop = workshop.toObject ? workshop.toObject() : { ...workshop };
    if (processedWorkshop.image && typeof processedWorkshop.image === 'string' && processedWorkshop.image.trim().length > 0) {
      try {
        const preSignedUrl = await getPreSignedURLFromURL(processedWorkshop.image, 86400);
        if (preSignedUrl) {
          processedWorkshop.image = preSignedUrl;
        } else {
          console.warn(`[Workshops] getPreSignedURLFromURL returned null for workshop ${workshop._id || workshop.title || 'unknown'}, using original URL`);
          // Keep original URL as fallback
        }
      } catch (error) {
        console.error(`[Workshops] Error processing workshop image for ${workshop._id || workshop.title || 'unknown'}:`, error.message);
        // Keep original URL as fallback
      }
    } else {
      processedWorkshop.image = processedWorkshop.image || null;
    }
    
    res.json({
      success: true,
      data: processedWorkshop
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/seo/:page
// @desc    Get SEO settings for a page (PUBLIC - No authentication required)
// @access  Public
router.get('/seo/:page', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    const SEO = createSEOModel(tenantConnection);
    
    const seo = await SEO.findOne({ 
      page: req.params.page,
      isActive: true
      // No tenantId needed - data isolated by database
    });

    // Return success even if no SEO settings found (frontend will use defaults)
    if (!seo) {
      return res.json({
        success: true,
        data: null,
        message: 'No SEO settings found for this page. Using defaults.'
      });
    }

    res.json({
      success: true,
      data: seo
    });
  } catch (error) {
    console.error('[SEO] Error fetching SEO settings:', error);
    console.error('[SEO] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/settings
// @desc    Get public settings (PUBLIC - No authentication required) - Uses tenant-specific database
// @access  Public
router.get('/settings', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      console.log('[Settings] ❌ Tenant not found for request');
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    console.log('[Settings] ✅ Tenant found:', tenant.name, `(${tenant._id})`);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    const Settings = createSettingsModel(tenantConnection);
    
    // Get settings from tenant database (only one settings document per tenant DB)
    let settings = await Settings.findOne();
    
    // If no settings exist, create default one
    if (!settings) {
      console.log('[Settings] ⚠️  No settings found for tenant:', tenant._id, 'Creating default...');
      try {
        settings = await Settings.create({
          companyName: tenant.name || ''
        });
        console.log('[Settings] ✅ Created default settings for tenant:', tenant._id);
      } catch (createError) {
        console.error('[Settings] ❌ Error creating default settings:', createError);
        // If creation fails, try to find again
        settings = await Settings.findOne();
        if (settings) {
          console.log('[Settings] ✅ Found existing settings after creation error');
        } else {
          throw createError;
        }
      }
    } else {
      console.log('[Settings] ✅ Found settings for tenant:', tenant._id);
    }
    
    if (!settings) {
      throw new Error('Failed to get or create settings for tenant');
    }
    
    // Helper function to transform new format back to old format for backward compatibility
    const transformToOldFormat = (data) => {
      const transformed = { ...data };
      
      // If new format exists, also add old format for backward compatibility
      if (data.socialMedia) {
        if (data.socialMedia.instagram) {
          transformed.instagramUrl = data.socialMedia.instagram;
        }
        if (data.socialMedia.facebook) {
          transformed.facebookUrl = data.socialMedia.facebook;
        }
        if (data.socialMedia.twitter) {
          transformed.twitterUrl = data.socialMedia.twitter;
        }
        if (data.socialMedia.linkedin) {
          transformed.linkedinUrl = data.socialMedia.linkedin;
        }
      }
      
      return transformed;
    };
    
    // Generate pre-signed URL for logo if exists
    let processedSettings = settings.toObject ? settings.toObject() : settings;
    if (processedSettings.logo && typeof processedSettings.logo === 'string' && processedSettings.logo.trim().length > 0) {
      try {
        const preSignedUrl = await getPreSignedURLFromURL(processedSettings.logo, 86400);
        if (preSignedUrl) {
          processedSettings.logo = preSignedUrl;
        } else {
          console.warn('[Settings] getPreSignedURLFromURL returned null for logo, using original URL');
          // Keep original URL as fallback
        }
      } catch (error) {
        console.error('[Settings] Error processing logo:', error.message);
        // Keep original URL as fallback
      }
    } else {
      processedSettings.logo = processedSettings.logo || null;
    }
    
    // Transform to old format for backward compatibility (adds instagramUrl, facebookUrl, etc.)
    processedSettings = transformToOldFormat(processedSettings);
    
    // Remove sensitive payment information - only include Razorpay Key ID and Mode
    if (processedSettings.paymentApi) {
      const originalPaymentApi = processedSettings.paymentApi;
      processedSettings.paymentApi = {
        razorpayKeyId: originalPaymentApi.razorpayKeyId || process.env.RAZORPAY_KEY_ID || '',
        razorpayMode: originalPaymentApi.razorpayMode || 'test'
        // Exclude razorpayKeySecret for security
      };
      
      console.log('[Settings] Payment API config:', {
        hasKeyId: !!processedSettings.paymentApi.razorpayKeyId,
        keyIdLength: processedSettings.paymentApi.razorpayKeyId?.length || 0,
        keyIdPrefix: processedSettings.paymentApi.razorpayKeyId ? processedSettings.paymentApi.razorpayKeyId.substring(0, 4) : 'NONE',
        paymentMode: processedSettings.paymentApi.razorpayMode
      });
    } else {
      console.log('[Settings] ⚠️  No paymentApi in settings - payment gateway not configured');
      // Create empty paymentApi object so frontend knows it's not configured
      processedSettings.paymentApi = {
        razorpayKeyId: '',
        razorpayMode: 'test'
      };
    }
    
    // Ensure tenantId is included in response (for debugging/verification)
    if (!processedSettings.tenantId) {
      processedSettings.tenantId = tenant._id;
    }
    
    // Log ourStory data for debugging
    if (processedSettings.ourStory) {
      console.log('[Settings] ✅ ourStory data found:', {
        hasParagraph1: !!processedSettings.ourStory.paragraph1,
        hasParagraph2: !!processedSettings.ourStory.paragraph2,
        paragraph1Length: processedSettings.ourStory.paragraph1?.length || 0,
        paragraph2Length: processedSettings.ourStory.paragraph2?.length || 0
      });
    } else {
      console.log('[Settings] ⚠️  No ourStory data in settings');
    }
    
    console.log('[Settings] ✅ Returning settings for tenant:', tenant.name);
    res.json({
      success: true,
      data: processedSettings
    });
  } catch (error) {
    console.error('[Settings] ❌ Error fetching settings:', error);
    console.error('[Settings] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/public/products/:id/like
// @desc    Increment like count for a product (PUBLIC - No authentication required)
// @access  Public
router.post('/products/:id/like', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Verify product belongs to tenant
    const product = await Product.findOne({ 
      _id: req.params.id,
      tenantId: tenant._id 
    });
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }
    
    // Increment like count
    product.likeCount = (product.likeCount || 0) + 1;
    await product.save();
    
    res.json({
      success: true,
      likeCount: product.likeCount
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/theme
// @desc    Get theme configuration for mobile app (PUBLIC - No authentication required)
// @access  Public
router.get('/theme', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      console.log('[Theme] Tenant not found for request');
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    console.log('[Theme] Fetching theme for tenant:', tenant.name, `(${tenant._id})`);
    
    // Use TenantSettings to get theme
    const TenantSettings = require('../models/TenantSettings');
    
    // Default theme configuration
    const DEFAULT_THEME_CONFIG = {
      light: {
        primary: '#1976D2',
        secondary: '#424242',
        accent: '#FF4081',
        background: '#FFFFFF',
        surface: '#FFFFFF',
        error: '#B00020',
        onPrimary: '#FFFFFF',
        onSecondary: '#FFFFFF',
        onBackground: '#000000',
        onSurface: '#000000',
        onError: '#FFFFFF'
      },
      dark: {
        primary: '#BB86FC',
        secondary: '#03DAC6',
        accent: '#FF4081',
        background: '#121212',
        surface: '#1E1E1E',
        error: '#CF6679',
        onPrimary: '#000000',
        onSecondary: '#000000',
        onBackground: '#FFFFFF',
        onSurface: '#FFFFFF',
        onError: '#000000'
      },
      typography: {
        fontFamily: 'Roboto',
        headingFontFamily: 'Roboto',
        fontSizeSmall: 12,
        fontSizeMedium: 14,
        fontSizeLarge: 18,
        fontSizeXLarge: 22,
        fontSizeHeading: 24,
        fontSizeDisplay: 32
      },
      button: {
        color: '#1976D2',
        textColor: '#FFFFFF',
        disabledColor: '#BDBDBD',
        disabledTextColor: '#757575',
        borderRadius: 8,
        elevation: 2
      },
      spacing: {
        xs: 4,
        small: 8,
        medium: 16,
        large: 24,
        xl: 32,
        xxl: 48
      },
      borderRadius: {
        small: 4,
        medium: 8,
        large: 12,
        xl: 16,
        round: 999
      },
      elevation: 2,
      isDarkModeEnabled: true,
      defaultThemeMode: 'system'
    };
    
    // Helper function to merge theme with defaults
    const mergeWithDefaults = (theme) => {
      if (!theme) return DEFAULT_THEME_CONFIG;
      
      return {
        light: { ...DEFAULT_THEME_CONFIG.light, ...(theme.light || {}) },
        dark: { ...DEFAULT_THEME_CONFIG.dark, ...(theme.dark || {}) },
        typography: { ...DEFAULT_THEME_CONFIG.typography, ...(theme.typography || {}) },
        button: { ...DEFAULT_THEME_CONFIG.button, ...(theme.button || {}) },
        spacing: { ...DEFAULT_THEME_CONFIG.spacing, ...(theme.spacing || {}) },
        borderRadius: { ...DEFAULT_THEME_CONFIG.borderRadius, ...(theme.borderRadius || {}) },
        elevation: theme.elevation !== undefined ? theme.elevation : DEFAULT_THEME_CONFIG.elevation,
        isDarkModeEnabled: theme.isDarkModeEnabled !== undefined ? theme.isDarkModeEnabled : DEFAULT_THEME_CONFIG.isDarkModeEnabled,
        defaultThemeMode: theme.defaultThemeMode || DEFAULT_THEME_CONFIG.defaultThemeMode
      };
    };
    
    // Find tenant settings
    let settings = await TenantSettings.findOne({ tenantId: tenant._id });
    
    // If no settings exist, create default
    if (!settings) {
      console.log('[Theme] No settings found, creating default for tenant:', tenant._id);
      settings = await TenantSettings.create({
        tenantId: tenant._id,
        companyName: tenant.name || ''
      });
      
      // Link to tenant
      await Tenant.findByIdAndUpdate(tenant._id, { settings: settings._id });
    }
    
    // Get theme config merged with defaults
    const themeConfig = mergeWithDefaults(settings.themeConfig);
    
    console.log('[Theme] Returning theme for tenant:', tenant.name);
    
    res.json({
      success: true,
      data: {
        tenantId: tenant._id,
        tenantName: tenant.name,
        themeConfig
      }
    });
  } catch (error) {
    console.error('[Theme] Error fetching theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching theme configuration',
      error: error.message
    });
  }
});

// @route   GET /api/public/health/s3
// @desc    Check S3 configuration status (for debugging)
// @access  Public
router.get('/health/s3', async (req, res) => {
  try {
    const s3Configured = isS3Configured();
    const bucketName = getBucketName();
    
    // Check environment variables (without exposing secrets)
    const envCheck = {
      S3_Access_Key_ID: !!(process.env.S3_Access_Key_ID || process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID),
      S3_Secret_Access_Key: !!(process.env.S3_Secret_Access_Key || process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY),
      S3_Region: !!(process.env.S3_Region || process.env.S3_REGION || process.env.AWS_REGION),
      S3_Bucket: !!(process.env.S3_Bucket || process.env.S3_BUCKET || process.env.S3_BUCKET_NAME),
    };
    
    const region = process.env.S3_Region || process.env.S3_REGION || process.env.AWS_REGION || 'not set';
    
    // Test presigned URL generation with a dummy URL
    let presignedUrlTest = null;
    let presignedUrlError = null;
    if (s3Configured && bucketName) {
      try {
        const testUrl = `https://${bucketName}.s3.${region}.amazonaws.com/test-image.jpg`;
        presignedUrlTest = await getPreSignedURLFromURL(testUrl, 3600);
      } catch (error) {
        presignedUrlError = error.message;
      }
    }
    
    res.json({
      success: true,
      s3Configured,
      bucketName: bucketName || 'not set',
      region: region,
      environmentVariables: envCheck,
      presignedUrlTest: {
        success: !!presignedUrlTest,
        error: presignedUrlError,
        urlGenerated: presignedUrlTest ? 'yes' : 'no'
      },
      message: s3Configured 
        ? 'S3 is configured and ready' 
        : 'S3 is not configured. Check environment variables.'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error checking S3 configuration',
      error: error.message
    });
  }
});

module.exports = router;


