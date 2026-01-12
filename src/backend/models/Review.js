const mongoose = require('mongoose');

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
    default: false // Reviews need admin approval
  },
  helpful: {
    type: Number,
    default: 0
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

// Compound indexes for tenant queries
reviewSchema.index({ tenantId: 1, product: 1, isApproved: 1 });
reviewSchema.index({ tenantId: 1, createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);

