const express = require('express');
const User = require('../models/User');
const Order = require('../models/Order');
const WorkshopBooking = require('../models/WorkshopBooking');
const { protect } = require('../middleware/auth');
const router = express.Router();

// @route   GET /api/user/profile
// @desc    Get current user profile
// @access  Private
router.get('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/user/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', protect, async (req, res) => {
  try {
    const { firstName, lastName, phone, address, dateOfBirth, gender } = req.body;
    
    // Build profile update object
    const profileUpdate = {};
    if (firstName !== undefined) profileUpdate['profile.firstName'] = firstName;
    if (lastName !== undefined) profileUpdate['profile.lastName'] = lastName;
    if (firstName || lastName) {
      profileUpdate['profile.fullName'] = [firstName, lastName].filter(Boolean).join(' ').trim();
    }
    if (phone !== undefined) profileUpdate['profile.phone'] = phone;
    if (dateOfBirth !== undefined) profileUpdate['profile.dateOfBirth'] = dateOfBirth;
    if (gender !== undefined) profileUpdate['profile.gender'] = gender;
    
    // Update address fields
    if (address) {
      if (address.street !== undefined) profileUpdate['profile.address.street'] = address.street;
      if (address.city !== undefined) profileUpdate['profile.address.city'] = address.city;
      if (address.state !== undefined) profileUpdate['profile.address.state'] = address.state;
      if (address.zipCode !== undefined) profileUpdate['profile.address.zipCode'] = address.zipCode;
      if (address.country !== undefined) profileUpdate['profile.address.country'] = address.country;
    }

    // Also update email if provided
    if (req.body.email) {
      // Check if email is already taken by another user
      const emailExists = await User.findOne({ 
        email: req.body.email, 
        _id: { $ne: req.user.id } 
      });
      
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }
      
      profileUpdate.email = req.body.email;
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: profileUpdate },
      { new: true, runValidators: true }
    ).select('-password');

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/user/orders
// @desc    Get current user's orders
// @access  Private
router.get('/orders', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const { page = 1, limit = 10, status } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Build query - match orders by user's email or phone
    let query = {
      $or: [
        { 'customer.email': user.email || user.profile?.email },
        { 'customer.phone': user.phone || user.profile?.phone }
      ]
    };

    if (status) {
      query.status = status;
    }

    const total = await Order.countDocuments(query);
    const orders = await Order.find(query)
      .populate('items.product', 'name images')
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      count: orders.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: orders
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/user/orders/:id
// @desc    Get single order details
// @access  Private
router.get('/orders/:id', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const order = await Order.findById(req.params.id)
      .populate('items.product', 'name images description price');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Verify order belongs to user
    const userEmail = user.email || user.profile?.email;
    const userPhone = user.phone || user.profile?.phone;
    
    if (order.customer.email !== userEmail && order.customer.phone !== userPhone) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized to view this order'
      });
    }

    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/user/bookings
// @desc    Get current user's workshop bookings
// @access  Private
router.get('/bookings', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const { page = 1, limit = 10, status } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Build query - match bookings by user's email or phone
    let query = {
      $or: [
        { email: user.email || user.profile?.email },
        { mobile: user.phone || user.profile?.phone }
      ]
    };

    if (status) {
      query.status = status;
    }

    const total = await WorkshopBooking.countDocuments(query);
    const bookings = await WorkshopBooking.find(query)
      .populate('workshop', 'title date time price currency description image')
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      count: bookings.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: bookings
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

