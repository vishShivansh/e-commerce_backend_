const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const { getPreSignedURLFromURL } = require('../config/s3');

const router = express.Router();

// Apply tenant context, database switching, subscription check, and module access middleware to all routes
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
router.use(checkModuleAccess('BANNERS')); // Check if BANNERS module is enabled

// Helper function to generate pre-signed URLs for banner images
const processBannerImage = async (banner) => {
  if (!banner || !banner.image) {
    return banner;
  }

  try {
    const preSignedUrl = await getPreSignedURLFromURL(banner.image, 86400); // 24 hour expiry for admin
    const bannerObj = banner.toObject ? banner.toObject() : banner;
    bannerObj.image = preSignedUrl;
    return bannerObj;
  } catch (error) {
    console.error('Error processing banner image:', error);
    return banner;
  }
};

// @route   GET /api/banners
// @desc    Get all banners (Admin)
// @access  Private
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Banner = req.models.Banner;
    const banners = await Banner.find({}).sort({ order: 1, createdAt: -1 });
    
    // Generate pre-signed URLs for banner images in admin panel
    const processedBanners = await Promise.all(
      banners.map(banner => processBannerImage(banner))
    );
    
    res.json({
      success: true,
      count: processedBanners.length,
      data: processedBanners
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/banners/public
// @desc    Get active banners (Public) - Alternative route for backward compatibility
// @access  Public
// NOTE: Main public route is at /api/public/banners which uses tenant database
// This route also uses tenant database only (no fallback to main DB)
router.get('/public', async (req, res) => {
  try {
    // Get tenant from request (for path-based or subdomain-based access)
    const Tenant = require('../models/Tenant');
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createBannerModel } = require('../models/tenantModels');
    
    const hostname = req.get('host') || req.get('x-frontend-host') || '';
    const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
    
    let tenant = null;
    
    // Try to get tenant from identifier header first
    if (xTenantIdentifier) {
      tenant = await Tenant.findOne({
        subdomain: xTenantIdentifier.toLowerCase().trim(),
        status: { $in: ['active', 'trial'] }
      });
    }
    
    // Try to get tenant from subdomain
    if (!tenant && hostname) {
      const hostnameWithoutPort = hostname.split(':')[0];
      const subdomain = hostnameWithoutPort.split('.')[0];
      
      if (subdomain && subdomain !== 'localhost' && !subdomain.includes(':')) {
        tenant = await Tenant.findOne({
          $or: [
            { subdomain: subdomain },
            { customDomain: hostnameWithoutPort }
          ],
          status: { $in: ['active', 'trial'] }
        });
      }
    }
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get tenant database connection and use tenant database only
    const tenantConnection = await getTenantConnection(tenant._id);
    const Banner = createBannerModel(tenantConnection);
    
    const { type } = req.query;
    let query = { isActive: true };
    
    if (type) {
      query.type = type;
    }
    
    // Fetch from tenant database only (no fallback to main DB)
    const banners = await Banner.find(query).sort({ order: 1, createdAt: -1 });
    
    console.log(`[Banners Public] Found ${banners.length} banner(s) in tenant database for tenant: ${tenant.name}`);
    
    // Generate pre-signed URLs for banner images
    const processedBanners = await Promise.all(
      banners.map(banner => processBannerImage(banner))
    );
    
    res.json({
      success: true,
      count: processedBanners.length,
      data: processedBanners
    });
  } catch (error) {
    console.error('[Banners Public] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/banners
// @desc    Create new banner
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Banner = req.models.Banner;
    // Remove tenantId from body if present (tenant DB models don't have tenantId)
    const { tenantId, ...bannerData } = req.body;
    const banner = await Banner.create(bannerData);
    
    // Generate pre-signed URL for the new banner
    const processedBanner = await processBannerImage(banner);
    
    res.status(201).json({
      success: true,
      data: processedBanner
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/banners/:id
// @desc    Update banner
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Banner = req.models.Banner;
    // Remove tenantId from body if present
    const { tenantId, ...updateData } = req.body;
    const banner = await Banner.findOneAndUpdate(
      { _id: req.params.id },
      updateData,
      {
        new: true,
        runValidators: true
      }
    );

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: 'Banner not found'
      });
    }

    // Generate pre-signed URL for the updated banner
    const processedBanner = await processBannerImage(banner);

    res.json({
      success: true,
      data: processedBanner
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/banners/:id
// @desc    Delete banner
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Banner = req.models.Banner;
    const banner = await Banner.findOneAndDelete({ _id: req.params.id });

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: 'Banner not found'
      });
    }

    res.json({
      success: true,
      message: 'Banner deleted successfully'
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

