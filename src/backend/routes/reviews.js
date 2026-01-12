const express = require('express');
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const { getTenantConnection } = require('../config/tenantDatabase');

const router = express.Router();

// Helper function to get tenant from request (by subdomain, custom domain, or path-based identifier)
const getTenantFromRequest = async (req) => {
  try {
    // Check for path-based tenant first (via X-Tenant-Identifier header)
    // This is used when tenants are accessed via path: https://domain.com/tenant-name
    const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
    
    if (xTenantIdentifier) {
      console.log('[Reviews] Checking path-based tenant with identifier:', xTenantIdentifier);
      const tenant = await Tenant.findOne({
        subdomain: xTenantIdentifier.toLowerCase().trim(),
        status: { $in: ['active', 'trial'] }
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Reviews] ✅ Found by path-based identifier:', tenant.name, 'Status:', tenant.status);
        return tenant;
      } else {
        console.log('[Reviews] ❌ No tenant found for path-based identifier:', xTenantIdentifier);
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
      if (!xFrontendHost.includes(':')) {
        const hostPort = req.get('host')?.includes(':') ? `:${req.get('host').split(':')[1]}` : '';
        hostname = xFrontendHost + hostPort;
      } else {
        hostname = xFrontendHost;
      }
      console.log('[Reviews] Using X-Frontend-Host:', hostname);
    } else if (origin) {
      try {
        const originUrl = new URL(origin);
        hostname = originUrl.hostname + (originUrl.port ? `:${originUrl.port}` : '');
        console.log('[Reviews] Using Origin/Referer:', hostname);
      } catch (e) {
        // If URL parsing fails, continue with original hostname
        console.log('[Reviews] Failed to parse Origin URL:', e.message);
      }
    }
    
    // Remove port if present for domain matching
    const hostnameWithoutPort = hostname.split(':')[0];
    const subdomain = hostnameWithoutPort.split('.')[0];
    
    let tenant = null;
    
    // Try to find by custom domain first (full hostname match)
    if (hostnameWithoutPort && !hostnameWithoutPort.includes('localhost') && hostnameWithoutPort !== '127.0.0.1') {
      tenant = await Tenant.findOne({ 
        customDomain: hostnameWithoutPort.toLowerCase(),
        status: { $in: ['active', 'trial'] }
      }).select('_id name subdomain status customDomain');
      
      if (tenant) {
        console.log('[Reviews] ✅ Found by custom domain:', tenant.name, 'Status:', tenant.status);
      }
    }
    
    // If not found, try subdomain (for subdomain.yoursaas.com or subdomain.localhost)
    if (!tenant && subdomain && subdomain !== 'localhost' && subdomain !== '127' && subdomain !== 'www') {
      // Handle subdomain.localhost pattern
      if (hostnameWithoutPort.includes('localhost') && subdomain !== 'localhost') {
        // Try exact match first (subdomain is stored lowercase in DB)
        tenant = await Tenant.findOne({ 
          subdomain: subdomain.toLowerCase(),
          status: { $in: ['active', 'trial'] }
        }).select('_id name subdomain status customDomain');
        
        // If not found, try case-insensitive match
        if (!tenant) {
          tenant = await Tenant.findOne({ 
            subdomain: { $regex: new RegExp(`^${subdomain}$`, 'i') },
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
        }
        
        if (tenant) {
          console.log('[Reviews] ✅ Found by subdomain (localhost):', tenant.name, 'Status:', tenant.status);
        } else {
          console.log('[Reviews] ❌ No tenant found for subdomain:', subdomain);
          // List available subdomains for debugging
          const allTenants = await Tenant.find({}).select('subdomain name status').limit(10);
          console.log('[Reviews] Available tenant subdomains:', allTenants.map(t => `"${t.subdomain}" (${t.name}, ${t.status})`).join(', '));
        }
      } else if (!hostnameWithoutPort.includes('localhost')) {
        // Production subdomain pattern
        // Try exact match first (subdomain is stored lowercase in DB)
        tenant = await Tenant.findOne({ 
          subdomain: subdomain.toLowerCase(),
          status: { $in: ['active', 'trial'] }
        }).select('_id name subdomain status customDomain');
        
        // If not found, try case-insensitive match
        if (!tenant) {
          tenant = await Tenant.findOne({ 
            subdomain: { $regex: new RegExp(`^${subdomain}$`, 'i') },
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
        }
        
        if (tenant) {
          console.log('[Reviews] ✅ Found by subdomain (production):', tenant.name, 'Status:', tenant.status);
        }
      }
    }
    
    if (!tenant) {
      console.log('[Reviews] ❌ No tenant found for request');
    }
    
    return tenant;
  } catch (error) {
    console.error('[Reviews] ❌ Error getting tenant from request:', error);
    return null;
  }
};

// @route   GET /api/public/reviews
// @desc    Get recent approved reviews across all products (PUBLIC - No authentication required)
// @access  Public
router.get('/', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    const { limit = 6 } = req.query;
    const limitNum = parseInt(limit);

    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenant._id);
    const { createReviewModel } = require('../models/tenantModels');
    const Review = createReviewModel(tenantConnection);

    const query = {
      isApproved: true
      // NO tenantId - data isolated by database
    };

    const reviews = await Review.find(query)
      .populate('product', 'name')
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .select('-userEmail'); // Don't expose email addresses

    res.json({
      success: true,
      data: reviews
    });
  } catch (error) {
    console.error('Error fetching recent reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/public/reviews/:productId
// @desc    Get approved reviews for a product (PUBLIC - No authentication required)
// @access  Public
router.get('/:productId', async (req, res) => {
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
    const { getTenantConnection } = require('../config/tenantDatabase');
    const tenantConnection = await getTenantConnection(tenant._id);
    
    // Create tenant-specific Product and Review models
    const { createProductModel, createReviewModel } = require('../models/tenantModels');
    const Product = createProductModel(tenantConnection);
    const Review = createReviewModel(tenantConnection);
    
    const { page = 1, limit = 10 } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const productId = req.params.productId;
    console.log('Fetching reviews for productId:', productId, 'tenant:', tenant._id);

    // Validate productId format
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID format'
      });
    }

    // Verify product belongs to tenant (query tenant database - no tenantId filter needed)
    const product = await Product.findOne({ 
      _id: productId
    });
    
    if (!product) {
      console.log('[Reviews] Product not found in tenant database:', productId);
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    const query = {
      product: new mongoose.Types.ObjectId(productId),
      isApproved: true
      // NO tenantId - data isolated by database
    };

    console.log('Query:', JSON.stringify(query));

    // Check total reviews (approved and unapproved) for debugging
    const productObjectId = new mongoose.Types.ObjectId(productId);
    const totalAll = await Review.countDocuments({ product: productObjectId });
    const totalApproved = await Review.countDocuments(query);
    console.log(`Total reviews for product: ${totalAll} (Approved: ${totalApproved}, Pending: ${totalAll - totalApproved})`);

    const total = totalApproved;

    const reviews = await Review.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .select('-userEmail'); // Don't expose email addresses

    console.log(`Found ${reviews.length} approved reviews`);

    // Calculate average rating
    const allApprovedReviews = await Review.find(query).select('rating');
    const averageRating = allApprovedReviews.length > 0
      ? allApprovedReviews.reduce((sum, review) => sum + review.rating, 0) / allApprovedReviews.length
      : 0;

    console.log('Average rating:', averageRating, 'Total approved:', allApprovedReviews.length);

    // Rating distribution
    const ratingDistribution = {
      5: allApprovedReviews.filter(r => r.rating === 5).length,
      4: allApprovedReviews.filter(r => r.rating === 4).length,
      3: allApprovedReviews.filter(r => r.rating === 3).length,
      2: allApprovedReviews.filter(r => r.rating === 2).length,
      1: allApprovedReviews.filter(r => r.rating === 1).length,
    };

    const response = {
      success: true,
      data: reviews,
      pagination: {
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
        total,
        limit: limitNum
      },
      summary: {
        averageRating: averageRating.toFixed(1),
        totalReviews: allApprovedReviews.length,
        ratingDistribution
      }
    };

    console.log('Sending response:', {
      reviewsCount: reviews.length,
      totalReviews: allApprovedReviews.length,
      averageRating: averageRating.toFixed(1)
    });

    res.json(response);
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/public/reviews
// @desc    Submit a review for a product (PUBLIC - No authentication required)
// @access  Public
router.post('/', async (req, res) => {
  try {
    // Get tenant from request
    const tenant = await getTenantFromRequest(req);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    const { productId, userName, userEmail, rating, comment } = req.body;

    // Validate required fields
    if (!productId || !userName || !userEmail || !rating || !comment) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: productId, userName, userEmail, rating, comment'
      });
    }

    // Get tenant database connection
    const { getTenantConnection } = require('../config/tenantDatabase');
    const tenantConnection = await getTenantConnection(tenant._id);
    
    // Create tenant-specific Product and Review models
    const { createProductModel, createReviewModel } = require('../models/tenantModels');
    const Product = createProductModel(tenantConnection);
    const Review = createReviewModel(tenantConnection);
    
    // Verify product exists and belongs to tenant (query tenant database - no tenantId filter needed)
    const product = await Product.findOne({ 
      _id: productId
    });
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Validate rating
    if (rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be between 1 and 5'
      });
    }

    // Create review (will be pending approval) - NO tenantId needed in tenant DB
    const review = await Review.create({
      product: productId,
      userName,
      userEmail,
      rating,
      comment,
      isApproved: false
    });

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully! It will be published after admin approval.',
      data: {
        _id: review._id,
        userName: review.userName,
        rating: review.rating,
        comment: review.comment,
        isApproved: review.isApproved
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

module.exports = router;

