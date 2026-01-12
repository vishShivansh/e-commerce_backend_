const mongoose = require('mongoose');

/**
 * Create Product model for a specific connection (without tenantId)
 */
const createProductModel = (connection) => {
  if (connection.models.Product) {
    return connection.models.Product;
  }

  const productSchema = new mongoose.Schema({
    name: {
      type: String,
      required: [true, 'Please provide a product name'],
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    price: {
      type: Number,
      required: [true, 'Please provide a price'],
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD', 'EUR'],
      required: true
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    discountedPrice: {
      type: Number
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Please provide a category']
    },
    subcategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subcategory',
      default: null
    },
    images: [{
      type: String
    }],
    stock: {
      type: Number,
      default: 0,
      min: 0
    },
    moreInfo: {
      type: String,
      trim: true,
      default: ''
    },
    careGuide: {
      type: String,
      trim: true,
      default: ''
    },
    weight: {
      type: Number,
      default: 0,
      min: 0
    },
    dimensions: {
      length: {
        type: Number,
        default: 0,
        min: 0
      },
      width: {
        type: Number,
        default: 0,
        min: 0
      },
      height: {
        type: Number,
        default: 0,
        min: 0
      }
    },
    isActive: {
      type: Boolean,
      default: true
    },
    likeCount: {
      type: Number,
      default: 0,
      min: 0
    },
    attributes: [{
      attributeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ProductAttribute'
      },
      attributeName: {
        type: String,
        trim: true
      },
      selectedValue: {
        type: String,
        trim: true
      }
    }],
    variants: [{
      attributes: [{
        attributeName: String,
        value: String
      }],
      price: {
        type: Number,
        min: 0
      },
      stock: {
        type: Number,
        default: 0,
        min: 0
      },
      sku: {
        type: String,
        trim: true
      },
      image: {
        type: String
      },
      isActive: {
        type: Boolean,
        default: true
      }
    }],
    hasVariants: {
      type: Boolean,
      default: false
    }
    // NO tenantId - data is isolated by database
  }, {
    timestamps: true
  });

  productSchema.index({ category: 1 });
  productSchema.index({ isActive: 1 });
  productSchema.index({ category: 1, isActive: 1 });

  // Calculate discounted price before saving
  productSchema.pre('save', function(next) {
    if (this.price && this.discount) {
      this.discountedPrice = this.price - (this.price * this.discount / 100);
    } else if (this.price) {
      this.discountedPrice = this.price;
    }
    next();
  });

  return connection.model('Product', productSchema);
};

/**
 * Create Category model for a specific connection
 */
