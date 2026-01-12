const express = require('express');
const multer = require('multer');
const multerS3 = require('multer-s3');
const { protect, authorize } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimiter');
const { setTenantContext } = require('../middleware/tenant');
const { s3, isS3Configured, getBucketName, getTenantS3Prefix } = require('../config/s3');
const { getCategoryFolderPath, getSubcategoryFolderPath, getProductFolderPath, getBlogFolderPath, getWorkshopFolderPath } = require('../utils/folderHelper');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const Product = require('../models/Product');

const router = express.Router();

// Check if S3 is configured
if (!isS3Configured()) {
  console.warn('⚠️  S3 is not configured. Upload routes will not work properly.');
}

// Helper function to determine folder path from query params or body
const getFolderPathFromRequest = async (req) => {
  // Try query params first (available before multer processes)
  const uploadType = req.query.uploadType || req.body?.uploadType;
  const categoryId = req.query.categoryId || req.body?.categoryId;
  const subcategoryId = req.query.subcategoryId || req.body?.subcategoryId;
  const productId = req.query.productId || req.body?.productId;
  const categoryName = req.query.categoryName || req.body?.categoryName;
  const subcategoryName = req.query.subcategoryName || req.body?.subcategoryName;
  const productName = req.query.productName || req.body?.productName;
  const parentSubcategoryName = req.query.parentSubcategoryName || req.body?.parentSubcategoryName;
  const blogCategory = req.query.blogCategory || req.body?.blogCategory;
  
  if (uploadType === 'seo') {
    // SEO images go to a dedicated folder
    return 'seo';
  }
  
  if (uploadType === 'category') {
    if (categoryId) {
      try {
        const category = await Category.findById(categoryId).select('name');
        if (category && category.name) {
          return getCategoryFolderPath(category.name);
        }
      } catch (error) {
        console.error('Error fetching category for folder path:', error);
      }
    }
    if (categoryName) {
      return getCategoryFolderPath(categoryName);
    }
    // If no category name/id provided, use default folder
    console.warn('Category upload: No category name or ID provided, using default folder');
    return 'categories/uncategorized';
  }
  
  if (uploadType === 'subcategory') {
    if (subcategoryId) {
      try {
        const subcategory = await Subcategory.findById(subcategoryId)
          .populate('category', 'name')
          .populate('parentSubcategory', 'name')
          .select('name category parentSubcategory');
        if (subcategory && subcategory.category && subcategory.category.name) {
          const parentName = subcategory.parentSubcategory?.name || null;
          return getSubcategoryFolderPath(
            subcategory.category.name,
            subcategory.name,
            parentName
          );
        }
      } catch (error) {
        console.error('Error fetching subcategory for folder path:', error);
      }
    }
    if (categoryName && subcategoryName) {
      return getSubcategoryFolderPath(
        categoryName,
        subcategoryName,
        parentSubcategoryName || null
      );
    }
    // If required info not provided, use default folder
    console.warn('Subcategory upload: Missing category or subcategory name, using default folder');
    return 'categories/uncategorized/subcategories';
  }
  
  if (uploadType === 'product') {
    if (productId) {
      const product = await Product.findById(productId)
        .populate('category', 'name')
        .populate('subcategory', 'name')
        .select('name category subcategory');
      if (product && product.category && product.subcategory) {
        return getProductFolderPath(
          product.category.name,
          product.subcategory.name,
          product.name
        );
      }
    } else if (categoryName && subcategoryName && productName) {
      return getProductFolderPath(
        categoryName,
        subcategoryName,
        productName
      );
    }
  }
  
  if (uploadType === 'blog') {
    return getBlogFolderPath(blogCategory || null);
  }
  
  if (uploadType === 'workshop') {
    return getWorkshopFolderPath();
  }
  
  if (uploadType === 'settings') {
    return 'settings';
  }
  
  return 'uploads'; // Default fallback
};

