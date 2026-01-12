const mongoose = require('mongoose');

const tenantModuleSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  moduleCode: {
    type: String,
    required: true,
    uppercase: true,
    index: true
  },
  // Access control
  enabled: {
    type: Boolean,
    default: false
  },
  // When enabled/disabled
  enabledAt: {
    type: Date
  },
  enabledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // Super admin who enabled it
  },
  disabledAt: {
    type: Date
  },
  disabledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Module-specific configuration
  config: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Usage limits for this module
  limits: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Usage tracking
  usage: {
    lastUsed: {
      type: Date
    },
    usageCount: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Compound index for fast lookups
tenantModuleSchema.index({ tenantId: 1, moduleCode: 1 }, { unique: true });

module.exports = mongoose.model('TenantModule', tenantModuleSchema);