const createCategoryModel = (connection) => {
  if (connection.models.Category) {
    console.log(`📊 [Category Model] Using existing Category model for database: ${connection.name}`);
    return connection.models.Category;
  }

  console.log(`🔨 [Category Model] Creating new Category model for database: ${connection.name}`);

  const categorySchema = new mongoose.Schema({
    name: {
      type: String,
      required: [true, 'Please provide a category name'],
      unique: true,
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    image: {
      type: String,
      default: ''
    },
    subcategories: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subcategory'
    }],
    isActive: {
      type: Boolean,
      default: true
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  categorySchema.index({ name: 1 }, { unique: true });
  categorySchema.index({ isActive: 1 });

  // CRITICAL: Use connection.model() to bind to tenant connection, not default mongoose connection
  const CategoryModel = connection.model('Category', categorySchema);
  
  // Verify the model is bound to the correct connection
  const modelDbName = CategoryModel.db?.databaseName || CategoryModel.db?.name || 'unknown';
  if (modelDbName !== connection.name) {
    console.error(`❌ [Category Model] ERROR: Model bound to wrong database! Expected: ${connection.name}, Got: ${modelDbName}`);
    throw new Error(`Category model is not bound to tenant database ${connection.name}`);
  }
  
  console.log(`✅ [Category Model] Category model created and verified for database: ${connection.name}`);
  
  return CategoryModel;
};

/**
 * Create Subcategory model for a specific connection
 */
const createSubcategoryModel = (connection) => {
  if (connection.models.Subcategory) {
    return connection.models.Subcategory;
  }

  const subcategorySchema = new mongoose.Schema({
    name: {
      type: String,
      required: [true, 'Please provide a subcategory name'],
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Please provide a parent category']
    },
    parentSubcategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subcategory',
      default: null
    },
    subcategories: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subcategory'
    }],
    image: {
      type: String,
      default: ''
    },
    isActive: {
      type: Boolean,
      default: true
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  subcategorySchema.index({ name: 1, category: 1 }, { unique: true });
  subcategorySchema.index({ category: 1 });

  return connection.model('Subcategory', subcategorySchema);
};

/**
 * Create ProductAttribute model for a specific connection
 */
const createProductAttributeModel = (connection) => {
  if (connection.models.ProductAttribute) {
    return connection.models.ProductAttribute;
  }

  const attributeValueSchema = new mongoose.Schema({
    value: {
      type: String,
      required: true,
      trim: true
    },
    priceModifier: {
      type: Number,
      default: 0
    },
    stock: {
      type: Number,
      default: 0,
      min: 0
    },
    sku: {
      type: String,
      trim: true
    },
    image: {
      type: String
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }, { _id: true });

  const productAttributeSchema = new mongoose.Schema({
    name: {
      type: String,
      required: [true, 'Attribute name is required'],
      trim: true
    },
    type: {
      type: String,
      enum: ['text', 'select', 'color', 'size', 'number'],
      default: 'select'
    },
    values: [attributeValueSchema],
    isRequired: {
      type: Boolean,
      default: false
    },
    displayOrder: {
      type: Number,
      default: 0
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  productAttributeSchema.index({ name: 1 }, { unique: true });

  return connection.model('ProductAttribute', productAttributeSchema);
};

/**
 * Create Order model for a specific connection
 */
const createOrderModel = (connection) => {
  if (connection.models.Order) {
    return connection.models.Order;
  }

  const orderItemSchema = new mongoose.Schema({
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    name: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    price: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD', 'EUR']
    },
    discount: {
      type: Number,
      default: 0,
      min: 0
    },
    discountedPrice: {
      type: Number
    }
  });

  const orderSchema = new mongoose.Schema({
    orderNumber: {
      type: String,
      unique: true,
      required: false // Will be generated in pre-save hook
    },
    customer: {
      name: {
        type: String,
        required: true,
        trim: true
      },
      email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true
      },
      phone: {
        type: String,
        required: true,
        trim: true
      },
      address: {
        street: { type: String, required: true, trim: true },
        city: { type: String, required: true, trim: true },
        state: { type: String, required: true, trim: true },
        zipCode: { type: String, required: true, trim: true },
        country: { type: String, default: 'India', trim: true }
      }
    },
    items: [orderItemSchema],
    subtotal: {
      type: Number,
      required: true,
      min: 0
    },
    shipping: {
      type: Number,
      default: 0,
      min: 0
    },
    tax: {
      type: Number,
      default: 0,
      min: 0
    },
    discount: {
      type: Number,
      default: 0,
      min: 0
    },
    couponCode: {
      type: String,
      trim: true,
      uppercase: true
    },
    couponDiscount: {
      type: Number,
      default: 0,
      min: 0
    },
    total: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD', 'EUR']
    },
    payment: {
      method: {
        type: String,
        enum: ['razorpay', 'cod', 'other'],
        default: 'razorpay'
      },
      status: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'failed', 'refunded'],
        default: 'pending'
      },
      razorpayOrderId: {
        type: String
      },
      razorpayPaymentId: {
        type: String
      },
      razorpaySignature: {
        type: String
      },
      transactionId: {
        type: String
      },
      paidAt: {
        type: Date
      }
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
      default: 'pending'
    },
    shippingStatus: {
      type: String,
      enum: ['not_shipped', 'preparing', 'shipped', 'out_for_delivery', 'delivered'],
      default: 'not_shipped'
    },
    trackingNumber: {
      type: String,
      trim: true
    },
    notes: {
      type: String,
      trim: true
    },
    cancelledAt: {
      type: Date
    },
    cancelledReason: {
      type: String,
      trim: true
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  orderSchema.index({ orderNumber: 1 }, { unique: true });
  orderSchema.index({ status: 1 });
  orderSchema.index({ createdAt: -1 });

  // Generate order number before saving
  orderSchema.pre('save', async function(next) {
    if (!this.orderNumber || this.orderNumber === '') {
      try {
        // Use the model constructor (this.constructor) to get the model
        const OrderModel = this.constructor;
        const count = await OrderModel.countDocuments();
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        // Generate unique order number with timestamp to avoid collisions
        const timestamp = Date.now().toString().slice(-6);
        this.orderNumber = `ORD-${year}${month}${day}-${String(count + 1).padStart(5, '0')}-${timestamp}`;
      } catch (error) {
        // Fallback if countDocuments fails - use timestamp only
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const timestamp = Date.now().toString().slice(-6);
        this.orderNumber = `ORD-${year}${month}${day}-${timestamp}`;
      }
    }
    next();
  });

  // Calculate totals before saving
  orderSchema.pre('save', function(next) {
    if (this.items && this.items.length > 0) {
      this.subtotal = this.items.reduce((sum, item) => {
        const itemTotal = (item.discountedPrice || item.price) * item.quantity;
        return sum + itemTotal;
      }, 0);
      
      this.total = this.subtotal + (this.shipping || 0) + (this.tax || 0) - (this.discount || 0) - (this.couponDiscount || 0);
    }
    next();
  });

  return connection.model('Order', orderSchema);
};

/**
 * Create Blog model for a specific connection
 */
const createBlogModel = (connection) => {
  if (connection.models.Blog) {
    return connection.models.Blog;
  }

  const blogSchema = new mongoose.Schema({
    title: {
      type: String,
      required: [true, 'Please provide a blog title'],
      trim: true
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true
    },
    excerpt: {
      type: String,
      trim: true,
      maxlength: [200, 'Excerpt cannot exceed 200 characters']
    },
    content: {
      type: String,
      required: [true, 'Please provide blog content']
    },
    image: {
      type: String,
      required: [true, 'Please provide a blog image']
    },
    author: {
      type: String,
      default: 'Admin',
      trim: true
    },
    category: {
      type: String,
      enum: ['Art', 'Vastu', 'Home Decor', 'Spiritual', 'Tips', 'News'],
      default: 'Art'
    },
    tags: [{
      type: String,
      trim: true
    }],
    isPublished: {
      type: Boolean,
      default: false
    },
    publishedAt: {
      type: Date
    },
    views: {
      type: Number,
      default: 0
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  blogSchema.index({ slug: 1 }, { unique: true });
  blogSchema.index({ isPublished: 1 });

  // Generate slug from title before saving
  blogSchema.pre('save', function(next) {
    if (this.isModified('title') && !this.slug) {
      this.slug = this.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }
    if (this.isModified('isPublished') && this.isPublished && !this.publishedAt) {
      this.publishedAt = new Date();
    }
    next();
  });

  return connection.model('Blog', blogSchema);
};

/**
 * Create Banner model for a specific connection
 */
const createBannerModel = (connection) => {
  if (connection.models.Banner) {
    return connection.models.Banner;
  }

  const bannerSchema = new mongoose.Schema({
    title: {
      type: String,
      required: [true, 'Please provide a banner title'],
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    image: {
      type: String,
      required: [true, 'Please provide a banner image']
    },
    type: {
      type: String,
      enum: ['home', 'banner', 'hero'],
      default: 'home',
      required: true
    },
    link: {
      type: String,
      trim: true
    },
    isActive: {
      type: Boolean,
      default: true
    },
    order: {
      type: Number,
      default: 0
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  bannerSchema.index({ type: 1, isActive: 1 });
  bannerSchema.index({ order: 1 });

  return connection.model('Banner', bannerSchema);
};

/**
 * Create Workshop model for a specific connection
 */
const createWorkshopModel = (connection) => {
  if (connection.models.Workshop) {
    return connection.models.Workshop;
  }

  const workshopSchema = new mongoose.Schema({
    title: {
      type: String,
      required: [true, 'Please provide a workshop title'],
      trim: true
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Please provide workshop description'],
      trim: true
    },
    image: {
      type: String,
      required: [true, 'Please provide a workshop image']
    },
    date: {
      type: Date,
      required: [true, 'Please provide a workshop date']
    },
    time: {
      type: String,
      required: [true, 'Please provide a workshop time']
    },
    price: {
      type: Number,
      required: [true, 'Please provide a price'],
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD', 'EUR'],
      required: true
    },
    isLive: {
      type: Boolean,
      default: true,
      required: true
    },
    isRecorded: {
      type: Boolean,
      default: false
    },
    contentType: {
      type: String,
      enum: ['live', 'recorded', 'both'],
      default: 'live',
      required: true
    },
    videoUrl: {
      type: String,
      trim: true,
      default: ''
    },
    meetingLink: {
      type: String,
      trim: true,
      default: ''
    },
    duration: {
      type: String,
      trim: true,
      default: ''
    },
    instructor: {
      type: String,
      trim: true,
      default: 'Admin'
    },
    maxParticipants: {
      type: Number,
      default: null
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: 0
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isPublished: {
      type: Boolean,
      default: false
    },
    publishedAt: {
      type: Date
    },
    tags: [{
      type: String,
      trim: true
    }]
    // NO tenantId
  }, {
    timestamps: true
  });

  // Index for unique slug (no tenantId needed - data isolated by database)
  workshopSchema.index({ slug: 1 }, { unique: true });
  workshopSchema.index({ isPublished: 1 });

  // Generate slug from title before saving
  workshopSchema.pre('save', function(next) {
    if (this.isModified('title') && !this.slug) {
      this.slug = this.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }
    if (this.isModified('isPublished') && this.isPublished && !this.publishedAt) {
      this.publishedAt = new Date();
    }
    
    // Ensure contentType is consistent with isLive and isRecorded
    if (this.isLive && this.isRecorded) {
      this.contentType = 'both';
    } else if (this.isLive) {
      this.contentType = 'live';
    } else if (this.isRecorded) {
      this.contentType = 'recorded';
    }
    
    next();
  });

  return connection.model('Workshop', workshopSchema);
};

/**
 * Create SEO model for a specific connection
 */
const createSEOModel = (connection) => {
  if (connection.models.SEO) {
    return connection.models.SEO;
  }

  const seoSchema = new mongoose.Schema({
    page: {
      type: String,
      required: [true, 'Please provide a page identifier'],
      unique: true,
      enum: [
        'home',
        'products',
        'product-detail',
        'blog',
        'blog-detail',
        'category',
        'about',
        'contact'
      ],
      trim: true
    },
    title: {
      type: String,
      trim: true
    },
    description: {
      type: String,
      trim: true,
      maxlength: [160, 'Description cannot exceed 160 characters']
    },
    keywords: {
      type: String,
      trim: true
    },
    ogTitle: {
      type: String,
      trim: true
    },
    ogDescription: {
      type: String,
      trim: true
    },
    ogImage: {
      type: String,
      trim: true
    },
    twitterTitle: {
      type: String,
      trim: true
    },
    twitterDescription: {
      type: String,
      trim: true
    },
    twitterImage: {
      type: String,
      trim: true
    },
    canonicalUrl: {
      type: String,
      trim: true
    },
    robots: {
      type: String,
      enum: ['index, follow', 'index, nofollow', 'noindex, follow', 'noindex, nofollow'],
      default: 'index, follow'
    },
    structuredData: {
      type: mongoose.Schema.Types.Mixed
    },
    isActive: {
      type: Boolean,
      default: true
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  // Index for unique page (no tenantId needed - data isolated by database)
  seoSchema.index({ page: 1 }, { unique: true });

  return connection.model('SEO', seoSchema);
};

/**
 * Create Settings model for a specific connection (without tenantId)
 * Settings are stored in tenant-specific databases
 */
const createSettingsModel = (connection) => {
  if (connection.models.Settings) {
    return connection.models.Settings;
  }

  const settingsSchema = new mongoose.Schema({
    // Company Information
    companyName: {
      type: String,
      default: '',
      trim: true
    },
    logo: {
      type: String,
      default: ''
    },
    
    // Contact Information
    email: {
      type: String,
      default: '',
      trim: true
    },
    supportEmail: {
      type: String,
      default: '',
      trim: true
    },
    whatsappNumber: {
      type: String,
      default: '',
      trim: true
    },
    whatsappLink: {
      type: String,
      default: '',
      trim: true
    },
    
    // Address
    address: {
      street: {
        type: String,
        default: '',
        trim: true
      },
      city: {
        type: String,
        default: '',
        trim: true
      },
      state: {
        type: String,
        default: '',
        trim: true
      },
      zipCode: {
        type: String,
        default: '',
        trim: true
      },
      country: {
        type: String,
        default: '',
        trim: true
      }
    },
    
    // Business Hours
    businessHours: {
      weekdays: {
        type: String,
        default: '',
        trim: true
      },
      weekend: {
        type: String,
        default: '',
        trim: true
      }
    },
    
    // Social Media Links (new format)
    socialMedia: {
      instagram: {
        type: String,
        default: '',
        trim: true
      },
      facebook: {
        type: String,
        default: '',
        trim: true
      },
      twitter: {
        type: String,
        default: '',
        trim: true
      },
      linkedin: {
        type: String,
        default: '',
        trim: true
      }
    },
    
    // Legacy social media fields (for backward compatibility)
    instagramUrl: {
      type: String,
      default: '',
      trim: true
    },
    facebookUrl: {
      type: String,
      default: '',
      trim: true
    },
    twitterUrl: {
      type: String,
      default: '',
      trim: true
    },
    linkedinUrl: {
      type: String,
      default: '',
      trim: true
    },
    
    // Website URL
    websiteUrl: {
      type: String,
      default: '',
      trim: true
    },
    
    // About / Our Story
    ourStory: {
      paragraph1: {
        type: String,
        default: '',
        trim: true
      },
      paragraph2: {
        type: String,
        default: '',
        trim: true
      }
    },
    
    // Statistics
    statistics: {
      happyCustomers: {
        type: String,
        default: '',
        trim: true
      },
      productsDelivered: {
        type: String,
        default: '',
        trim: true
      },
      citiesServed: {
        type: String,
        default: '',
        trim: true
      },
      yearsOfExcellence: {
        type: String,
        default: '',
        trim: true
      }
    },
    
    // Join Our Journey
    joinOurJourney: {
      heading: {
        type: String,
        default: '',
        trim: true
      },
      description: {
        type: String,
        default: '',
        trim: true
      }
    },
    
    // Payment API Configuration
    paymentApi: {
      razorpayKeyId: {
        type: String,
        default: '',
        trim: true
      },
      razorpayKeySecret: {
        type: String,
        default: '',
        trim: true
      },
      razorpayMode: {
        type: String,
        enum: ['test', 'live'],
        default: 'test'
      }
    },

    // Shipping Configuration
    shipping: {
      originAddress: {
        street: {
          type: String,
          default: '',
          trim: true
        },
        city: {
          type: String,
          default: '',
          trim: true
        },
        state: {
          type: String,
          default: '',
          trim: true
        },
        zipCode: {
          type: String,
          default: '',
          trim: true
        },
        country: {
          type: String,
          default: 'India',
          trim: true
        }
      },
      pricingRules: {
        basePrice: {
          type: Number,
          default: 100
        },
        freeShippingThreshold: {
          type: Number,
          default: 5000
        },
        weightBased: {
          enabled: {
            type: Boolean,
            default: false
          },
          pricePerKg: {
            type: Number,
            default: 50
          },
          maxWeight: {
            type: Number,
            default: 50
          }
        },
        sizeBased: {
          enabled: {
            type: Boolean,
            default: false
          },
          tiers: [{
            maxDimension: {
              type: Number,
              required: true
            },
            price: {
              type: Number,
              required: true
            }
          }]
        },
        distanceBased: {
          enabled: {
            type: Boolean,
            default: false
          },
          pricePerKm: {
            type: Number,
            default: 2
          }
        }
      },
      information: {
        estimatedDelivery: {
          type: String,
          default: '5-7 business days',
          trim: true
        },
        processingTime: {
          type: String,
          default: '1-2 business days',
          trim: true
        },
        shippingMethods: {
          type: String,
          default: 'Standard Shipping, Express Shipping',
          trim: true
        },
        returnPolicy: {
          type: String,
          default: '7 days return policy',
          trim: true
        },
        careInstructions: {
          type: String,
          default: 'Handle with care. Keep away from moisture.',
          trim: true
        }
      }
    },

    // SMTP Email Configuration
    smtp: {
      enabled: {
        type: Boolean,
        default: false
      },
      host: {
        type: String,
        default: 'smtp.gmail.com',
        trim: true
      },
      port: {
        type: Number,
        default: 587
      },
      secure: {
        type: Boolean,
        default: false
      },
      user: {
        type: String,
        default: '',
        trim: true
      },
      password: {
        type: String,
        default: '',
        trim: true
      },
      fromEmail: {
        type: String,
        default: '',
        trim: true
      },
      fromName: {
        type: String,
        default: '',
        trim: true
      }
    },

    // Theme Configuration
    themeConfig: {
      light: {
        primary: {
          type: String,
          default: '#1976D2'
        },
        secondary: {
          type: String,
          default: '#424242'
        },
        accent: {
          type: String,
          default: '#FF4081'
        },
        background: {
          type: String,
          default: '#FFFFFF'
        },
        surface: {
          type: String,
          default: '#FFFFFF'
        },
        error: {
          type: String,
          default: '#B00020'
        },
        onPrimary: {
          type: String,
          default: '#FFFFFF'
        },
        onSecondary: {
          type: String,
          default: '#FFFFFF'
        },
        onBackground: {
          type: String,
          default: '#000000'
        },
        onSurface: {
          type: String,
          default: '#000000'
        },
        onError: {
          type: String,
          default: '#FFFFFF'
        }
      },
      dark: {
        primary: {
          type: String,
          default: '#BB86FC'
        },
        secondary: {
          type: String,
          default: '#03DAC6'
        },
        accent: {
          type: String,
          default: '#FF4081'
        },
        background: {
          type: String,
          default: '#121212'
        },
        surface: {
          type: String,
          default: '#1E1E1E'
        },
        error: {
          type: String,
          default: '#CF6679'
        },
        onPrimary: {
          type: String,
          default: '#000000'
        },
        onSecondary: {
          type: String,
          default: '#000000'
        },
        onBackground: {
          type: String,
          default: '#FFFFFF'
        },
        onSurface: {
          type: String,
          default: '#FFFFFF'
        },
        onError: {
          type: String,
          default: '#000000'
        }
      },
      typography: {
        fontFamily: {
          type: String,
          default: 'Roboto'
        },
        headingFontFamily: {
          type: String,
          default: 'Roboto'
        },
        fontSizeSmall: {
          type: Number,
          default: 12
        },
        fontSizeMedium: {
          type: Number,
          default: 14
        },
        fontSizeLarge: {
          type: Number,
          default: 18
        },
        fontSizeXLarge: {
          type: Number,
          default: 22
        },
        fontSizeHeading: {
          type: Number,
          default: 24
        },
        fontSizeDisplay: {
          type: Number,
          default: 32
        }
      },
      button: {
        color: {
          type: String,
          default: '#1976D2'
        },
        textColor: {
          type: String,
          default: '#FFFFFF'
        },
        disabledColor: {
          type: String,
          default: '#BDBDBD'
        },
        disabledTextColor: {
          type: String,
          default: '#757575'
        },
        borderRadius: {
          type: Number,
          default: 8
        },
        elevation: {
          type: Number,
          default: 2
        }
      },
      spacing: {
        xs: {
          type: Number,
          default: 4
        },
        small: {
          type: Number,
          default: 8
        },
        medium: {
          type: Number,
          default: 16
        },
        large: {
          type: Number,
          default: 24
        },
        xl: {
          type: Number,
          default: 32
        },
        xxl: {
          type: Number,
          default: 48
        }
      },
      borderRadius: {
        small: {
          type: Number,
          default: 4
        },
        medium: {
          type: Number,
          default: 8
        },
        large: {
          type: Number,
          default: 12
        },
        xl: {
          type: Number,
          default: 16
        },
        round: {
          type: Number,
          default: 999
        }
      },
      elevation: {
        type: Number,
        default: 2
      },
      isDarkModeEnabled: {
        type: Boolean,
        default: true
      },
      defaultThemeMode: {
        type: String,
        enum: ['light', 'dark', 'system'],
        default: 'system'
      }
    }
    // NO tenantId - data isolated by database
  }, {
    timestamps: true
  });

  // Only one settings document per tenant database
  settingsSchema.index({ _id: 1 }, { unique: true });

  return connection.model('Settings', settingsSchema);
};

/**
 * Create Review model for a specific connection (without tenantId)
 */
const createReviewModel = (connection) => {
  if (connection.models.Review) {
    return connection.models.Review;
  }

  const reviewSchema = new mongoose.Schema({
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Please provide a product ID'],
      index: true
    },
    userName: {
      type: String,
      required: [true, 'Please provide your name'],
      trim: true
    },
    userEmail: {
      type: String,
      required: [true, 'Please provide your email'],
      trim: true,
      lowercase: true
    },
    rating: {
      type: Number,
      required: [true, 'Please provide a rating'],
      min: 1,
      max: 5
    },
    comment: {
      type: String,
      required: [true, 'Please provide a review comment'],
      trim: true,
      maxlength: [1000, 'Review comment cannot exceed 1000 characters']
    },
    isApproved: {
      type: Boolean,
      default: false
    },
    helpful: {
      type: Number,
      default: 0
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  reviewSchema.index({ product: 1, isApproved: 1 });
  reviewSchema.index({ createdAt: -1 });

  return connection.model('Review', reviewSchema);
};

/**
 * Create Coupon model for a specific connection (without tenantId)
 */
const createCouponModel = (connection) => {
  if (connection.models.Coupon) {
    return connection.models.Coupon;
  }

  const couponSchema = new mongoose.Schema({
    code: {
      type: String,
      required: [true, 'Please provide a coupon code'],
      unique: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9]+$/, 'Coupon code can only contain uppercase letters and numbers']
    },
    name: {
      type: String,
      required: [true, 'Please provide a coupon name'],
      trim: true
    },
    description: {
      type: String,
      trim: true
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      required: [true, 'Please provide discount type']
    },
    discountValue: {
      type: Number,
      required: [true, 'Please provide discount value'],
      min: 0
    },
    minPurchaseAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    maxDiscountAmount: {
      type: Number,
      min: 0
    },
    validFrom: {
      type: Date,
      required: [true, 'Please provide valid from date'],
      default: Date.now
    },
    validUntil: {
      type: Date,
      required: [true, 'Please provide valid until date']
    },
    usageLimit: {
      type: Number,
      min: 1
    },
    usageCount: {
      type: Number,
      default: 0,
      min: 0
    },
    perUserLimit: {
      type: Number,
      default: 1,
      min: 1
    },
    applicableTo: {
      type: String,
      enum: ['all', 'categories', 'products', 'customers'],
      default: 'all'
    },
    categories: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category'
    }],
    products: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    }],
    customerEmails: [{
      type: String,
      lowercase: true,
      trim: true
    }],
    isActive: {
      type: Boolean,
      default: true
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  couponSchema.index({ code: 1 }, { unique: true });
  couponSchema.index({ isActive: 1 });
  couponSchema.index({ validFrom: 1, validUntil: 1 });

  // Instance methods
  couponSchema.methods.isValid = function(cartTotal = 0, customerEmail = null, productIds = [], categoryIds = []) {
    if (!this.isActive) {
      return { valid: false, message: 'Coupon is not active' };
    }

    const now = new Date();
    if (now < this.validFrom) {
      return { valid: false, message: 'Coupon is not yet valid' };
    }
    if (now > this.validUntil) {
      return { valid: false, message: 'Coupon has expired' };
    }

    if (this.usageLimit && this.usageCount >= this.usageLimit) {
      return { valid: false, message: 'Coupon usage limit reached' };
    }

    if (cartTotal < this.minPurchaseAmount) {
      return { 
        valid: false, 
        message: `Minimum purchase amount of ${this.minPurchaseAmount} required` 
      };
    }

    if (this.applicableTo === 'customers') {
      if (!customerEmail || !this.customerEmails.includes(customerEmail.toLowerCase())) {
        return { valid: false, message: 'Coupon is not applicable to this customer' };
      }
    }

    if (this.applicableTo === 'products') {
      const hasApplicableProduct = productIds.some(id => 
        this.products.some(p => p.toString() === id.toString())
      );
      if (!hasApplicableProduct) {
        return { valid: false, message: 'Coupon is not applicable to products in cart' };
      }
    }

    if (this.applicableTo === 'categories') {
      const hasApplicableCategory = categoryIds.some(id => 
        this.categories.some(c => c.toString() === id.toString())
      );
      if (!hasApplicableCategory) {
        return { valid: false, message: 'Coupon is not applicable to categories in cart' };
      }
    }

    return { valid: true, message: 'Coupon is valid' };
  };

  couponSchema.methods.calculateDiscount = function(cartTotal) {
    let discount = 0;

    if (this.discountType === 'percentage') {
      discount = (cartTotal * this.discountValue) / 100;
      if (this.maxDiscountAmount && discount > this.maxDiscountAmount) {
        discount = this.maxDiscountAmount;
      }
    } else if (this.discountType === 'fixed') {
      discount = this.discountValue;
      if (discount > cartTotal) {
        discount = cartTotal;
      }
    }

    return Math.round(discount * 100) / 100;
  };

  return connection.model('Coupon', couponSchema);
};

/**
 * Create WorkshopBooking model for a specific connection (without tenantId)
 */
const createWorkshopBookingModel = (connection) => {
  if (connection.models.WorkshopBooking) {
    return connection.models.WorkshopBooking;
  }

  const workshopBookingSchema = new mongoose.Schema({
    workshop: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workshop',
      required: [true, 'Please provide a workshop'],
      index: true
    },
    name: {
      type: String,
      required: [true, 'Please provide your name'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Please provide your email'],
      lowercase: true,
      trim: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email'
      ]
    },
    mobile: {
      type: String,
      required: [true, 'Please provide your mobile number'],
      trim: true
    },
    age: {
      type: Number,
      required: [true, 'Please provide your age'],
      min: [1, 'Age must be at least 1'],
      max: [120, 'Age must be less than 120']
    },
    skillLevel: {
      type: String,
      required: [true, 'Please select your skill level'],
      enum: ['Beginner', 'Intermediate', 'Advanced'],
      default: 'Beginner'
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled', 'completed'],
      default: 'pending'
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending'
    },
    paymentId: {
      type: String,
      trim: true
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  workshopBookingSchema.index({ workshop: 1 });
  workshopBookingSchema.index({ status: 1 });
  workshopBookingSchema.index({ createdAt: -1 });

  return connection.model('WorkshopBooking', workshopBookingSchema);
};

/**
 * Create Billing model for a specific connection (without tenantId)
 */
const createBillingModel = (connection) => {
  if (connection.models.Billing) {
    return connection.models.Billing;
  }

  const billingSchema = new mongoose.Schema({
    invoiceNumber: {
      type: String,
      unique: true,
      required: true
    },
    plan: {
      type: String,
      enum: ['free', 'basic', 'pro', 'enterprise'],
      required: true
    },
    billingCycle: {
      type: String,
      enum: ['monthly', 'yearly'],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD', 'EUR']
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded', 'cancelled'],
      default: 'pending'
    },
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'stripe', 'manual', 'free'],
      default: 'razorpay'
    },
    razorpayOrderId: {
      type: String
    },
    razorpayPaymentId: {
      type: String
    },
    razorpaySignature: {
      type: String
    },
    stripePaymentIntentId: {
      type: String
    },
    stripeSubscriptionId: {
      type: String
    },
    periodStart: {
      type: Date,
      required: true
    },
    periodEnd: {
      type: Date,
      required: true
    },
    paidAt: {
      type: Date
    },
    dueDate: {
      type: Date,
      required: true
    },
    items: [{
      description: String,
      quantity: Number,
      unitPrice: Number,
      total: Number
    }],
    subtotal: {
      type: Number,
      required: true
    },
    tax: {
      type: Number,
      default: 0
    },
    discount: {
      type: Number,
      default: 0
    },
    total: {
      type: Number,
      required: true
    },
    notes: {
      type: String
    },
    metadata: {
      type: Map,
      of: mongoose.Schema.Types.Mixed
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  billingSchema.statics.generateInvoiceNumber = async function() {
    const prefix = 'INV';
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    
    const lastInvoice = await this.findOne({
      invoiceNumber: new RegExp(`^${prefix}-${year}${month}-`)
    }).sort({ invoiceNumber: -1 });
    
    let sequence = 1;
    if (lastInvoice) {
      const lastSeq = parseInt(lastInvoice.invoiceNumber.split('-')[2]) || 0;
      sequence = lastSeq + 1;
    }
    
    return `${prefix}-${year}${month}-${String(sequence).padStart(4, '0')}`;
  };

  billingSchema.index({ createdAt: -1 });
  billingSchema.index({ status: 1 });
  billingSchema.index({ invoiceNumber: 1 });
  billingSchema.index({ razorpayOrderId: 1 });
  billingSchema.index({ razorpayPaymentId: 1 });

  return connection.model('Billing', billingSchema);
};

/**
 * Create AIConfig model for a specific connection (without tenantId)
 */
const createAIConfigModel = (connection) => {
  if (connection.models.AIConfig) {
    return connection.models.AIConfig;
  }

  const aiConfigSchema = new mongoose.Schema({
    whatsapp: {
      apiUrl: {
        type: String,
        default: 'https://graph.facebook.com/v18.0',
        trim: true
      },
      phoneNumberId: {
        type: String,
        default: '',
        trim: true
      },
      accessToken: {
        type: String,
        default: '',
        trim: true
      },
      verifyToken: {
        type: String,
        default: '',
        trim: true
      },
      webhookUrl: {
        type: String,
        default: '',
        trim: true
      }
    },
    meta: {
      appId: {
        type: String,
        default: '',
        trim: true
      },
      appSecret: {
        type: String,
        default: '',
        trim: true
      },
      accessToken: {
        type: String,
        default: '',
        trim: true
      },
      apiVersion: {
        type: String,
        default: 'v24.0',
        trim: true
      },
      facebookPageId: {
        type: String,
        default: '',
        trim: true
      },
      instagramAccountId: {
        type: String,
        default: '',
        trim: true
      }
    },
    google: {
      clientId: {
        type: String,
        default: '',
        trim: true
      },
      clientSecret: {
        type: String,
        default: '',
        trim: true
      },
      refreshToken: {
        type: String,
        default: '',
        trim: true
      },
      customerId: {
        type: String,
        default: '',
        trim: true
      },
      developerToken: {
        type: String,
        default: '',
        trim: true
      },
      redirectUri: {
        type: String,
        default: '',
        trim: true
      }
    },
    openrouter: {
      apiKey: {
        type: String,
        default: '',
        trim: true
      },
      baseUrl: {
        type: String,
        default: 'https://openrouter.ai/api/v1',
        trim: true
      },
      defaultModel: {
        type: String,
        default: 'openai/gpt-3.5-turbo',
        trim: true
      },
      models: {
        type: [String],
        default: []
      },
      organizationId: {
        type: String,
        default: '',
        trim: true
      }
    }
    // NO tenantId - only one config per tenant database
  }, {
    timestamps: true
  });

  aiConfigSchema.statics.getConfig = async function() {
    let config = await this.findOne();
    if (!config) {
      config = await this.create({});
    }
    return config;
  };

  return connection.model('AIConfig', aiConfigSchema);
};

/**
 * Create Automation model for a specific connection (without tenantId)
 */
const createAutomationModel = (connection) => {
  if (connection.models.Automation) {
    return connection.models.Automation;
  }

  const automationSchema = new mongoose.Schema({
    platform: {
      type: String,
      required: [true, 'Please provide a platform'],
      enum: ['whatsapp', 'instagram', 'facebook', 'google'],
      lowercase: true
    },
    type: {
      type: String,
      required: [true, 'Please provide a content type'],
      enum: ['post', 'reel', 'image', 'ad'],
      lowercase: true
    },
    content: {
      type: String,
      required: [true, 'Please provide content'],
      trim: true
    },
    image: {
      type: String,
      default: ''
    },
    video: {
      type: String,
      default: ''
    },
    scheduledDateTime: {
      type: Date,
      default: null
    },
    targetAudience: {
      type: String,
      default: '',
      trim: true
    },
    budget: {
      type: Number,
      default: 0,
      min: 0
    },
    duration: {
      type: Number,
      default: 0,
      min: 0
    },
    status: {
      type: String,
      enum: ['pending', 'scheduled', 'published', 'failed'],
      default: 'pending'
    },
    publishedAt: {
      type: Date,
      default: null
    },
    errorMessage: {
      type: String,
      default: ''
    },
    apiResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  automationSchema.index({ platform: 1, status: 1 });
  automationSchema.index({ scheduledDateTime: 1 });

  return connection.model('Automation', automationSchema);
};

/**
 * Create Conversation model for a specific connection (without tenantId)
 */
const createConversationModel = (connection) => {
  if (connection.models.Conversation) {
    return connection.models.Conversation;
  }

  const messageSchema = new mongoose.Schema({
    role: {
      type: String,
      enum: ['user', 'ai', 'system'],
      required: true
    },
    content: {
      type: String,
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  }, { _id: true });

  const conversationSchema = new mongoose.Schema({
    workflowId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workflow',
      required: true
    },
    platform: {
      type: String,
      enum: ['whatsapp', 'instagram', 'facebook', 'webhook', 'manual'],
      required: true
    },
    contactId: {
      type: String,
      required: true,
      trim: true
    },
    contactName: {
      type: String,
      default: '',
      trim: true
    },
    phoneNumber: {
      type: String,
      default: '',
      trim: true
    },
    messages: [messageSchema],
    status: {
      type: String,
      enum: ['active', 'archived', 'resolved'],
      default: 'active'
    },
    lastMessageAt: {
      type: Date,
      default: Date.now
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  conversationSchema.index({ workflowId: 1, contactId: 1 });
  conversationSchema.index({ workflowId: 1, lastMessageAt: -1 });
  conversationSchema.index({ platform: 1, contactId: 1 });
  conversationSchema.index({ status: 1, lastMessageAt: -1 });

  return connection.model('Conversation', conversationSchema);
};

/**
 * Create Workflow model for a specific connection (without tenantId)
 */
const createWorkflowModel = (connection) => {
  if (connection.models.Workflow) {
    return connection.models.Workflow;
  }

  const workflowNodeSchema = new mongoose.Schema({
    id: {
      type: String,
      required: true
    },
    type: {
      type: String,
      required: true,
      enum: ['trigger', 'action', 'llm', 'condition', 'delay', 'webhook', 'http', 'loop', 'schedule', 'error', 'transform', 'variable']
    },
    position: {
      x: { type: Number, required: true },
      y: { type: Number, required: true }
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    label: {
      type: String,
      default: ''
    }
  }, { _id: false });

  const workflowEdgeSchema = new mongoose.Schema({
    id: {
      type: String,
      required: true
    },
    source: {
      type: String,
      required: true
    },
    target: {
      type: String,
      required: true
    },
    sourceHandle: {
      type: String,
      default: null
    },
    targetHandle: {
      type: String,
      default: null
    },
    label: {
      type: String,
      default: ''
    }
  }, { _id: false });

  const workflowSchema = new mongoose.Schema({
    name: {
      type: String,
      required: [true, 'Please provide a workflow name'],
      trim: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    nodes: {
      type: [workflowNodeSchema],
      default: []
    },
    edges: {
      type: [workflowEdgeSchema],
      default: []
    },
    isActive: {
      type: Boolean,
      default: false
    },
    triggerType: {
      type: String,
      enum: ['whatsapp', 'instagram', 'facebook', 'webhook', 'schedule', 'manual', 'cron', 'interval'],
      default: 'manual'
    },
    triggerConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    llmConfig: {
      provider: {
        type: String,
        enum: ['openrouter', 'openai', 'anthropic', 'google', 'custom'],
        default: 'openrouter'
      },
      models: {
        type: [String],
        default: []
      },
      model: {
        type: String,
        default: ''
      },
      apiKey: {
        type: String,
        default: ''
      },
      temperature: {
        type: Number,
        default: 0.7,
        min: 0,
        max: 2
      },
      maxTokens: {
        type: Number,
        default: 500
      },
      systemPrompt: {
        type: String,
        default: 'You are a helpful customer service assistant. Respond professionally and helpfully to customer inquiries.'
      },
      useGlobalConfig: {
        type: Boolean,
        default: true
      }
    },
    responseTemplates: [{
      keyword: {
        type: String,
        required: true
      },
      response: {
        type: String,
        required: true
      },
      useLLM: {
        type: Boolean,
        default: false
      },
      llmPrompt: {
        type: String,
        default: ''
      }
    }],
    executionCount: {
      type: Number,
      default: 0
    },
    lastExecuted: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
    // NO tenantId
  }, {
    timestamps: true
  });

  workflowSchema.index({ isActive: 1, triggerType: 1 });
  workflowSchema.index({ createdBy: 1 });

  return connection.model('Workflow', workflowSchema);
};

module.exports = {
  createProductModel,
  createCategoryModel,
  createSubcategoryModel,
  createProductAttributeModel,
  createOrderModel,
  createBlogModel,
  createBannerModel,
  createWorkshopModel,
  createSEOModel,
  createSettingsModel,
  createReviewModel,
  createCouponModel,
  createWorkshopBookingModel,
  createBillingModel,
  createAIConfigModel,
  createAutomationModel,
  createConversationModel,
  createWorkflowModel
};