// Helper function to create multer storage with dynamic folder path and tenant prefix
const createMulterStorage = () => {
  return multerS3({
    s3: s3,
    bucket: getBucketName(),
    key: async function (req, file, cb) {
      try {
        // Get folder path from query params or body
        const folderPath = await getFolderPathFromRequest(req);
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const fileName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '-'); // Sanitize filename
        
        // Add tenant prefix if tenant context is available
        let fullPath;
        if (req.tenant || req.tenantId) {
          try {
            const tenantPrefix = getTenantS3Prefix(req.tenant || req.tenantId);
            fullPath = `${tenantPrefix}/${folderPath}/${uniqueSuffix}-${fileName}`;
            console.log(`✅ [S3 Upload] Using tenant-prefixed path - Tenant: ${tenantPrefix}, Path: ${fullPath}`);
          } catch (prefixError) {
            console.warn('[S3 Upload] Error getting tenant prefix, using default path:', prefixError.message);
            fullPath = `${folderPath}/${uniqueSuffix}-${fileName}`;
          }
        } else {
          console.warn('[S3 Upload] No tenant context found, using default path (not recommended for multi-tenant setup)');
          fullPath = `${folderPath}/${uniqueSuffix}-${fileName}`;
        }
        
        cb(null, fullPath);
      } catch (error) {
        console.error('Error determining folder path:', error);
        // Fallback - try to include tenant prefix even in fallback
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        let fallbackPath = `uploads/${uniqueSuffix}-${file.originalname}`;
        if (req.tenant || req.tenantId) {
          try {
            const tenantPrefix = getTenantS3Prefix(req.tenant || req.tenantId);
            fallbackPath = `${tenantPrefix}/${fallbackPath}`;
          } catch (prefixError) {
            // Use default path if prefix fails
          }
        }
        cb(null, fallbackPath);
      }
    },
    contentType: multerS3.AUTO_CONTENT_TYPE
  });
};

// Configure multer for S3 (only if S3 is configured)
let upload, uploadMultiple;
if (isS3Configured() && s3) {
  upload = multer({
    storage: createMulterStorage(),
    limits: {
      fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: function (req, file, cb) {
      // Allowed MIME types
      const allowedMimeTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'image/webp'
      ];
      
      // Allowed file extensions
      const allowedExtensions = /\.(jpeg|jpg|png|gif|webp)$/i;
      
      // Check MIME type
      const isValidMimeType = allowedMimeTypes.includes(file.mimetype);
      
      // Check file extension
      const isValidExtension = allowedExtensions.test(file.originalname);
      
      // Additional security: Check file signature (magic numbers) would require reading file buffer
      // For now, we rely on MIME type and extension
      
      if (isValidMimeType && isValidExtension) {
        return cb(null, true);
      } else {
        cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, webp)!'));
      }
    }
  });
  
  uploadMultiple = multer({
    storage: createMulterStorage(),
    limits: {
      fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: function (req, file, cb) {
      // Allowed MIME types
      const allowedMimeTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'image/webp'
      ];
      
      // Allowed file extensions
      const allowedExtensions = /\.(jpeg|jpg|png|gif|webp)$/i;
      
      // Check MIME type
      const isValidMimeType = allowedMimeTypes.includes(file.mimetype);
      
      // Check file extension
      const isValidExtension = allowedExtensions.test(file.originalname);
      
      // Additional security: Check file signature (magic numbers) would require reading file buffer
      // For now, we rely on MIME type and extension
      
      if (isValidMimeType && isValidExtension) {
        return cb(null, true);
      } else {
        cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, webp)!'));
      }
    }
  });
} else {
  // Fallback multer configuration (won't be used due to middleware check)
  upload = multer({
    limits: {
      fileSize: 5 * 1024 * 1024
    }
  });
  uploadMultiple = multer({
    limits: {
      fileSize: 5 * 1024 * 1024
    }
  });
}

