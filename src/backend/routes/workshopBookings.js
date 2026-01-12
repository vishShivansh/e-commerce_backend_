const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { getTenantConnection } = require('../config/tenantDatabase');
const { createWorkshopModel, createWorkshopBookingModel } = require('../models/tenantModels');

const router = express.Router();

// @route   POST /api/workshop-bookings
// @desc    Create a workshop booking (PUBLIC)
// @access  Public
router.post('/', setTenantContext, async (req, res) => {
  try {
    const { workshopId, name, email, mobile, age, skillLevel, notes } = req.body;

    // Validate required fields
    if (!workshopId || !name || !email || !mobile || !age || !skillLevel) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: workshopId, name, email, mobile, age, skillLevel'
      });
    }

    // Get tenantId from request context
    const tenantId = req.tenantId;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant context required for workshop booking'
      });
    }

    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenantId);
    const Workshop = createWorkshopModel(tenantConnection);
    const WorkshopBooking = createWorkshopBookingModel(tenantConnection);

    // Check if workshop exists and is published
    const workshop = await Workshop.findOne({
      _id: workshopId,
      isPublished: true,
      isActive: true
    });

    if (!workshop) {
      return res.status(404).json({
        success: false,
        message: 'Workshop not found or not available for booking'
      });
    }

    // Check if workshop is full (if maxParticipants is set)
    if (workshop.maxParticipants) {
      const bookingCount = await WorkshopBooking.countDocuments({
        workshop: workshopId,
        status: { $in: ['pending', 'confirmed'] }
        // NO tenantId - data isolated by database
      });

      if (bookingCount >= workshop.maxParticipants) {
        return res.status(400).json({
          success: false,
          message: 'This workshop is fully booked'
        });
      }
    }

    // Create booking - NO tenantId needed in tenant DB
    const booking = await WorkshopBooking.create({
      workshop: workshopId,
      name,
      email,
      mobile,
      age: parseInt(age),
      skillLevel,
      notes: notes || ''
    });

    // Increment registeredCount in workshop
    await Workshop.findByIdAndUpdate(workshopId, {
      $inc: { registeredCount: 1 }
    });

    res.status(201).json({
      success: true,
      message: 'Workshop booking created successfully',
      data: booking
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/workshop-bookings
// @desc    Get all workshop bookings (Admin)
// @access  Private (Admin)
router.get('/', protect, setTenantContext, switchToTenantDatabase, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const WorkshopBooking = req.models.WorkshopBooking;
    const { workshopId, status, page = 1, limit = 10 } = req.query;
    const query = {};

    if (workshopId) {
      query.workshop = workshopId;
    }

    if (status) {
      query.status = status;
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const bookings = await WorkshopBooking.find(query)
      .populate('workshop', 'title date time price currency')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const total = await WorkshopBooking.countDocuments(query);

    res.json({
      success: true,
      data: bookings,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum)
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/workshop-bookings/:id
// @desc    Get single booking (Admin)
// @access  Private (Admin)
router.get('/:id', protect, setTenantContext, switchToTenantDatabase, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const WorkshopBooking = req.models.WorkshopBooking;
    const booking = await WorkshopBooking.findById(req.params.id)
      .populate('workshop', 'title date time price currency description image');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    res.json({
      success: true,
      data: booking
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/workshop-bookings/:id/status
// @desc    Update booking status (Admin)
// @access  Private (Admin)
router.put('/:id/status', protect, setTenantContext, switchToTenantDatabase, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const WorkshopBooking = req.models.WorkshopBooking;
    const { status } = req.body;

    if (!status || !['pending', 'confirmed', 'cancelled', 'completed'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid status: pending, confirmed, cancelled, or completed'
      });
    }

    const booking = await WorkshopBooking.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    ).populate('workshop', 'title');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    res.json({
      success: true,
      message: 'Booking status updated successfully',
      data: booking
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

