const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: [true, 'Please provide a coupon code'],
    unique: true,
    trim: true,
    uppercase: true,
    match: [/^[A-Z0-9]+$/, 'Coupon code can only contain uppercase letters and numbers']
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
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
    // Only applicable for percentage discounts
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
    // Total usage limit across all users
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
    // How many times a single user can use this coupon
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
}, {
  timestamps: true
});

// Compound indexes
couponSchema.index({ tenantId: 1, code: 1 }, { unique: true });
couponSchema.index({ tenantId: 1, isActive: 1 });
couponSchema.index({ tenantId: 1, validFrom: 1, validUntil: 1 });

// Instance method to check if coupon is valid
couponSchema.methods.isValid = function(cartTotal = 0, customerEmail = null, productIds = [], categoryIds = []) {
  // Check if active
  if (!this.isActive) {
    return { valid: false, message: 'Coupon is not active' };
  }

  // Check date validity
  const now = new Date();
  if (now < this.validFrom) {
    return { valid: false, message: 'Coupon is not yet valid' };
  }
  if (now > this.validUntil) {
    return { valid: false, message: 'Coupon has expired' };
  }

  // Check usage limit
  if (this.usageLimit && this.usageCount >= this.usageLimit) {
    return { valid: false, message: 'Coupon usage limit reached' };
  }

  // Check minimum purchase amount
  if (cartTotal < this.minPurchaseAmount) {
    return { 
      valid: false, 
      message: `Minimum purchase amount of ${this.minPurchaseAmount} required` 
    };
  }

  // Check applicable to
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

// Instance method to calculate discount
couponSchema.methods.calculateDiscount = function(cartTotal) {
  let discount = 0;

  if (this.discountType === 'percentage') {
    discount = (cartTotal * this.discountValue) / 100;
    // Apply max discount if set
    if (this.maxDiscountAmount && discount > this.maxDiscountAmount) {
      discount = this.maxDiscountAmount;
    }
  } else if (this.discountType === 'fixed') {
    discount = this.discountValue;
    // Don't exceed cart total
    if (discount > cartTotal) {
      discount = cartTotal;
    }
  }

  return Math.round(discount * 100) / 100; // Round to 2 decimal places
};

module.exports = mongoose.model('Coupon', couponSchema);
