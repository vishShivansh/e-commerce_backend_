const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const router = express.Router();

// Apply tenant context, database switching, subscription check, and module access middleware
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus);
router.use(checkModuleAccess('ANALYTICS')); // Check if ANALYTICS module is enabled

// @route   GET /api/analytics/dashboard
// @desc    Get dashboard analytics
// @access  Private (Admin, Tenant Admin)
router.get('/dashboard', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Ensure tenantId is set for tenant_admin users
    if (req.user && req.user.role !== 'superadmin' && !req.tenantId) {
      console.error('[Analytics] ❌ Tenant context missing:', {
        user: req.user?.email,
        role: req.user?.role,
        tenantId: req.tenantId,
        hasModels: !!req.models
      });
      return res.status(403).json({
        success: false,
        message: 'Tenant context is required. Please ensure you are logged in with a valid tenant account.'
      });
    }

    // Check if models are available
    if (!req.models) {
      console.error('[Analytics] ❌ Tenant models not available:', {
        tenantId: req.tenantId,
        user: req.user?.email
      });
      return res.status(500).json({
        success: false,
        message: 'Tenant database connection failed. Please refresh and try again.'
      });
    }

    // Use tenant database models (no tenantId needed - data isolated by database)
    const Product = req.models.Product;
    const Category = req.models.Category;
    const Subcategory = req.models.Subcategory;
    const Banner = req.models.Banner;
    const Blog = req.models.Blog;
    const Order = req.models.Order;

    console.log(`[Analytics] ✅ Fetching dashboard data for tenant: ${req.tenantId || 'N/A'}`);

    const { startDate, endDate } = req.query;
    let dateQuery = {};

    if (startDate || endDate) {
      dateQuery.createdAt = {};
      if (startDate) dateQuery.createdAt.$gte = new Date(startDate);
      if (endDate) dateQuery.createdAt.$lte = new Date(endDate);
    }

    // No tenant query needed - data is isolated by database
    const orderQuery = { ...dateQuery };
    const productQuery = {};
    const categoryQuery = {};
    const bannerQuery = {};
    const blogQuery = {};

    // Get inventory stats
    // Wrap banner queries in try-catch to handle any errors gracefully
    let totalBanners = 0;
    let activeBanners = 0;
    
    try {
      totalBanners = await Banner.countDocuments(bannerQuery);
      activeBanners = await Banner.countDocuments({ ...bannerQuery, isActive: true });
    } catch (bannerError) {
      console.error('[Analytics] Error querying banners:', bannerError.message);
      // Continue with other queries, banners will show as 0
    }

    const [
      totalProducts,
      activeProducts,
      lowStockProducts,
      outOfStockProducts,
      totalCategories,
      activeCategories,
      totalSubcategories,
      totalBlogs,
      publishedBlogs,
      totalOrders,
      totalRevenue,
      pendingOrders,
      completedOrders
    ] = await Promise.all([
      Product.countDocuments(productQuery),
      Product.countDocuments({ ...productQuery, isActive: true }),
      Product.countDocuments({ ...productQuery, stock: { $gt: 0, $lte: 10 }, isActive: true }),
      Product.countDocuments({ ...productQuery, stock: 0, isActive: true }),
      Category.countDocuments(categoryQuery),
      Category.countDocuments({ ...categoryQuery, isActive: true }),
      Subcategory.countDocuments(categoryQuery),
      Blog.countDocuments(blogQuery),
      Blog.countDocuments({ ...blogQuery, isPublished: true }),
      Order.countDocuments(orderQuery),
      Order.aggregate([
        { $match: { ...orderQuery, 'payment.status': 'completed' } },
        { $group: { _id: null, total: { $sum: '$total' } } }
      ]),
      Order.countDocuments({ ...orderQuery, status: 'pending' }),
      Order.countDocuments({ ...orderQuery, status: 'delivered' })
    ]);

    // Get top selling products (data already isolated by database)
    const topProductsMatch = { ...orderQuery, 'payment.status': 'completed' };
    const topProducts = await Order.aggregate([
      { $match: topProductsMatch },
      { $unwind: '$items' },
      { $group: { _id: '$items.product', totalSold: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.quantity', '$items.discountedPrice'] } } } },
      { $sort: { totalSold: -1 } },
      { $limit: 10 },
      { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
      { $unwind: '$product' },
      { $project: { productName: '$product.name', totalSold: 1, revenue: 1 } }
    ]);

    // Get revenue by category (data already isolated by database)
    const revenueByCategory = await Order.aggregate([
      { $match: { ...orderQuery, 'payment.status': 'completed' } },
      { $unwind: '$items' },
      { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'product' } },
      { $unwind: '$product' },
      { $lookup: { from: 'categories', localField: 'product.category', foreignField: '_id', as: 'category' } },
      { $unwind: '$category' },
      { $group: { _id: '$category._id', categoryName: { $first: '$category.name' }, revenue: { $sum: { $multiply: ['$items.quantity', '$items.discountedPrice'] } }, orders: { $addToSet: '$_id' } } },
      { $project: { categoryName: 1, revenue: 1, orderCount: { $size: '$orders' } } },
      { $sort: { revenue: -1 } }
    ]);

    // Get recent orders (data already isolated by database)
    const recentOrders = await Order.find(orderQuery)
      .populate('items.product', 'name images')
      .sort({ createdAt: -1 })
      .limit(5);

    // Get monthly revenue (data already isolated by database)
    const monthlyRevenue = await Order.aggregate([
      { $match: { ...orderQuery, 'payment.status': 'completed' } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 }
    ]);

    // Get inventory value (data already isolated by database)
    const inventoryValue = await Product.aggregate([
      { $match: { ...productQuery, isActive: true } },
      { $group: { _id: null, totalValue: { $sum: { $multiply: ['$stock', '$price'] } } } }
    ]);

    res.json({
      success: true,
      data: {
        inventory: {
          totalProducts,
          activeProducts,
          lowStockProducts,
          outOfStockProducts,
          totalCategories,
          activeCategories,
          totalSubcategories,
          inventoryValue: inventoryValue[0]?.totalValue || 0
        },
        content: {
          totalBanners,
          activeBanners,
          totalBlogs,
          publishedBlogs
        },
        orders: {
          totalOrders,
          pendingOrders,
          completedOrders,
          totalRevenue: totalRevenue[0]?.total || 0
        },
        topProducts,
        revenueByCategory,
        recentOrders,
        monthlyRevenue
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

