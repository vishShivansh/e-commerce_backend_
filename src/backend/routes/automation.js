const express = require('express');
const axios = require('axios');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const { AUTOMATION_SERVICE_URL } = require('../config/urls');

const router = express.Router();

// All routes require authentication, tenant context, database switching, subscription check, and module access
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
router.use(checkModuleAccess('AUTOMATION')); // Check if AUTOMATION module is enabled
router.use(authorize('admin', 'tenant_admin'));

// @route   GET /api/automation
// @desc    Get all automation posts (with optional platform filter)
// @access  Private/Admin
router.get('/', async (req, res) => {
  try {
    const Automation = req.models.Automation;
    const { platform, status, type } = req.query;
    const query = {};

    if (platform) {
      query.platform = platform.toLowerCase();
    }
    if (status) {
      query.status = status.toLowerCase();
    }
    if (type) {
      query.type = type.toLowerCase();
    }

    const automations = await Automation.find(query)
      .sort({ scheduledDateTime: -1, createdAt: -1 })
      .limit(100);

    res.json({
      success: true,
      count: automations.length,
      data: automations
    });
  } catch (error) {
    console.error('Error fetching automations:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/automation/:id
// @desc    Get single automation post
// @access  Private/Admin
router.get('/:id', async (req, res) => {
  try {
    const Automation = req.models.Automation;
    const automation = await Automation.findById(req.params.id);

    if (!automation) {
      return res.status(404).json({
        success: false,
        message: 'Automation post not found'
      });
    }

    res.json({
      success: true,
      data: automation
    });
  } catch (error) {
    console.error('Error fetching automation:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/automation
// @desc    Create new automation post
// @access  Private/Admin
router.post('/', async (req, res) => {
  try {
    const Automation = req.models.Automation;
    const {
      platform,
      type,
      content,
      image,
      video,
      scheduledDateTime,
      targetAudience,
      budget,
      duration
    } = req.body;

    // Validation
    if (!platform || !type || !content) {
      return res.status(400).json({
        success: false,
        message: 'Please provide platform, type, and content'
      });
    }

    // Validate platform
    const validPlatforms = ['whatsapp', 'instagram', 'facebook', 'google'];
    if (!validPlatforms.includes(platform.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid platform. Must be one of: whatsapp, instagram, facebook, google'
      });
    }

    // Validate type
    const validTypes = ['post', 'reel', 'image', 'ad'];
    if (!validTypes.includes(type.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid type. Must be one of: post, reel, image, ad'
      });
    }

    // Determine status
    let status = 'pending';
    if (scheduledDateTime) {
      const scheduledDate = new Date(scheduledDateTime);
      if (scheduledDate > new Date()) {
        status = 'scheduled';
      } else {
        status = 'pending'; // If scheduled time is in past, set to pending for immediate posting
      }
    }

    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;

    const automation = await Automation.create({
      platform: platform.toLowerCase(),
      type: type.toLowerCase(),
      content,
      image: image || '',
      video: video || '',
      scheduledDateTime: scheduledDateTime ? new Date(scheduledDateTime) : null,
      targetAudience: targetAudience || '',
      budget: budget || 0,
      duration: duration || 0,
      status
      // NO tenantId - data isolated by database
    });

    res.status(201).json({
      success: true,
      message: 'Automation post created successfully',
      data: automation
    });
  } catch (error) {
    console.error('Error creating automation:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/automation/:id
// @desc    Update automation post
// @access  Private/Admin
router.put('/:id', async (req, res) => {
  try {
    const Automation = req.models.Automation;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    const automation = await Automation.findById(req.params.id);

    if (!automation) {
      return res.status(404).json({
        success: false,
        message: 'Automation post not found'
      });
    }

    const {
      platform,
      type,
      content,
      image,
      video,
      scheduledDateTime,
      targetAudience,
      budget,
      duration,
      status
    } = req.body;

    // Update fields
    if (platform) automation.platform = platform.toLowerCase();
    if (type) automation.type = type.toLowerCase();
    if (content !== undefined) automation.content = content;
    if (image !== undefined) automation.image = image;
    if (video !== undefined) automation.video = video;
    if (scheduledDateTime !== undefined) {
      automation.scheduledDateTime = scheduledDateTime ? new Date(scheduledDateTime) : null;
    }
    if (targetAudience !== undefined) automation.targetAudience = targetAudience;
    if (budget !== undefined) automation.budget = budget;
    if (duration !== undefined) automation.duration = duration;
    if (status) automation.status = status.toLowerCase();

    // Recalculate status if scheduledDateTime changed
    if (scheduledDateTime && automation.scheduledDateTime) {
      const scheduledDate = new Date(automation.scheduledDateTime);
      if (scheduledDate > new Date()) {
        automation.status = 'scheduled';
      } else {
        automation.status = 'pending';
      }
    }

    await automation.save();

    res.json({
      success: true,
      message: 'Automation post updated successfully',
      data: automation
    });
  } catch (error) {
    console.error('Error updating automation:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/automation/:id
// @desc    Delete automation post
// @access  Private/Admin
router.delete('/:id', async (req, res) => {
  try {
    const Automation = req.models.Automation;
    const automation = await Automation.findById(req.params.id);

    if (!automation) {
      return res.status(404).json({
        success: false,
        message: 'Automation post not found'
      });
    }

    await automation.deleteOne();

    res.json({
      success: true,
      message: 'Automation post deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting automation:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/automation/:id/publish
// @desc    Manually trigger publishing of a post via Automation Service
// @access  Private/Admin
router.post('/:id/publish', async (req, res) => {
  try {
    const Automation = req.models.Automation;
    const automation = await Automation.findById(req.params.id);

    if (!automation) {
      return res.status(404).json({
        success: false,
        message: 'Automation post not found'
      });
    }

    // Call Automation Service to execute the automation
    try {
      const response = await axios.post(`${AUTOMATION_SERVICE_URL}/api/automation/execute`, {
        platform: automation.platform,
        type: automation.type,
        content: automation.content,
        image: automation.image,
        video: automation.video,
        targetAudience: automation.targetAudience,
        budget: automation.budget,
        duration: automation.duration
      });

      // Update automation status
      automation.status = 'published';
      automation.publishedAt = new Date();
      automation.apiResponse = response.data;
      await automation.save();

      res.json({
        success: true,
        message: 'Post published successfully',
        data: automation
      });
    } catch (serviceError) {
      // If automation service fails, mark as failed
      automation.status = 'failed';
      automation.errorMessage = serviceError.response?.data?.message || serviceError.message;
      await automation.save();

      res.status(500).json({
        success: false,
        message: 'Failed to publish post via automation service',
        error: serviceError.response?.data || serviceError.message
      });
    }
  } catch (error) {
    console.error('Error publishing automation:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

module.exports = router;

