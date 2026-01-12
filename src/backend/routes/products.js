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
router.use(checkModuleAccess('PRODUCTS')); // Check if PRODUCTS module is enabled

// Helper function to generate pre-signed URLs for product images
const processProductImages = async (product) => {
  if (!product) {
    console.warn('[processProductImages] Product is null or undefined');
    return product;
  }

  // Ensure images is always an array (even if empty)
  if (!product.images || !Array.isArray(product.images)) {
    console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} has no images array. Setting to empty array.`);
    const productObj = product.toObject ? product.toObject() : { ...product };
    productObj.images = [];
    return productObj;
  }

  // Filter out null, undefined, and empty string values before processing
  const validImages = product.images.filter(img => img && typeof img === 'string' && img.trim().length > 0);
  
  if (validImages.length === 0) {
    console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} has no valid image URLs. Original images:`, product.images);
    const productObj = product.toObject ? product.toObject() : { ...product };
    productObj.images = [];
    return productObj;
  }

  try {
    // Generate pre-signed URLs for all valid images
    const processedImages = await Promise.all(
      validImages.map(async (imageUrl) => {
        if (!imageUrl || typeof imageUrl !== 'string') {
          console.warn(`[processProductImages] Invalid image URL for product ${product._id || product.name || 'unknown'}:`, imageUrl);
          return null;
        }
        
        try {
          const preSignedUrl = await getPreSignedURLFromURL(imageUrl, 86400); // 24 hour expiry for admin
          
          // Log for debugging
          if (process.env.NODE_ENV === 'development' || process.env.LOG_IMAGES === 'true') {
            console.log(`[processProductImages] Generated presigned URL for product ${product._id || product.name || 'unknown'}:`, {
              original: imageUrl.substring(0, 100),
              presigned: preSignedUrl ? preSignedUrl.substring(0, 100) : 'null',
              isPresigned: preSignedUrl && preSignedUrl.includes('X-Amz-Algorithm')
            });
          }
          
          if (!preSignedUrl) {
            console.warn(`[processProductImages] getPreSignedURLFromURL returned null for:`, imageUrl);
            return imageUrl; // Return original URL as fallback
          }
          
          return preSignedUrl;
        } catch (error) {
          console.error(`[processProductImages] Error generating pre-signed URL for product ${product._id || product.name || 'unknown'}:`, error.message, 'URL:', imageUrl);
          return imageUrl; // Return original URL if pre-signed URL generation fails
        }
      })
    );

    // Filter out any null values that might have been returned
    const finalImages = processedImages.filter(img => img !== null && img !== undefined);

    // Create a new product object with processed images
    const productObj = product.toObject ? product.toObject() : { ...product };
    productObj.images = finalImages;
    
    if (finalImages.length === 0) {
      console.warn(`[processProductImages] Product ${product._id || product.name || 'unknown'} ended up with no valid images after processing`);
    }
    
    return productObj;
  } catch (error) {
    console.error(`[processProductImages] Error processing product images for product ${product._id || product.name || 'unknown'}:`, error);
    const productObj = product.toObject ? product.toObject() : { ...product };
    productObj.images = product.images || []; // Ensure images is always an array
    return productObj;
  }
};

