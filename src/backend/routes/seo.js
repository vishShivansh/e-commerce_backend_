const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');

const router = express.Router();

// Apply tenant context, database switching, subscription check, and module access middleware to all routes
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
router.use(checkModuleAccess('SEO')); // Check if SEO module is enabled

// @route   GET /api/seo
// @desc    Get all SEO settings (Admin)
// @access  Private (Admin)
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const SEO = req.models.SEO;
    const seoSettings = await SEO.find({}).sort({ page: 1 });
    res.json({
      success: true,
      count: seoSettings.length,
      data: seoSettings
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/seo/:page
// @desc    Get SEO settings for a specific page (Admin)
// @access  Private (Admin)
router.get('/:page', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const SEO = req.models.SEO;
    const seo = await SEO.findOne({ page: req.params.page });

    if (!seo) {
      return res.status(404).json({
        success: false,
        message: 'SEO settings not found for this page'
      });
    }

    res.json({
      success: true,
      data: seo
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/seo
// @desc    Create SEO settings
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const SEO = req.models.SEO;
    // Remove tenantId from body if present (tenant DB models don't have tenantId)
    const { tenantId, ...seoData } = req.body;
    const seo = await SEO.create(seoData);
    res.status(201).json({
      success: true,
      data: seo
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'SEO settings already exist for this page. Use PUT to update.'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/seo/:page
// @desc    Update SEO settings
// @access  Private (Admin)
router.put('/:page', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const SEO = req.models.SEO;
    // Remove tenantId from body if present
    const { tenantId, ...bodyData } = req.body;
    // Ensure isActive defaults to true if not provided
    const updateData = {
      ...bodyData,
      page: req.params.page, // Ensure page matches URL param
      isActive: bodyData.isActive !== undefined ? bodyData.isActive : true
    };

    console.log(`Updating SEO for page: ${req.params.page}`, updateData);

    const seo = await SEO.findOneAndUpdate(
      { page: req.params.page },
      updateData,
      {
        new: true,
        runValidators: true,
        upsert: true // Create if doesn't exist
      }
    );

    console.log('SEO updated/created:', seo);

    res.json({
      success: true,
      data: seo
    });
  } catch (error) {
    console.error('Error updating SEO:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/seo/:page
// @desc    Delete SEO settings
// @access  Private (Admin)
router.delete('/:page', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const SEO = req.models.SEO;
    const seo = await SEO.findOneAndDelete({ page: req.params.page });

    if (!seo) {
      return res.status(404).json({
        success: false,
        message: 'SEO settings not found'
      });
    }

    res.json({
      success: true,
      message: 'SEO settings deleted successfully'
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

