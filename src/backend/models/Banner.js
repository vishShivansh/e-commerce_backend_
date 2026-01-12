const mongoose = require('mongoose');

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

// Compound index for tenant queries
bannerSchema.index({ tenantId: 1, type: 1, isActive: 1 });

module.exports = mongoose.model('Banner', bannerSchema);