// @route   POST /api/upload
// @desc    Upload single image
// @access  Private (Admin, Tenant Admin)
router.post('/', uploadLimiter, protect, setTenantContext, authorize('admin', 'tenant_admin'), (req, res, next) => {
  if (!isS3Configured()) {
    return res.status(503).json({
      success: false,
      message: 'S3 storage is not configured. Please check your .env file and ensure AWS credentials are set.'
    });
  }
  next();
}, upload.single('image'), (err, req, res, next) => {
  // Handle multer errors (file size, file type, etc.)
  if (err) {
    console.error('Multer upload error:', err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'File size too large. Maximum size is 5MB.'
      });
    }
    if (err.message === 'Only image files are allowed!') {
      return res.status(400).json({
        success: false,
        message: 'Only image files are allowed (jpeg, jpg, png, gif, webp).'
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Upload failed'
    });
  }
  next();
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload an image'
      });
    }

    if (!req.file.location) {
      console.error('Upload error: File location not available', {
        file: req.file,
        uploadType: req.query.uploadType
      });
      return res.status(500).json({
        success: false,
        message: 'File upload incomplete - location not available'
      });
    }

    // Store base URL (without pre-signed parameters) in database
    // Pre-signed URLs will be generated when fetching products
    const baseUrl = req.file.location.split('?')[0].split('&')[0]; // Remove any query parameters

    console.log('Upload successful:', {
      uploadType: req.query.uploadType,
      key: req.file.key,
      location: baseUrl,
      size: req.file.size
    });

    res.json({
      success: true,
      data: {
        url: baseUrl, // Store base URL, not pre-signed URL
        baseS3Url: baseUrl, // Alias for consistency
        key: req.file.key,
        size: req.file.size,
        bucket: req.file.bucket
      }
    });
  } catch (error) {
    console.error('Upload processing error:', error);
    res.status(500).json({
      success: false,
      message: 'Upload failed',
      error: error.message || 'Unknown error occurred'
    });
  }
});

// @route   POST /api/upload/multiple
// @desc    Upload multiple images
// @access  Private (Admin, Tenant Admin)
router.post('/multiple', uploadLimiter, protect, setTenantContext, authorize('admin', 'tenant_admin'), (req, res, next) => {
  if (!isS3Configured()) {
    return res.status(503).json({
      success: false,
      message: 'S3 storage is not configured. Please check your .env file and ensure AWS credentials are set.'
    });
  }
  next();
}, uploadMultiple.array('images', 10), (err, req, res, next) => {
  // Handle multer errors (file size, file type, etc.)
  if (err) {
    console.error('Multer upload error:', err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'File size too large. Maximum size is 5MB.'
      });
    }
    if (err.message === 'Only image files are allowed!') {
      return res.status(400).json({
        success: false,
        message: 'Only image files are allowed (jpeg, jpg, png, gif, webp).'
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Upload failed'
    });
  }
  next();
}, async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please upload at least one image'
      });
    }

    // Store base URLs (without pre-signed parameters) in database
    // Pre-signed URLs will be generated when fetching products
    const files = req.files.map((file) => {
      if (!file.location) {
        throw new Error(`File upload incomplete for ${file.originalname}`);
      }
      const baseUrl = file.location.split('?')[0].split('&')[0]; // Remove any query parameters
      return {
        url: baseUrl, // Store base URL, not pre-signed URL
        baseS3Url: baseUrl, // Alias for consistency
        key: file.key,
        size: file.size,
        bucket: file.bucket
      };
    });

    res.json({
      success: true,
      count: files.length,
      data: files
    });
  } catch (error) {
    console.error('Upload processing error:', error);
    res.status(500).json({
      success: false,
      message: 'Upload failed',
      error: error.message || 'Unknown error occurred'
    });
  }
});

// @route   DELETE /api/upload/:key
// @desc    Delete image from S3
// @access  Private (Admin, Tenant Admin)
router.delete('/:key', protect, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    if (!isS3Configured()) {
      return res.status(503).json({
        success: false,
        message: 'S3 storage is not configured. Please check your .env file and ensure AWS credentials are set.'
      });
    }

    if (!s3) {
      return res.status(503).json({
        success: false,
        message: 'S3 client is not initialized'
      });
    }

    const { deleteFromS3 } = require('../config/s3');
    await deleteFromS3(req.params.key);

    res.json({
      success: true,
      message: 'Image deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Delete failed',
      error: error.message
    });
  }
});

module.exports = router;

