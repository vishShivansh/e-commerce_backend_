const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const router = express.Router();

// Apply middleware to all routes
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus);
router.use(checkModuleAccess('PRODUCTS')); // Check if PRODUCTS module is enabled

/**
 * @route   GET /api/product-attributes
 * @desc    Get all product attributes
 * @access  Private (Admin, Tenant Admin)
 */
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const ProductAttribute = req.models.ProductAttribute;
    const { search, type } = req.query;
    const query = {};

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    if (type) {
      query.type = type;
    }

    const attributes = await ProductAttribute.find(query)
      .sort({ displayOrder: 1, createdAt: -1 });

    res.json({
      success: true,
      count: attributes.length,
      data: attributes
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/product-attributes/:id
 * @desc    Get single product attribute
 * @access  Private (Admin, Tenant Admin)
 */
router.get('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const ProductAttribute = req.models.ProductAttribute;
    const attribute = await ProductAttribute.findById(req.params.id);

    if (!attribute) {
      return res.status(404).json({
        success: false,
        message: 'Product attribute not found'
      });
    }

    res.json({
      success: true,
      data: attribute
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/product-attributes
 * @desc    Create product attribute
 * @access  Private (Admin, Tenant Admin)
 */
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const ProductAttribute = req.models.ProductAttribute;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;

    const attribute = await ProductAttribute.create(req.body);

    res.status(201).json({
      success: true,
      data: attribute
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/product-attributes/:id
 * @desc    Update product attribute
 * @access  Private (Admin, Tenant Admin)
 */
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const ProductAttribute = req.models.ProductAttribute;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;

    const attribute = await ProductAttribute.findById(req.params.id);

    if (!attribute) {
      return res.status(404).json({
        success: false,
        message: 'Product attribute not found'
      });
    }

    Object.assign(attribute, req.body);
    await attribute.save();

    res.json({
      success: true,
      data: attribute
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

/**
 * @route   DELETE /api/product-attributes/:id
 * @desc    Delete product attribute
 * @access  Private (Admin, Tenant Admin)
 */
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const ProductAttribute = req.models.ProductAttribute;
    const attribute = await ProductAttribute.findByIdAndDelete(req.params.id);

    if (!attribute) {
      return res.status(404).json({
        success: false,
        message: 'Product attribute not found'
      });
    }

    res.json({
      success: true,
      message: 'Product attribute deleted successfully'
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
