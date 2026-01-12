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
router.use(checkModuleAccess('WORKSHOPS')); // Check if WORKSHOPS module is enabled

// Helper function to process workshop image with pre-signed URL
const processWorkshopImage = async (workshop) => {
  if (!workshop || !workshop.image) {
    return workshop;
  }

  try {
    const preSignedUrl = await getPreSignedURLFromURL(workshop.image, 86400); // 24 hour expiry
    const workshopObj = workshop.toObject ? workshop.toObject() : workshop;
    workshopObj.image = preSignedUrl;
    return workshopObj;
  } catch (error) {
    console.error('Error processing workshop image:', error);
    return workshop;
  }
};

// @route   GET /api/workshops
// @desc    Get all workshops (Admin)
// @access  Private (Admin)
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Workshop = req.models.Workshop;
    const { page = 1, limit = 10, search, isPublished, contentType } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    if (isPublished !== undefined) {
      query.isPublished = isPublished === 'true';
    }

    if (contentType) {
      query.contentType = contentType;
    }

    const workshops = await Workshop.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const count = await Workshop.countDocuments(query);

    // Generate pre-signed URLs for workshop images in admin panel
    const processedWorkshops = await Promise.all(
      workshops.map(workshop => processWorkshopImage(workshop))
    );

    res.json({
      success: true,
      data: processedWorkshops,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/workshops/:id
// @desc    Get single workshop (Admin)
// @access  Private (Admin)
router.get('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Workshop = req.models.Workshop;
    const workshop = await Workshop.findOne({ _id: req.params.id });

    if (!workshop) {
      return res.status(404).json({
        success: false,
        message: 'Workshop not found'
      });
    }

    // Generate pre-signed URL for workshop image
    const processedWorkshop = await processWorkshopImage(workshop);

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

// @route   POST /api/workshops
// @desc    Create new workshop
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Workshop = req.models.Workshop;
    // Remove tenantId from body if present (tenant DB models don't have tenantId)
    const { tenantId, ...workshopData } = req.body;
    const workshop = await Workshop.create(workshopData);
    res.status(201).json({
      success: true,
      data: workshop
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/workshops/:id
// @desc    Update workshop
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Workshop = req.models.Workshop;
    // Remove tenantId from body if present
    const { tenantId, ...updateData } = req.body;
    const workshop = await Workshop.findOneAndUpdate(
      { _id: req.params.id },
      updateData,
      {
        new: true,
        runValidators: true
      }
    );

    if (!workshop) {
      return res.status(404).json({
        success: false,
        message: 'Workshop not found'
      });
    }

    // Generate pre-signed URL for workshop image
    const processedWorkshop = await processWorkshopImage(workshop);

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

// @route   DELETE /api/workshops/:id
// @desc    Delete workshop
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Workshop = req.models.Workshop;
    const workshop = await Workshop.findOneAndDelete({ _id: req.params.id });

    if (!workshop) {
      return res.status(404).json({
        success: false,
        message: 'Workshop not found'
      });
    }

    res.json({
      success: true,
      message: 'Workshop deleted successfully'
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

