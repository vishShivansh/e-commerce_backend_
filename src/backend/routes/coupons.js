const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const router = express.Router();

// Public routes (no authentication required)
// @route   POST /api/coupons/public/validate
// @desc    Validate coupon code (Public)
// @access  Public
router.post('/public/validate', async (req, res) => {
  try {
    const { code, cartTotal, customerEmail, productIds = [], categoryIds = [], tenantId } = req.body;

    if (!code || !tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Coupon code and tenant ID are required'
      });
    }

    // Get tenant database connection
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createCouponModel } = require('../models/tenantModels');
    const tenantConnection = await getTenantConnection(tenantId);
    const Coupon = createCouponModel(tenantConnection);

    const coupon = await Coupon.findOne({
      code: code.toUpperCase().trim()
    })
      .populate('categories')
      .populate('products');

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: 'Invalid coupon code'
      });
    }

    // Check validity
    const categoryIdsArray = categoryIds.map(id => id.toString());
    const productIdsArray = productIds.map(id => id.toString());
    
    const validation = coupon.isValid(cartTotal, customerEmail, productIdsArray, categoryIdsArray);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message
      });
    }

    // Calculate discount
    const discount = coupon.calculateDiscount(cartTotal);

    res.json({
      success: true,
      data: {
        coupon: {
          code: coupon.code,
          name: coupon.name,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue
        },
        discount: discount,
        message: 'Coupon applied successfully'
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

// @route   GET /api/coupons/public/available
// @desc    Get available coupons (Public)
// @access  Public
router.get('/public/available', async (req, res) => {
  try {
    const { tenantId } = req.query;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    // Get tenant database connection
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createCouponModel } = require('../models/tenantModels');
    const tenantConnection = await getTenantConnection(tenantId);
    const Coupon = createCouponModel(tenantConnection);

    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      validFrom: { $lte: now },
      validUntil: { $gte: now },
      $or: [
        { usageLimit: { $exists: false } },
        { $expr: { $lt: ['$usageCount', '$usageLimit'] } }
      ]
    })
      .select('code name description discountType discountValue minPurchaseAmount validUntil')
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      success: true,
      data: coupons
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// Apply middleware to protected routes
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus);
router.use(checkModuleAccess('COUPONS')); // Check if COUPONS module is enabled

// @route   GET /api/coupons
// @desc    Get all coupons (Tenant Admin)
// @access  Private (Admin)
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Coupon = req.models.Coupon;
    const { isActive, page = 1, limit = 20, search } = req.query;
    const query = {};

    if (isActive !== undefined) {
      query.isActive = isActive === 'true';
    }

    if (search) {
      query.$or = [
        { code: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } }
      ];
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const total = await Coupon.countDocuments(query);
    const coupons = await Coupon.find(query)
      .populate('categories', 'name')
      .populate('products', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      count: coupons.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: coupons
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/coupons/:id
// @desc    Get single coupon (Tenant Admin)
// @access  Private (Admin)
router.get('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Coupon = req.models.Coupon;
    const coupon = await Coupon.findById(req.params.id)
      .populate('categories', 'name')
      .populate('products', 'name');

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: 'Coupon not found'
      });
    }

    res.json({
      success: true,
      data: coupon
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/coupons
// @desc    Create coupon (Tenant Admin)
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Coupon = req.models.Coupon;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    const couponData = {
      ...req.body,
      code: req.body.code.toUpperCase().trim()
    };

    // Check if code already exists
    const existingCoupon = await Coupon.findOne({ 
      code: couponData.code
    });

    if (existingCoupon) {
      return res.status(400).json({
        success: false,
        message: 'Coupon code already exists'
      });
    }

    // Validate discount value
    if (couponData.discountType === 'percentage' && couponData.discountValue > 100) {
      return res.status(400).json({
        success: false,
        message: 'Percentage discount cannot exceed 100%'
      });
    }

    const coupon = await Coupon.create(couponData);

    res.status(201).json({
      success: true,
      data: coupon
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Coupon code already exists'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/coupons/:id
// @desc    Update coupon (Tenant Admin)
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Coupon = req.models.Coupon;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    const coupon = await Coupon.findById(req.params.id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: 'Coupon not found'
      });
    }

    // If code is being updated, check for duplicates
    if (req.body.code && req.body.code.toUpperCase() !== coupon.code) {
      const existingCoupon = await Coupon.findOne({
        code: req.body.code.toUpperCase(),
        _id: { $ne: req.params.id }
      });

      if (existingCoupon) {
        return res.status(400).json({
          success: false,
          message: 'Coupon code already exists'
        });
      }
      req.body.code = req.body.code.toUpperCase().trim();
    }

    // Validate discount value
    if (req.body.discountType === 'percentage' && req.body.discountValue > 100) {
      return res.status(400).json({
        success: false,
        message: 'Percentage discount cannot exceed 100%'
      });
    }

    Object.assign(coupon, req.body);
    await coupon.save();

    res.json({
      success: true,
      data: coupon
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/coupons/:id
// @desc    Delete coupon (Tenant Admin)
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Coupon = req.models.Coupon;
    const coupon = await Coupon.findByIdAndDelete(req.params.id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: 'Coupon not found'
      });
    }

    res.json({
      success: true,
      message: 'Coupon deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});


// @route   GET /api/coupons/:id/analytics
// @desc    Get coupon usage analytics (Tenant Admin)
// @access  Private (Admin)
router.get('/:id/analytics', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Coupon = req.models.Coupon;
    const coupon = await Coupon.findById(req.params.id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: 'Coupon not found'
      });
    }

    // Get orders using this coupon from tenant database
    const Order = req.models.Order;
    const orders = await Order.find({
      couponCode: coupon.code
      // NO tenantId - data isolated by database
    })
      .select('total couponDiscount createdAt')
      .sort({ createdAt: -1 });

    const totalOrders = orders.length;
    const totalDiscount = orders.reduce((sum, order) => sum + (order.couponDiscount || 0), 0);
    const totalRevenue = orders.reduce((sum, order) => sum + order.total, 0);

    res.json({
      success: true,
      data: {
        coupon: {
          code: coupon.code,
          name: coupon.name,
          usageCount: coupon.usageCount,
          usageLimit: coupon.usageLimit
        },
        analytics: {
          totalOrders,
          totalDiscount,
          totalRevenue,
          averageDiscount: totalOrders > 0 ? totalDiscount / totalOrders : 0,
          orders: orders.slice(0, 10) // Last 10 orders
        }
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
