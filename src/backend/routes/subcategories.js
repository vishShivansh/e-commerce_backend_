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

// @route   GET /api/subcategories
// @desc    Get all subcategories
// @access  Private
router.get('/', async (req, res) => {
  try {
    const Subcategory = req.models.Subcategory;
    const { category, parentSubcategory } = req.query;
    let query = {}; // No tenantId needed - data is isolated by database
    
    if (category) {
      query.category = category;
    }
    
    if (parentSubcategory) {
      query.parentSubcategory = parentSubcategory;
    }
    // If no parentSubcategory filter, return all subcategories (including nested)
    
    const subcategories = await Subcategory.find(query)
      .populate('category', 'name')
      .populate('parentSubcategory', 'name')
      .populate({
        path: 'subcategories',
        select: 'name description image isActive'
      })
      .sort({ createdAt: -1 });
    
    // Process images with pre-signed URLs
    const { getPreSignedURLFromURL } = require('../config/s3');
    const processedSubcategories = await Promise.all(
      subcategories.map(async (subcat) => {
        const subcatObj = subcat.toObject();
        
        // Process subcategory image
        if (subcatObj.image) {
          try {
            subcatObj.image = await getPreSignedURLFromURL(subcatObj.image, 86400);
          } catch (error) {
            console.error('Error processing subcategory image:', error);
          }
        }
        
        // Process nested subcategory images
        if (subcatObj.subcategories && subcatObj.subcategories.length > 0) {
          subcatObj.subcategories = await Promise.all(
            subcatObj.subcategories.map(async (nestedSubcat) => {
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
        
        return subcatObj;
      })
    );
    
    res.json({
      success: true,
      count: processedSubcategories.length,
      data: processedSubcategories
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/subcategories/:id
// @desc    Get single subcategory
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const Subcategory = req.models.Subcategory;
    const subcategory = await Subcategory.findById(req.params.id)
      .populate('category', 'name')
      .populate('parentSubcategory', 'name')
      .populate({
        path: 'subcategories',
        select: 'name description image isActive'
      });
    
    if (!subcategory) {
      return res.status(404).json({
        success: false,
        message: 'Subcategory not found'
      });
    }

    // Process image with pre-signed URL
    const { getPreSignedURLFromURL } = require('../config/s3');
    const subcatObj = subcategory.toObject();
    if (subcatObj.image) {
      try {
        subcatObj.image = await getPreSignedURLFromURL(subcatObj.image, 86400);
      } catch (error) {
        console.error('Error processing subcategory image:', error);
      }
    }
    
    // Process nested subcategory images
    if (subcatObj.subcategories && subcatObj.subcategories.length > 0) {
      subcatObj.subcategories = await Promise.all(
        subcatObj.subcategories.map(async (nestedSubcat) => {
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

    res.json({
      success: true,
      data: subcatObj
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/subcategories
// @desc    Create new subcategory
// @access  Private (Admin)
router.post('/', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Subcategory = req.models.Subcategory;
    const Category = req.models.Category;
    
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    console.log('Creating subcategory with data:', {
      name: req.body.name,
      category: req.body.category,
      hasImage: !!req.body.image,
      image: req.body.image ? req.body.image.substring(0, 50) + '...' : 'none',
      database: req.tenantConnection?.name || 'unknown'
    });
    
    // Clean up the request body - convert empty string to null/undefined
    const cleanBody = { ...req.body };
    if (cleanBody.parentSubcategory === '' || cleanBody.parentSubcategory === null) {
      cleanBody.parentSubcategory = undefined;
    }
    // Don't remove image if it's provided - keep it even if empty string
    // Only remove if explicitly undefined
    if (cleanBody.image === null) {
      cleanBody.image = undefined;
    }
    
    // Validate required fields
    if (!cleanBody.name || !cleanBody.category) {
      return res.status(400).json({
        success: false,
        message: 'Name and category are required'
      });
    }
    
    const subcategory = await Subcategory.create(cleanBody);
    
    console.log('Subcategory created:', {
      id: subcategory._id,
      name: subcategory.name,
      image: subcategory.image ? subcategory.image.substring(0, 50) + '...' : 'none',
      database: req.tenantConnection?.name || 'unknown'
    });
    
    // Add subcategory to parent category (if it's a top-level subcategory)
    if (subcategory.category && !subcategory.parentSubcategory) {
      await Category.findByIdAndUpdate(
        subcategory.category,
        { $addToSet: { subcategories: subcategory._id } }
      );
    }
    
    // Add to parent subcategory if it's a nested subcategory
    if (subcategory.parentSubcategory) {
      await Subcategory.findByIdAndUpdate(
        subcategory.parentSubcategory,
        { $addToSet: { subcategories: subcategory._id } }
      );
    }
    
    await subcategory.populate('category', 'name');
    await subcategory.populate('parentSubcategory', 'name');
    
    // Process image with pre-signed URL if exists
    const { getPreSignedURLFromURL } = require('../config/s3');
    const subcatObj = subcategory.toObject();
    if (subcatObj.image) {
      try {
        subcatObj.image = await getPreSignedURLFromURL(subcatObj.image, 86400);
      } catch (error) {
        console.error('Error processing subcategory image:', error);
      }
    }
    
    res.status(201).json({
      success: true,
      data: subcatObj
    });
  } catch (error) {
    console.error('Subcategory creation error:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Subcategory name already exists in this category'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/subcategories/:id
// @desc    Update subcategory
// @access  Private (Admin)
router.put('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Subcategory = req.models.Subcategory;
    const Category = req.models.Category;
    
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    console.log('Updating subcategory:', {
      id: req.params.id,
      name: req.body.name,
      hasImage: !!req.body.image,
      image: req.body.image ? req.body.image.substring(0, 50) + '...' : 'none',
      database: req.tenantConnection?.name || 'unknown'
    });
    
    // Get old subcategory data before update
    const oldSub = await Subcategory.findById(req.params.id);
    
    if (!oldSub) {
      return res.status(404).json({
        success: false,
        message: 'Subcategory not found'
      });
    }
    
    // Clean up the request body - don't remove image if provided
    const cleanBody = { ...req.body };
    if (cleanBody.parentSubcategory === '' || cleanBody.parentSubcategory === null) {
      cleanBody.parentSubcategory = undefined;
    }
    // Keep image even if empty string - only remove if null
    if (cleanBody.image === null) {
      cleanBody.image = undefined;
    }
    
    const subcategory = await Subcategory.findByIdAndUpdate(
      req.params.id,
      cleanBody,
      {
        new: true,
        runValidators: true
      }
    );
    
    console.log('Subcategory updated:', {
      id: subcategory?._id,
      name: subcategory?.name,
      image: subcategory?.image ? subcategory.image.substring(0, 50) + '...' : 'none'
    });
    
    // Handle parent subcategory changes
    if (req.body.parentSubcategory !== undefined) {
      // Remove from old parent subcategory if it existed
      if (oldSub && oldSub.parentSubcategory) {
        await Subcategory.findByIdAndUpdate(
          oldSub.parentSubcategory,
          { $pull: { subcategories: req.params.id } }
        );
      }
      
      // Remove from old category if it was top-level
      if (oldSub && oldSub.category && !oldSub.parentSubcategory) {
        await Category.findByIdAndUpdate(
          oldSub.category,
          { $pull: { subcategories: req.params.id } }
        );
      }
      
      // Add to new parent subcategory if provided
      if (req.body.parentSubcategory) {
        await Subcategory.findByIdAndUpdate(
          req.body.parentSubcategory,
          { $addToSet: { subcategories: req.params.id } }
        );
      } else {
        // If no parent subcategory, add to category (top-level)
        if (req.body.category || oldSub.category) {
          await Category.findByIdAndUpdate(
            req.body.category || oldSub.category,
            { $addToSet: { subcategories: req.params.id } }
          );
        }
      }
    }
    
    // Update parent category if category changed
    if (req.body.category && oldSub && oldSub.category && oldSub.category.toString() !== req.body.category) {
      // Remove from old category (only if it was top-level)
      if (!oldSub.parentSubcategory) {
        await Category.findByIdAndUpdate(
          oldSub.category,
          { $pull: { subcategories: req.params.id } }
        );
      }
      // Add to new category (only if it's top-level)
      if (!req.body.parentSubcategory && !subcategory.parentSubcategory) {
        await Category.findByIdAndUpdate(
          req.body.category,
          { $addToSet: { subcategories: req.params.id } }
        );
      }
    }
    
    // Populate all fields for response
    await subcategory.populate('category', 'name');
    await subcategory.populate('parentSubcategory', 'name');
    
    // Process image with pre-signed URL
    const { getPreSignedURLFromURL } = require('../config/s3');
    const subcatObj = subcategory.toObject();
    if (subcatObj.image) {
      try {
        subcatObj.image = await getPreSignedURLFromURL(subcatObj.image, 86400);
      } catch (error) {
        console.error('Error processing subcategory image:', error);
      }
    }

    res.json({
      success: true,
      data: subcatObj
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Subcategory name already exists in this category'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/subcategories/:id
// @desc    Delete subcategory
// @access  Private (Admin)
router.delete('/:id', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const Subcategory = req.models.Subcategory;
    const Category = req.models.Category;
    const Product = req.models.Product;
    
    // Check if subcategory exists
    const subcategory = await Subcategory.findById(req.params.id);
    
    if (!subcategory) {
      return res.status(404).json({
        success: false,
        message: 'Subcategory not found'
      });
    }

    // Check if any products are using this subcategory
    const productsUsingSubcategory = await Product.countDocuments({ subcategory: req.params.id });
    
    if (productsUsingSubcategory > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete subcategory. ${productsUsingSubcategory} product(s) are linked to this subcategory. Please remove or reassign products before deleting.`
      });
    }

    // Remove from parent category (if top-level)
    if (subcategory.category && !subcategory.parentSubcategory) {
      await Category.findByIdAndUpdate(
        subcategory.category,
        { $pull: { subcategories: req.params.id } }
      );
    }
    
    // Remove from parent subcategory (if nested)
    if (subcategory.parentSubcategory) {
      await Subcategory.findByIdAndUpdate(
        subcategory.parentSubcategory,
        { $pull: { subcategories: req.params.id } }
      );
    }
    
    // Delete nested subcategories first
    if (subcategory.subcategories && subcategory.subcategories.length > 0) {
      await Subcategory.deleteMany({ _id: { $in: subcategory.subcategories } });
    }

    // Delete the subcategory
    await Subcategory.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Subcategory deleted successfully'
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

