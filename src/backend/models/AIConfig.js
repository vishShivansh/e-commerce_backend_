const mongoose = require('mongoose');

const aiConfigSchema = new mongoose.Schema({
  // WhatsApp Configuration
  whatsapp: {
    apiUrl: {
      type: String,
      default: 'https://graph.facebook.com/v18.0',
      trim: true
    },
    phoneNumberId: {
      type: String,
      default: '',
      trim: true
    },
    accessToken: {
      type: String,
      default: '',
      trim: true
    },
    verifyToken: {
      type: String,
      default: '',
      trim: true
    },
    webhookUrl: {
      type: String,
      default: '',
      trim: true
    }
  },

  // Meta (Facebook/Instagram) Configuration
  meta: {
    appId: {
      type: String,
      default: '',
      trim: true
    },
    appSecret: {
      type: String,
      default: '',
      trim: true
    },
    accessToken: {
      type: String,
      default: '',
      trim: true
    },
    apiVersion: {
      type: String,
      default: 'v24.0', // Latest Graph API version
      trim: true
    },
    facebookPageId: {
      type: String,
      default: '',
      trim: true
    },
    instagramAccountId: {
      type: String,
      default: '',
      trim: true
    }
  },

  // Google Ads Configuration
  google: {
    clientId: {
      type: String,
      default: '',
      trim: true
    },
    clientSecret: {
      type: String,
      default: '',
      trim: true
    },
    refreshToken: {
      type: String,
      default: '',
      trim: true
    },
    customerId: {
      type: String,
      default: '',
      trim: true
    },
    developerToken: {
      type: String,
      default: '',
      trim: true
    },
    redirectUri: {
      type: String,
      default: '',
      trim: true
    }
  },

  // OpenRouter (LLM) Configuration
  openrouter: {
    apiKey: {
      type: String,
      default: '',
      trim: true
    },
    baseUrl: {
      type: String,
      default: 'https://openrouter.ai/api/v1',
      trim: true
    },
    defaultModel: {
      type: String,
      default: 'openai/gpt-3.5-turbo',
      trim: true
    },
    models: {
      type: [String],
      default: []
    },
    organizationId: {
      type: String,
      default: '',
      trim: true
    }
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    unique: true,
    index: true
  }
}, {
  timestamps: true
});

// Ensure only one configuration document exists per tenant
aiConfigSchema.statics.getConfig = async function(tenantId) {
  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }
  let config = await this.findOne({ tenantId });
  if (!config) {
    config = await this.create({ tenantId });
  }
  return config;
};

module.exports = mongoose.model('AIConfig', aiConfigSchema);

