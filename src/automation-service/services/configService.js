const mongoose = require('mongoose');

// Connect to MongoDB if not already connected
const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/shilpani';
if (mongoose.connection.readyState === 0) {
  mongoose.connect(MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });
}

// Import AIConfig model (using same model as main backend)
const AIConfigSchema = new mongoose.Schema({
  whatsapp: {
    apiUrl: String,
    phoneNumberId: String,
    accessToken: String,
    verifyToken: String,
    webhookUrl: String
  },
  meta: {
    appId: String,
    appSecret: String,
    accessToken: String,
    apiVersion: { type: String, default: 'v24.0' },
    facebookPageId: String,
    instagramAccountId: String
  },
  google: {
    clientId: String,
    clientSecret: String,
    refreshToken: String,
    customerId: String,
    developerToken: String,
    redirectUri: String
  },
  openrouter: {
    apiKey: String,
    baseUrl: { type: String, default: 'https://openrouter.ai/api/v1' },
    defaultModel: { type: String, default: 'openai/gpt-3.5-turbo' },
    models: [String],
    organizationId: String
  }
}, { timestamps: true });

AIConfigSchema.statics.getConfig = async function() {
  let config = await this.findOne();
  if (!config) {
    config = await this.create({});
  }
  return config;
};

const AIConfig = mongoose.models.AIConfig || mongoose.model('AIConfig', AIConfigSchema);

/**
 * Get Meta API credentials from database
 * Falls back to environment variables if not found in DB
 */
async function getMetaConfig() {
  try {
    const config = await AIConfig.getConfig();
    return {
      accessToken: config.meta?.accessToken || process.env.META_ACCESS_TOKEN || '',
      apiVersion: config.meta?.apiVersion || process.env.META_API_VERSION || 'v24.0',
      facebookPageId: config.meta?.facebookPageId || process.env.FACEBOOK_PAGE_ID || '',
      instagramAccountId: config.meta?.instagramAccountId || process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || ''
    };
  } catch (error) {
    console.error('[CONFIG] Error fetching Meta config from DB, using env vars:', error.message);
    return {
      accessToken: process.env.META_ACCESS_TOKEN || '',
      apiVersion: process.env.META_API_VERSION || 'v24.0',
      facebookPageId: process.env.FACEBOOK_PAGE_ID || '',
      instagramAccountId: process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || ''
    };
  }
}

/**
 * Get WhatsApp API credentials from database
 */
async function getWhatsAppConfig() {
  try {
    const config = await AIConfig.getConfig();
    return {
      apiUrl: config.whatsapp?.apiUrl || process.env.WHATSAPP_API_URL || 'https://graph.facebook.com/v24.0',
      phoneNumberId: config.whatsapp?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      accessToken: config.whatsapp?.accessToken || process.env.WHATSAPP_ACCESS_TOKEN || '',
      verifyToken: config.whatsapp?.verifyToken || process.env.WHATSAPP_VERIFY_TOKEN || ''
    };
  } catch (error) {
    console.error('[CONFIG] Error fetching WhatsApp config from DB, using env vars:', error.message);
    return {
      apiUrl: process.env.WHATSAPP_API_URL || 'https://graph.facebook.com/v24.0',
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || ''
    };
  }
}

/**
 * Get Google Ads API credentials from database
 */
async function getGoogleConfig() {
  try {
    const config = await AIConfig.getConfig();
    return {
      clientId: config.google?.clientId || process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: config.google?.clientSecret || process.env.GOOGLE_CLIENT_SECRET || '',
      refreshToken: config.google?.refreshToken || process.env.GOOGLE_REFRESH_TOKEN || '',
      customerId: config.google?.customerId || process.env.GOOGLE_CUSTOMER_ID || '',
      developerToken: config.google?.developerToken || process.env.GOOGLE_DEVELOPER_TOKEN || ''
    };
  } catch (error) {
    console.error('[CONFIG] Error fetching Google config from DB, using env vars:', error.message);
    return {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      refreshToken: process.env.GOOGLE_REFRESH_TOKEN || '',
      customerId: process.env.GOOGLE_CUSTOMER_ID || '',
      developerToken: process.env.GOOGLE_DEVELOPER_TOKEN || ''
    };
  }
}

/**
 * Get OpenRouter (LLM) API credentials from database
 */
async function getOpenRouterConfig() {
  try {
    const config = await AIConfig.getConfig();
    return {
      apiKey: config.openrouter?.apiKey || process.env.OPENROUTER_API_KEY || '',
      baseUrl: config.openrouter?.baseUrl || process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
      defaultModel: config.openrouter?.defaultModel || process.env.OPENROUTER_DEFAULT_MODEL || 'openai/gpt-3.5-turbo',
      models: config.openrouter?.models || [],
      organizationId: config.openrouter?.organizationId || process.env.OPENROUTER_ORGANIZATION_ID || ''
    };
  } catch (error) {
    console.error('[CONFIG] Error fetching OpenRouter config from DB, using env vars:', error.message);
    return {
      apiKey: process.env.OPENROUTER_API_KEY || '',
      baseUrl: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
      defaultModel: process.env.OPENROUTER_DEFAULT_MODEL || 'openai/gpt-3.5-turbo',
      models: [],
      organizationId: process.env.OPENROUTER_ORGANIZATION_ID || ''
    };
  }
}

module.exports = {
  getMetaConfig,
  getWhatsAppConfig,
  getGoogleConfig,
  getOpenRouterConfig
};

