const mongoose = require('mongoose');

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
}, {
  timestamps: true
});

// Index for efficient querying
automationSchema.index({ platform: 1, status: 1 });
automationSchema.index({ scheduledDateTime: 1 });

module.exports = mongoose.model('Automation', automationSchema);

