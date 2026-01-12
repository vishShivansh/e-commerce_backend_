const mongoose = require('mongoose');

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
conversationSchema.index({ tenantId: 1, workflowId: 1, contactId: 1 });
conversationSchema.index({ tenantId: 1, workflowId: 1, lastMessageAt: -1 });
conversationSchema.index({ tenantId: 1, platform: 1, contactId: 1 });
conversationSchema.index({ tenantId: 1, status: 1, lastMessageAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);

