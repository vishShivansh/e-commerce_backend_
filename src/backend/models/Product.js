const mongoose = require('mongoose');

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
  // Shipping dimensions and weight
  weight: {
    type: Number, // in kg
    default: 0,
    min: 0
  },
  dimensions: {
    length: {
      type: Number, // in cm
      default: 0,
      min: 0
    },
    width: {
      type: Number, // in cm
      default: 0,
      min: 0
    },
    height: {
      type: Number, // in cm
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
  // Product Attributes/Variants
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
    discount: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    discountedPrice: {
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
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  }
}, {
  timestamps: true
});

// Compound index for tenant + category queries
productSchema.index({ tenantId: 1, category: 1 });
productSchema.index({ tenantId: 1, isActive: 1 });

// Calculate discounted price before saving
productSchema.pre('save', function(next) {
  if (this.price && this.discount) {
    this.discountedPrice = this.price - (this.price * this.discount / 100);
  } else if (this.price) {
    this.discountedPrice = this.price;
  }
  next();
});

module.exports = mongoose.model('Product', productSchema);

