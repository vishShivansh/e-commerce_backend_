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
router.use(checkModuleAccess('BLOGS')); // Check if BLOGS module is enabled

// Helper function to process blog image with pre-signed URL
const processBlogImage = async (blog) => {
  if (!blog || !blog.image) {
    return blog;
  }

  try {
    const preSignedUrl = await getPreSignedURLFromURL(blog.image, 86400); // 24 hour expiry
    const blogObj = blog.toObject ? blog.toObject() : blog;
    blogObj.image = preSignedUrl;
    return blogObj;
  } catch (error) {
    console.error('Error processing blog image:', error);
    return blog;
  }
};

// @route   GET /api/blogs
// @desc    Get all blogs (Admin)
// @access  Private (Admin)
router.get('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Blog = req.models.Blog;
    const { page = 1, limit = 10, search, category, isPublished } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { content: { $regex: search, $options: 'i' } }
      ];
    }

    if (category) {
      query.category = category;
    }

    if (isPublished !== undefined) {
      query.isPublished = isPublished === 'true';
    }

    const blogs = await Blog.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const count = await Blog.countDocuments(query);

    // Generate pre-signed URLs for blog images in admin panel
    const processedBlogs = await Promise.all(
      blogs.map(blog => processBlogImage(blog))
    );

    res.json({
      success: true,
      data: processedBlogs,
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

// @route   GET /api/blogs/:id
// @desc    Get single blog (Admin)
// @access  Private (Admin)
router.get('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Blog = req.models.Blog;
    const blog = await Blog.findOne({ _id: req.params.id });

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: 'Blog not found'
      });
    }

    // Generate pre-signed URL for blog image
    const processedBlog = await processBlogImage(blog);

    res.json({
      success: true,
      data: processedBlog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/blogs
// @desc    Create new blog
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Blog = req.models.Blog;
    // Remove tenantId from body if present (tenant DB models don't have tenantId)
    const { tenantId, ...blogData } = req.body;
    const blog = await Blog.create(blogData);
    res.status(201).json({
      success: true,
      data: blog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/blogs/:id
// @desc    Update blog
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Blog = req.models.Blog;
    // Remove tenantId from body if present
    const { tenantId, ...updateData } = req.body;
    const blog = await Blog.findOneAndUpdate(
      { _id: req.params.id },
      updateData,
      {
        new: true,
        runValidators: true
      }
    );

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: 'Blog not found'
      });
    }

    res.json({
      success: true,
      data: blog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/blogs/:id
// @desc    Delete blog
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Blog = req.models.Blog;
    const blog = await Blog.findOneAndDelete({ _id: req.params.id });

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: 'Blog not found'
      });
    }

    res.json({
      success: true,
      message: 'Blog deleted successfully'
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

