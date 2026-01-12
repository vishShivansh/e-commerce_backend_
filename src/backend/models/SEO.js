const mongoose = require('mongoose');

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

// Compound index for unique page per tenant
seoSchema.index({ page: 1, tenantId: 1 }, { unique: true });

module.exports = mongoose.model('SEO', seoSchema);