// @route   GET /api/products
// @desc    Get all products
// @access  Private
router.get('/', async (req, res) => {
  try {
    const { category, search } = req.query;
    const { getPaginationParams, createPaginationResponse } = require('../utils/pagination');
    const { page, limit, skip } = getPaginationParams(req.query);
    
    // Use tenant Product model (no tenantId needed - data is isolated by database)
    const Product = req.models.Product;
    let query = {};

    if (category) {
      query.category = category;
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    // Get total count for pagination
    const total = await Product.countDocuments(query);

    // Get paginated products
    const products = await Product.find(query)
      .populate('category', 'name')
      .populate('subcategory', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Generate pre-signed URLs for all product images
    const processedProducts = await Promise.all(
      products.map(product => processProductImages(product))
    );

    res.json(createPaginationResponse(processedProducts, page, limit, total));
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   GET /api/products/:id
// @desc    Get single product
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const Product = req.models.Product;
    const product = await Product.findById(req.params.id)
      .populate('category', 'name')
      .populate('subcategory', 'name');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Generate pre-signed URLs for product images
    const processedProduct = await processProductImages(product);

    res.json({
      success: true,
      data: processedProduct
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/products
// @desc    Create new product
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Product = req.models.Product;
    console.log('[POST /api/products] Request body:', JSON.stringify(req.body, null, 2));
    console.log('[POST /api/products] User:', req.user?.email, req.user?.role);
    
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    // Calculate discounted price
    const { price, discount } = req.body;
    if (price && discount) {
      req.body.discountedPrice = price - (price * discount / 100);
    } else if (price) {
      req.body.discountedPrice = price;
    }
    
    // Validate required fields
    if (!req.body.name) {
      return res.status(400).json({
        success: false,
        message: 'Product name is required'
      });
    }
    if (!req.body.price) {
      return res.status(400).json({
        success: false,
        message: 'Product price is required'
      });
    }
    if (!req.body.category) {
      return res.status(400).json({
        success: false,
        message: 'Product category is required'
      });
    }
    
    const product = await Product.create(req.body);
    await product.populate('category', 'name');
    await product.populate('subcategory', 'name');
    
    // Generate pre-signed URLs for product images
    const processedProduct = await processProductImages(product);
    
    res.status(201).json({
      success: true,
      data: processedProduct
    });
  } catch (error) {
    console.error('[POST /api/products] Error:', error);
    console.error('[POST /api/products] Error stack:', error.stack);
    
    // Handle Mongoose validation errors
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: errors,
        error: error.message
      });
    }
    
    // Handle duplicate key errors
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Duplicate entry',
        error: error.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// @route   PUT /api/products/:id
// @desc    Update product
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Product = req.models.Product;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    // Calculate discounted price
    const { price, discount } = req.body;
    if (price && discount) {
      req.body.discountedPrice = price - (price * discount / 100);
    } else if (price && req.body.discount === 0) {
      req.body.discountedPrice = price;
    }
    
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    )
    .populate('category', 'name')
    .populate('subcategory', 'name');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Generate pre-signed URLs for product images
    const processedProduct = await processProductImages(product);

    res.json({
      success: true,
      data: processedProduct
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/products/:id
// @desc    Delete product
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Product = req.models.Product;
    const product = await Product.findByIdAndDelete(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// Bulk Import/Export Routes
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const {
  exportProductsToCSV,
  exportProductsToExcel,
  importProductsFromCSV,
  importProductsFromExcel,
  generateImportTemplate
} = require('../services/productImportExportService');

// Configure multer for file uploads
const upload = multer({
  dest: 'uploads/',
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.csv', '.xlsx', '.xls'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV and Excel files are allowed'));
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

/**
 * @route   GET /api/products/export/csv
 * @desc    Export products to CSV
 * @access  Private (Admin, Tenant Admin)
 */
router.get('/export/csv', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const filePath = path.join(__dirname, '../../uploads', `products_export_${Date.now()}.csv`);
    
    // Ensure uploads directory exists
    const uploadsDir = path.dirname(filePath);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const result = await exportProductsToCSV(req.tenantId, filePath);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.download(filePath, `products_export_${Date.now()}.csv`, (err) => {
      if (err) {
        console.error('Error downloading file:', err);
      }
      // Clean up file after download
      setTimeout(() => {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }, 5000);
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to export products',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/products/export/excel
 * @desc    Export products to Excel
 * @access  Private (Admin, Tenant Admin)
 */
router.get('/export/excel', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const filePath = path.join(__dirname, '../../uploads', `products_export_${Date.now()}.xlsx`);
    
    // Ensure uploads directory exists
    const uploadsDir = path.dirname(filePath);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const result = await exportProductsToExcel(req.tenantId, filePath);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.download(filePath, `products_export_${Date.now()}.xlsx`, (err) => {
      if (err) {
        console.error('Error downloading file:', err);
      }
      // Clean up file after download
      setTimeout(() => {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }, 5000);
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to export products',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/products/import
 * @desc    Import products from CSV or Excel
 * @access  Private (Admin, Tenant Admin)
 */
router.post('/import', authorize('admin', 'tenant_admin'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }

    const filePath = req.file.path;
    const ext = path.extname(req.file.originalname).toLowerCase();
    let result;

    if (ext === '.csv') {
      result = await importProductsFromCSV(req.tenantId, filePath);
    } else if (['.xlsx', '.xls'].includes(ext)) {
      result = await importProductsFromExcel(req.tenantId, filePath);
    } else {
      // Clean up file
      fs.unlinkSync(filePath);
      return res.status(400).json({
        success: false,
        message: 'Unsupported file format. Please upload CSV or Excel file.'
      });
    }

    // Clean up uploaded file
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({
      success: result.success !== false,
      message: `Imported ${result.imported} products. ${result.failed} failed.`,
      data: result
    });
  } catch (error) {
    // Clean up file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({
      success: false,
      message: 'Failed to import products',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/products/import/template
 * @desc    Download import template CSV
 * @access  Private (Admin, Tenant Admin)
 */
router.get('/import/template', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const filePath = path.join(__dirname, '../../uploads', `import_template_${Date.now()}.csv`);
    
    // Ensure uploads directory exists
    const uploadsDir = path.dirname(filePath);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const result = await generateImportTemplate(filePath);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.download(filePath, 'product_import_template.csv', (err) => {
      if (err) {
        console.error('Error downloading template:', err);
      }
      // Clean up file after download
      setTimeout(() => {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }, 5000);
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to generate template',
      error: error.message
    });
  }
});

module.exports = router;

