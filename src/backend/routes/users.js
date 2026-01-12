const express = require('express');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, buildTenantQuery } = require('../middleware/tenant');
const router = express.Router();

// Apply tenant context middleware
router.use(protect);
router.use(setTenantContext);

// @route   GET /api/users
// @desc    Get all users (Admin, Tenant Admin)
// @access  Private (Admin, Tenant Admin)
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const { page = 1, limit = 20, role, search } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Build tenant query - tenant admins only see their tenant's users
    let query = buildTenantQuery(req);

    // Filter by role (but exclude superadmin and tenant_admin from tenant admin view)
    if (role) {
      query.role = role;
    } else if (req.user && req.user.role === 'tenant_admin') {
      // Tenant admins should only see regular users, not other admins
      query.role = { $in: ['user'] };
    }

    // Search by username, email, or phone
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { 'profile.fullName': { $regex: search, $options: 'i' } }
      ];
    }

    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select('-password')
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      count: users.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: users
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/users/:id
// @desc    Get single user (Admin, Tenant Admin)
// @access  Private (Admin, Tenant Admin)
router.get('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Build tenant query to ensure tenant admins can only access their tenant's users
    const query = buildTenantQuery(req, { _id: req.params.id });
    const user = await User.findOne(query).select('-password');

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

// @route   PUT /api/users/:id
// @desc    Update user (Admin, Tenant Admin)
// @access  Private (Admin, Tenant Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const { username, email, phone, role, profile } = req.body;

    // Build tenant query to ensure tenant admins can only update their tenant's users
    const query = buildTenantQuery(req, { _id: req.params.id });
    const user = await User.findOne(query);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Tenant admins cannot change user roles
    if (req.user && req.user.role === 'tenant_admin' && role && role !== user.role) {
      return res.status(403).json({
        success: false,
        message: 'Tenant admins cannot change user roles'
      });
    }

    // Check if email is already taken by another user (within same tenant)
    if (email && email !== user.email) {
      const emailQuery = { 
        email: email, 
        _id: { $ne: req.params.id } 
      };
      // Add tenant filter for tenant admins
      if (req.user && req.user.role === 'tenant_admin' && req.tenantId) {
        emailQuery.tenantId = req.tenantId;
      }
      const emailExists = await User.findOne(emailQuery);
      
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }
    }

    // Check if username is already taken by another user (within same tenant)
    if (username && username !== user.username) {
      const usernameQuery = { 
        username: username, 
        _id: { $ne: req.params.id } 
      };
      // Add tenant filter for tenant admins
      if (req.user && req.user.role === 'tenant_admin' && req.tenantId) {
        usernameQuery.tenantId = req.tenantId;
      }
      const usernameExists = await User.findOne(usernameQuery);
      
      if (usernameExists) {
        return res.status(400).json({
          success: false,
          message: 'Username already exists'
        });
      }
    }

    // Update fields
    if (username) user.username = username;
    if (email) user.email = email;
    if (phone) user.phone = phone;
    // Only allow role changes for superadmin or admin (not tenant_admin)
    if (role && ['admin', 'user'].includes(role) && req.user && req.user.role !== 'tenant_admin') {
      user.role = role;
    }
    
    // Update profile
    if (profile) {
      if (profile.firstName) user.profile = user.profile || {};
      if (profile.firstName) user.profile.firstName = profile.firstName;
      if (profile.lastName) user.profile.lastName = profile.lastName;
      if (profile.firstName || profile.lastName) {
        user.profile.fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
      }
      if (profile.phone) user.profile.phone = profile.phone;
      if (profile.address) {
        user.profile.address = { ...user.profile.address, ...profile.address };
      }
      if (profile.dateOfBirth) user.profile.dateOfBirth = profile.dateOfBirth;
      if (profile.gender) user.profile.gender = profile.gender;
    }

    await user.save();

    const updatedUser = await User.findOne(query).select('-password');

    res.json({
      success: true,
      message: 'User updated successfully',
      data: updatedUser
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/users/:id
// @desc    Delete user (Admin, Tenant Admin)
// @access  Private (Admin, Tenant Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Build tenant query to ensure tenant admins can only delete their tenant's users
    const query = buildTenantQuery(req, { _id: req.params.id });
    const user = await User.findOne(query);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Prevent deleting admin users (optional safety check)
    if (user.role === 'admin' || user.role === 'tenant_admin') {
      const adminQuery = { role: user.role };
      // Add tenant filter for tenant admins
      if (req.user && req.user.role === 'tenant_admin' && req.tenantId) {
        adminQuery.tenantId = req.tenantId;
      }
      const adminCount = await User.countDocuments(adminQuery);
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete the last ${user.role} user`
        });
      }
    }

    await user.deleteOne();

    res.json({
      success: true,
      message: 'User deleted successfully'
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

