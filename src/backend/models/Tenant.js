const mongoose = require('mongoose');
const { FRONTEND_BASE_URL } = require('../config/urls');

const tenantSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a tenant name'],
    trim: true
  },
  subdomain: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    validate: {
      validator: function(v) {
        if (!v) return true; // Allow empty for sparse index
        return /^[a-z0-9-]+$/.test(v);
      },
      message: 'Subdomain can only contain lowercase letters, numbers, and hyphens'
    }
  },
  customDomain: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    default: null
  },
  frontendUrl: {
    type: String,
    trim: true,
    default: function() {
      // Auto-generate from subdomain if not provided
      if (this.subdomain) {
        // Default to user frontend port (3000) for localhost development
        const baseUrl = FRONTEND_BASE_URL || 'http://localhost:3000';
        const port = baseUrl.match(/:(\d+)/)?.[1] || '3000';
        
        // For localhost development, create subdomain.localhost:port URL
        // e.g., http://rk.localhost:3000
        if (baseUrl.includes('localhost')) {
          const baseHost = baseUrl.replace(/^https?:\/\//, '').replace(/:\d+/, '');
          return `http://${this.subdomain}.${baseHost}:${port}`;
        }
        
        // For production with custom domains, use subdomain prefix
        // e.g., http://rk.yoursaas.com
        const domain = baseUrl.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/:\d+/, '');
        return `http://${this.subdomain}.${domain}`;
      }
      return null;
    }
  },
  status: {
    type: String,
    enum: ['active', 'suspended', 'trial', 'expired'],
    default: 'trial'
  },
  plan: {
    type: String,
    enum: ['free', 'basic', 'pro', 'enterprise'],
    default: 'free'
  },
  subscription: {
    startDate: {
      type: Date
    },
    endDate: {
      type: Date
    },
    billingCycle: {
      type: String,
      enum: ['monthly', 'yearly'],
      default: 'monthly'
    },
    autoRenew: {
      type: Boolean,
      default: true
    },
    lastBillingDate: {
      type: Date
    },
    nextBillingDate: {
      type: Date
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending', 'failed', 'refunded'],
      default: 'pending'
    },
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'stripe', 'manual', 'free'],
      default: 'manual'
    },
    paymentId: {
      type: String
    }
  },
  limits: {
    products: {
      type: Number,
      default: 50
    },
    orders: {
      type: Number,
      default: 100
    },
    storage: {
      type: Number,
      default: 1024 // MB
    },
    users: {
      type: Number,
      default: 5
    }
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  settings: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TenantSettings'
  }
}, {
  timestamps: true
});

// Indexes for performance
tenantSchema.index({ subdomain: 1 }, { sparse: true });
// Partial unique index for customDomain - only indexes non-null, non-empty values
// This allows multiple tenants with customDomain: null or undefined
tenantSchema.index({ customDomain: 1 }, { 
  unique: true,
  partialFilterExpression: { 
    customDomain: { $exists: true, $ne: null, $ne: '' } 
  }
});
tenantSchema.index({ status: 1 });
tenantSchema.index({ plan: 1 });
tenantSchema.index({ owner: 1 });

module.exports = mongoose.model('Tenant', tenantSchema);

