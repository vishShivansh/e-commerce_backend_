const mongoose = require('mongoose');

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
  }],
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  }
}, {
  timestamps: true
});

// Compound index for unique slug per tenant
workshopSchema.index({ slug: 1, tenantId: 1 }, { unique: true });
workshopSchema.index({ tenantId: 1, isPublished: 1 });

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

module.exports = mongoose.model('Workshop', workshopSchema);

