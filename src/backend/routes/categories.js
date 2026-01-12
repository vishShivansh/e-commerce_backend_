const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');

const router = express.Router();

// Apply tenant context, database switching, subscription check, and module access middleware to all routes
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
router.use(checkModuleAccess('CATEGORIES')); // Check if CATEGORIES module is enabled

// @route   GET /api/categories
// @desc    Get all categories
// @access  Private
router.get('/', async (req, res) => {
  try {
    const Category = req.models.Category;
    const categories = await Category.find({})
      .populate({
        path: 'subcategories',
        select: 'name description image isActive',
        populate: {
          path: 'subcategories',
          select: 'name description image isActive'
        }
      })
      .sort({ createdAt: -1 });
    
    // Process images with pre-signed URLs
    const { getPreSignedURLFromURL } = require('../config/s3');
    const processedCategories = await Promise.all(
      categories.map(async (category) => {
        const categoryObj = category.toObject();
        
        // Process category image
        if (categoryObj.image) {
          try {
            categoryObj.image = await getPreSignedURLFromURL(categoryObj.image, 86400);
          } catch (error) {
            console.error('Error processing category image:', error);
          }
        }
        
        // Process subcategory images
        if (categoryObj.subcategories && categoryObj.subcategories.length > 0) {
          categoryObj.subcategories = await Promise.all(
            categoryObj.subcategories.map(async (subcat) => {
              if (subcat.image) {
                try {
                  subcat.image = await getPreSignedURLFromURL(subcat.image, 86400);
                } catch (error) {
                  console.error('Error processing subcategory image:', error);
                }
              }
              
              // Process nested subcategory images
              if (subcat.subcategories && subcat.subcategories.length > 0) {
                subcat.subcategories = await Promise.all(
                  subcat.subcategories.map(async (nestedSubcat) => {
                    if (nestedSubcat.image) {
                      try {
                        nestedSubcat.image = await getPreSignedURLFromURL(nestedSubcat.image, 86400);
                      } catch (error) {
                        console.error('Error processing nested subcategory image:', error);
                      }
                    }
                    return nestedSubcat;
                  })
                );
              }
              
              return subcat;
            })
          );
        }
        
        return categoryObj;
      })
    );
    
    res.json({
      success: true,
      count: processedCategories.length,
      data: processedCategories
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/categories/:id
// @desc    Get single category
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const Category = req.models.Category;
    const category = await Category.findById(req.params.id)
      .populate({
        path: 'subcategories',
        select: 'name description image isActive',
        populate: {
          path: 'subcategories',
          select: 'name description image isActive'
        }
      });
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Process image with pre-signed URL
    const { getPreSignedURLFromURL } = require('../config/s3');
    const categoryObj = category.toObject();
    
    if (categoryObj.image) {
      try {
        categoryObj.image = await getPreSignedURLFromURL(categoryObj.image, 86400);
      } catch (error) {
        console.error('Error processing category image:', error);
      }
    }
    
    // Process subcategory images
    if (categoryObj.subcategories && categoryObj.subcategories.length > 0) {
      categoryObj.subcategories = await Promise.all(
        categoryObj.subcategories.map(async (subcat) => {
          if (subcat.image) {
            try {
              subcat.image = await getPreSignedURLFromURL(subcat.image, 86400);
            } catch (error) {
              console.error('Error processing subcategory image:', error);
            }
          }
          
          // Process nested subcategory images
          if (subcat.subcategories && subcat.subcategories.length > 0) {
            subcat.subcategories = await Promise.all(
              subcat.subcategories.map(async (nestedSubcat) => {
                if (nestedSubcat.image) {
                  try {
                    nestedSubcat.image = await getPreSignedURLFromURL(nestedSubcat.image, 86400);
                  } catch (error) {
                    console.error('Error processing nested subcategory image:', error);
                  }
                }
                return nestedSubcat;
              })
            );
          }
          
          return subcat;
        })
      );
    }

    res.json({
      success: true,
      data: categoryObj
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/categories
// @desc    Create new category
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // CRITICAL: Verify tenant database is switched
    if (!req.models || !req.models.Category) {
      console.error('❌ [Category Creation] Tenant database not switched! req.models.Category is missing');
      console.error('❌ [Category Creation] This means switchToTenantDatabase middleware did not run or failed');
      return res.status(500).json({
        success: false,
        message: 'Tenant database not available. Cannot create category.'
      });
    }
    
    if (!req.tenantConnection) {
      console.error('❌ [Category Creation] Tenant connection not available!');
      return res.status(500).json({
        success: false,
        message: 'Tenant database connection not available'
      });
    }
    
    const Category = req.models.Category;
    const dbName = req.tenantConnection.name;
    
    // Verify the model is bound to tenant connection, not main connection
    const modelDbName = Category.db?.databaseName || Category.db?.name || 'unknown';
    if (modelDbName !== dbName) {
      console.error(`❌ [Category Creation] Model database mismatch! Expected: ${dbName}, Got: ${modelDbName}`);
      return res.status(500).json({
        success: false,
        message: 'Category model is not bound to tenant database'
      });
    }
    
    console.log(`📊 [Category Creation] Using tenant database: ${dbName}`);
    console.log(`📊 [Category Creation] Category model database: ${modelDbName}`);
    console.log(`📊 [Category Creation] Model connection readyState: ${Category.db?.readyState || 'unknown'}`);
    
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    console.log('Creating category with data:', {
      name: req.body.name,
      hasImage: !!req.body.image,
      image: req.body.image ? req.body.image.substring(0, 50) + '...' : 'none',
      database: dbName
    });
    
    const category = await Category.create(req.body);
    
    // Verify it was saved to the correct database
    const savedDbName = category.db?.databaseName || category.db?.name || 'unknown';
    console.log(`✅ [Category Creation] Category created successfully`);
    console.log(`   - Category ID: ${category._id}`);
    console.log(`   - Category Name: ${category.name}`);
    console.log(`   - Saved to database: ${savedDbName}`);
    console.log(`   - Expected database: ${dbName}`);
    
    if (savedDbName !== dbName && savedDbName !== 'unknown') {
      console.error(`❌ [Category Creation] WARNING: Category saved to wrong database!`);
    }
    
    console.log('Category created:', {
      id: category._id,
      name: category.name,
      image: category.image ? category.image.substring(0, 50) + '...' : 'none'
    });
    
    // Process image with pre-signed URL for response
    const { getPreSignedURLFromURL } = require('../config/s3');
    const categoryObj = category.toObject();
    if (categoryObj.image) {
      try {
        categoryObj.image = await getPreSignedURLFromURL(categoryObj.image, 86400);
      } catch (error) {
        console.error('Error processing category image:', error);
      }
    }
    
    res.status(201).json({
      success: true,
      data: categoryObj
    });
  } catch (error) {
    console.error('Category creation error:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Category name already exists'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/categories/:id
// @desc    Update category
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Category = req.models.Category;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    console.log('Updating category:', {
      id: req.params.id,
      name: req.body.name,
      hasImage: !!req.body.image,
      image: req.body.image ? req.body.image.substring(0, 50) + '...' : 'none'
    });
    
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    console.log('Category updated:', {
      id: category._id,
      name: category.name,
      image: category.image ? category.image.substring(0, 50) + '...' : 'none'
    });

    // Process image with pre-signed URL for response
    const { getPreSignedURLFromURL } = require('../config/s3');
    const categoryObj = category.toObject();
    if (categoryObj.image) {
      try {
        categoryObj.image = await getPreSignedURLFromURL(categoryObj.image, 86400);
      } catch (error) {
        console.error('Error processing category image:', error);
      }
    }

    res.json({
      success: true,
      data: categoryObj
    });
  } catch (error) {
    console.error('Category update error:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Category name already exists'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/categories/:id
// @desc    Delete category
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Category = req.models.Category;
    const Product = req.models.Product;
    
    // Check if category exists
    const category = await Category.findById(req.params.id);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Check if any products are using this category
    const productsUsingCategory = await Product.countDocuments({ category: req.params.id });
    
    if (productsUsingCategory > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete category. ${productsUsingCategory} product(s) are linked to this category. Please remove or reassign products before deleting.`
      });
    }

    // Delete the category
    await Category.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Category deleted successfully'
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

