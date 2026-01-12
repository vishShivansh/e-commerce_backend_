const express = require('express');
const TenantSettings = require('../models/TenantSettings');
const Tenant = require('../models/Tenant');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext } = require('../middleware/tenant');
const { getPreSignedURLFromURL } = require('../config/s3');
const { getTenantConnection } = require('../config/tenantDatabase');
const { createSettingsModel } = require('../models/tenantModels');

const router = express.Router();

// Helper function to ensure tenantId exists (for all admins)
const ensureTenantId = async (req) => {
  // Priority: 1. Header (for superadmin), 2. req.tenantId (from middleware), 3. user.tenantId
  if (req.headers['x-tenant-id']) {
    return req.headers['x-tenant-id'];
  }
  if (req.tenantId) {
    return req.tenantId;
  }
  if (req.user && req.user.tenantId) {
    return req.user.tenantId;
  }
  // If no tenantId found, throw error (all admins must have tenantId)
  throw new Error('Tenant ID is required. All settings must be associated with a tenant.');
};

// Helper function to transform old format (instagramUrl, facebookUrl) to new format (socialMedia.instagram, socialMedia.facebook)
const transformSocialMediaFormat = (data) => {
  const transformed = { ...data };
  
  // If old format exists, transform to new format
  if (data.instagramUrl || data.facebookUrl || data.twitterUrl || data.linkedinUrl) {
    if (!transformed.socialMedia) {
      transformed.socialMedia = {};
    }
    
    if (data.instagramUrl) {
      transformed.socialMedia.instagram = data.instagramUrl;
      delete transformed.instagramUrl;
    }
    if (data.facebookUrl) {
      transformed.socialMedia.facebook = data.facebookUrl;
      delete transformed.facebookUrl;
    }
    if (data.twitterUrl) {
      transformed.socialMedia.twitter = data.twitterUrl;
      delete transformed.twitterUrl;
    }
    if (data.linkedinUrl) {
      transformed.socialMedia.linkedin = data.linkedinUrl;
      delete transformed.linkedinUrl;
    }
  }
  
  return transformed;
};

// Helper function to transform new format back to old format for admin panel compatibility
const transformToOldFormat = (data) => {
  const transformed = { ...data };
  
  // If new format exists, also add old format for backward compatibility
  if (data.socialMedia) {
    if (data.socialMedia.instagram) {
      transformed.instagramUrl = data.socialMedia.instagram;
    }
    if (data.socialMedia.facebook) {
      transformed.facebookUrl = data.socialMedia.facebook;
    }
    if (data.socialMedia.twitter) {
      transformed.twitterUrl = data.socialMedia.twitter;
    }
    if (data.socialMedia.linkedin) {
      transformed.linkedinUrl = data.socialMedia.linkedin;
    }
  }
  
  return transformed;
};

// @route   GET /api/settings
// @desc    Get settings (Admin or Tenant Admin) - Uses tenant-specific database
// @access  Private (Admin or Tenant Admin)
router.get('/', protect, setTenantContext, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Ensure tenantId exists for all admins
    const tenantId = await ensureTenantId(req);
    
    console.log('[Settings] Fetching settings for tenant:', tenantId);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    
    // Get settings from tenant database (only one settings document per tenant DB)
    let settings = await Settings.findOne();
    
    // If no settings exist, create default one
    if (!settings) {
      console.log('[Settings] No settings found, creating default settings for tenant:', tenantId);
      settings = await Settings.create({
        companyName: ''
      });
      console.log('[Settings] Created new settings for tenant:', tenantId);
    } else {
      console.log('[Settings] Found settings for tenant:', tenantId);
    }
    
    // Generate pre-signed URL for logo if exists
    let processedSettings = settings.toObject ? settings.toObject() : settings;
    if (settings.logo) {
      try {
        const preSignedUrl = await getPreSignedURLFromURL(settings.logo, 86400);
        processedSettings.logo = preSignedUrl;
      } catch (error) {
        console.error('[Settings] Error processing logo:', error);
      }
    }
    
    // Transform to old format for admin panel compatibility
    processedSettings = transformToOldFormat(processedSettings);
    
    // Mask Razorpay key secret for security (show only last 4 characters)
    if (processedSettings.paymentApi && processedSettings.paymentApi.razorpayKeySecret) {
      const secret = processedSettings.paymentApi.razorpayKeySecret;
      if (secret.length > 4) {
        processedSettings.paymentApi.razorpayKeySecret = '••••••••' + secret.slice(-4);
      } else {
        processedSettings.paymentApi.razorpayKeySecret = '••••';
      }
    }
    
    // Mask SMTP password for security (show only last 4 characters)
    if (processedSettings.smtp && processedSettings.smtp.password) {
      const password = processedSettings.smtp.password;
      if (password.length > 4) {
        processedSettings.smtp.password = '••••••••' + password.slice(-4);
      } else {
        processedSettings.smtp.password = '••••';
      }
    }
    
    res.json({
      success: true,
      data: processedSettings
    });
  } catch (error) {
    console.error('[Settings] Error fetching settings:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/settings
// @desc    Update settings - Uses tenant-specific database
// @access  Private (Admin or Tenant Admin)
router.put('/', protect, setTenantContext, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Ensure tenantId exists for all admins
    const tenantId = await ensureTenantId(req);
    
    console.log('[Settings] Updating settings for tenant:', tenantId);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    
    // Find existing settings to handle masked passwords/key secrets
    let existingSettings = await Settings.findOne();
    
    // Handle masked passwords/key secrets BEFORE processing update
    if (req.body.paymentApi) {
      if (!req.body.paymentApi.razorpayKeySecret || req.body.paymentApi.razorpayKeySecret.startsWith('••••')) {
        // Keep existing key secret if masked or empty
        if (existingSettings && existingSettings.paymentApi && existingSettings.paymentApi.razorpayKeySecret) {
          req.body.paymentApi.razorpayKeySecret = existingSettings.paymentApi.razorpayKeySecret;
          console.log('[Settings] Preserved existing Razorpay key secret for tenant:', tenantId);
        } else {
          // If no existing secret and masked/empty provided, remove it from update
          delete req.body.paymentApi.razorpayKeySecret;
        }
      }
    }
    
    if (req.body.smtp) {
      if (!req.body.smtp.password || req.body.smtp.password.startsWith('••••')) {
        // Keep existing password if masked or empty
        if (existingSettings && existingSettings.smtp && existingSettings.smtp.password) {
          req.body.smtp.password = existingSettings.smtp.password;
          console.log('[Settings] Preserved existing SMTP password for tenant:', tenantId);
        } else {
          // If no existing password and masked/empty provided, remove it from update
          delete req.body.smtp.password;
        }
      }
    }
    
    // Transform old format social media URLs to new format
    const transformedData = transformSocialMediaFormat(req.body);
    
    // Remove tenantId from transformedData (not needed in tenant DB)
    delete transformedData.tenantId;
    
    // Log all fields being saved for debugging
    console.log('[Settings] 📝 Fields received in request:', Object.keys(transformedData));
    console.log('[Settings] 📦 Nested objects check:', {
      hasAddress: !!transformedData.address,
      hasPaymentApi: !!transformedData.paymentApi,
      hasSmtp: !!transformedData.smtp,
      hasShipping: !!transformedData.shipping,
      hasStatistics: !!transformedData.statistics,
      hasOurStory: !!transformedData.ourStory,
      hasJoinOurJourney: !!transformedData.joinOurJourney,
      hasBusinessHours: !!transformedData.businessHours,
      hasSocialMedia: !!transformedData.socialMedia
    });
    
    let settings;
    
    if (!existingSettings) {
      // Create new settings if doesn't exist
      settings = await Settings.create(transformedData);
      console.log('[Settings] Created new settings for tenant:', tenantId);
    } else {
      // Update existing TenantSettings
      // Merge nested objects instead of replacing them
      const updateData = { ...transformedData };
      
      // Merge nested objects properly
      if (updateData.address && existingSettings.address) {
        updateData.address = { ...existingSettings.address, ...updateData.address };
      }
      if (updateData.paymentApi && existingSettings.paymentApi) {
        updateData.paymentApi = { ...existingSettings.paymentApi, ...updateData.paymentApi };
      }
      if (updateData.smtp && existingSettings.smtp) {
        updateData.smtp = { ...existingSettings.smtp, ...updateData.smtp };
      }
      // Deep merge shipping object with all nested fields
      if (updateData.shipping && existingSettings.shipping) {
        updateData.shipping = {
          ...existingSettings.shipping,
          ...updateData.shipping,
          // Deep merge originAddress
          originAddress: updateData.shipping.originAddress && existingSettings.shipping.originAddress
            ? { ...existingSettings.shipping.originAddress, ...updateData.shipping.originAddress }
            : (updateData.shipping.originAddress || existingSettings.shipping.originAddress),
          // Deep merge pricingRules
          pricingRules: updateData.shipping.pricingRules && existingSettings.shipping.pricingRules
            ? {
                ...existingSettings.shipping.pricingRules,
                ...updateData.shipping.pricingRules,
                // Deep merge weightBased
                weightBased: updateData.shipping.pricingRules.weightBased && existingSettings.shipping.pricingRules.weightBased
                  ? { ...existingSettings.shipping.pricingRules.weightBased, ...updateData.shipping.pricingRules.weightBased }
                  : (updateData.shipping.pricingRules.weightBased || existingSettings.shipping.pricingRules.weightBased),
                // Deep merge sizeBased (preserve tiers array if not provided)
                sizeBased: updateData.shipping.pricingRules.sizeBased && existingSettings.shipping.pricingRules.sizeBased
                  ? {
                      ...existingSettings.shipping.pricingRules.sizeBased,
                      ...updateData.shipping.pricingRules.sizeBased,
                      // Preserve tiers array if not in update, or use update if provided
                      tiers: updateData.shipping.pricingRules.sizeBased.tiers !== undefined
                        ? updateData.shipping.pricingRules.sizeBased.tiers
                        : existingSettings.shipping.pricingRules.sizeBased.tiers
                    }
                  : (updateData.shipping.pricingRules.sizeBased || existingSettings.shipping.pricingRules.sizeBased),
                // Deep merge distanceBased
                distanceBased: updateData.shipping.pricingRules.distanceBased && existingSettings.shipping.pricingRules.distanceBased
                  ? { ...existingSettings.shipping.pricingRules.distanceBased, ...updateData.shipping.pricingRules.distanceBased }
                  : (updateData.shipping.pricingRules.distanceBased || existingSettings.shipping.pricingRules.distanceBased)
              }
            : (updateData.shipping.pricingRules || existingSettings.shipping.pricingRules),
          // Deep merge information
          information: updateData.shipping.information && existingSettings.shipping.information
            ? { ...existingSettings.shipping.information, ...updateData.shipping.information }
            : (updateData.shipping.information || existingSettings.shipping.information)
        };
      }
      if (updateData.socialMedia && existingSettings.socialMedia) {
        updateData.socialMedia = { ...existingSettings.socialMedia, ...updateData.socialMedia };
      }
      // Merge ourStory, statistics, and joinOurJourney nested objects
      if (updateData.ourStory && existingSettings.ourStory) {
        updateData.ourStory = { ...existingSettings.ourStory, ...updateData.ourStory };
      }
      if (updateData.statistics && existingSettings.statistics) {
        updateData.statistics = { ...existingSettings.statistics, ...updateData.statistics };
      }
      if (updateData.joinOurJourney && existingSettings.joinOurJourney) {
        updateData.joinOurJourney = { ...existingSettings.joinOurJourney, ...updateData.joinOurJourney };
      }
      if (updateData.businessHours && existingSettings.businessHours) {
        updateData.businessHours = { ...existingSettings.businessHours, ...updateData.businessHours };
      }
      
      // Remove tenantId from updateData (not needed in tenant DB)
      delete updateData.tenantId;
      
      settings = await Settings.findOneAndUpdate(
        {},
        updateData,
        { new: true, runValidators: true, upsert: true }
      );
      console.log('[Settings] Updated settings for tenant:', tenantId);
      console.log('[Settings] Updated top-level fields:', Object.keys(updateData).filter(k => k !== 'tenantId'));
      console.log('[Settings] Nested fields updated:', {
        address: !!updateData.address,
        paymentApi: !!updateData.paymentApi,
        smtp: !!updateData.smtp,
        shipping: !!updateData.shipping,
        statistics: !!updateData.statistics,
        ourStory: !!updateData.ourStory,
        joinOurJourney: !!updateData.joinOurJourney,
        businessHours: !!updateData.businessHours,
        socialMedia: !!updateData.socialMedia
      });
      
      // Verify saved data after update
      const savedSettings = await Settings.findOne();
      if (savedSettings) {
        console.log('[Settings] ✅ Verification - Key saved fields:', {
          companyName: savedSettings.companyName || 'EMPTY',
          email: savedSettings.email || 'EMPTY',
          addressStreet: savedSettings.address?.street || 'EMPTY',
          addressCity: savedSettings.address?.city || 'EMPTY',
          paymentKeyId: savedSettings.paymentApi?.razorpayKeyId ? 'SET' : 'EMPTY',
          smtpEnabled: savedSettings.smtp?.enabled || false,
          smtpHost: savedSettings.smtp?.host || 'EMPTY',
          shippingBasePrice: savedSettings.shipping?.pricingRules?.basePrice || 'EMPTY',
          shippingFreeThreshold: savedSettings.shipping?.pricingRules?.freeShippingThreshold || 'EMPTY',
          statisticsHappyCustomers: savedSettings.statistics?.happyCustomers || 'EMPTY',
          ourStoryP1: savedSettings.ourStory?.paragraph1 ? 'SET' : 'EMPTY',
          joinOurJourneyHeading: savedSettings.joinOurJourney?.heading || 'EMPTY'
        });
      }
    }
    
    // Generate pre-signed URL for logo if exists
    let processedSettings = settings.toObject ? settings.toObject() : settings;
    if (settings.logo) {
      try {
        const preSignedUrl = await getPreSignedURLFromURL(settings.logo, 86400);
        processedSettings.logo = preSignedUrl;
      } catch (error) {
        console.error('[Settings] Error processing logo:', error);
      }
    }
    
    // Transform to old format for admin panel compatibility
    processedSettings = transformToOldFormat(processedSettings);
    
    // Mask Razorpay key secret for security (show only last 4 characters)
    if (processedSettings.paymentApi && processedSettings.paymentApi.razorpayKeySecret) {
      const secret = processedSettings.paymentApi.razorpayKeySecret;
      if (secret.length > 4) {
        processedSettings.paymentApi.razorpayKeySecret = '••••••••' + secret.slice(-4);
      } else {
        processedSettings.paymentApi.razorpayKeySecret = '••••';
      }
    }
    
    // Mask SMTP password for security (show only last 4 characters)
    if (processedSettings.smtp && processedSettings.smtp.password) {
      const password = processedSettings.smtp.password;
      if (password.length > 4) {
        processedSettings.smtp.password = '••••••••' + password.slice(-4);
      } else {
        processedSettings.smtp.password = '••••';
      }
    }
    
    // Ensure tenantId is included in response
    if (!processedSettings.tenantId) {
      processedSettings.tenantId = tenantId;
    }
    
    res.json({
      success: true,
      data: processedSettings,
      message: 'Settings updated successfully'
    });
  } catch (error) {
    console.error('[Settings] Error updating settings:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// ==========================================
// Theme Configuration Routes (Tenant Admin)
// ==========================================

// Default theme configuration
const DEFAULT_THEME_CONFIG = {
  light: {
    primary: '#1976D2',
    secondary: '#424242',
    accent: '#FF4081',
    background: '#FFFFFF',
    surface: '#FFFFFF',
    error: '#B00020',
    onPrimary: '#FFFFFF',
    onSecondary: '#FFFFFF',
    onBackground: '#000000',
    onSurface: '#000000',
    onError: '#FFFFFF'
  },
  dark: {
    primary: '#BB86FC',
    secondary: '#03DAC6',
    accent: '#FF4081',
    background: '#121212',
    surface: '#1E1E1E',
    error: '#CF6679',
    onPrimary: '#000000',
    onSecondary: '#000000',
    onBackground: '#FFFFFF',
    onSurface: '#FFFFFF',
    onError: '#000000'
  },
  typography: {
    fontFamily: 'Roboto',
    headingFontFamily: 'Roboto',
    fontSizeSmall: 12,
    fontSizeMedium: 14,
    fontSizeLarge: 18,
    fontSizeXLarge: 22,
    fontSizeHeading: 24,
    fontSizeDisplay: 32
  },
  button: {
    color: '#1976D2',
    textColor: '#FFFFFF',
    disabledColor: '#BDBDBD',
    disabledTextColor: '#757575',
    borderRadius: 8,
    elevation: 2
  },
  spacing: {
    xs: 4,
    small: 8,
    medium: 16,
    large: 24,
    xl: 32,
    xxl: 48
  },
  borderRadius: {
    small: 4,
    medium: 8,
    large: 12,
    xl: 16,
    round: 999
  },
  elevation: 2,
  isDarkModeEnabled: true,
  defaultThemeMode: 'system'
};

// Helper function to merge theme with defaults
const mergeThemeWithDefaults = (theme) => {
  if (!theme) return DEFAULT_THEME_CONFIG;
  
  return {
    light: { ...DEFAULT_THEME_CONFIG.light, ...(theme.light || {}) },
    dark: { ...DEFAULT_THEME_CONFIG.dark, ...(theme.dark || {}) },
    typography: { ...DEFAULT_THEME_CONFIG.typography, ...(theme.typography || {}) },
    button: { ...DEFAULT_THEME_CONFIG.button, ...(theme.button || {}) },
    spacing: { ...DEFAULT_THEME_CONFIG.spacing, ...(theme.spacing || {}) },
    borderRadius: { ...DEFAULT_THEME_CONFIG.borderRadius, ...(theme.borderRadius || {}) },
    elevation: theme.elevation !== undefined ? theme.elevation : DEFAULT_THEME_CONFIG.elevation,
    isDarkModeEnabled: theme.isDarkModeEnabled !== undefined ? theme.isDarkModeEnabled : DEFAULT_THEME_CONFIG.isDarkModeEnabled,
    defaultThemeMode: theme.defaultThemeMode || DEFAULT_THEME_CONFIG.defaultThemeMode
  };
};

// @route   GET /api/settings/theme
// @desc    Get theme configuration (Tenant Admin) - Uses tenant-specific database
// @access  Private (Admin or Tenant Admin)
router.get('/theme', protect, setTenantContext, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Ensure tenantId exists
    const tenantId = await ensureTenantId(req);
    
    console.log('[Settings/Theme] Fetching theme for tenant:', tenantId);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    
    // Find settings from tenant database
    let settings = await Settings.findOne();
    
    // If no settings exist, create default
    if (!settings) {
      settings = await Settings.create({
        companyName: ''
      });
    }
    
    // Return theme config merged with defaults
    const themeConfig = mergeThemeWithDefaults(settings.themeConfig);
    
    res.json({
      success: true,
      data: themeConfig
    });
  } catch (error) {
    console.error('[Settings/Theme] Error fetching theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching theme configuration',
      error: error.message
    });
  }
});

// @route   PUT /api/settings/theme
// @desc    Update theme configuration (Tenant Admin)
// @access  Private (Admin or Tenant Admin)
router.put('/theme', protect, setTenantContext, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Ensure tenantId exists
    const tenantId = await ensureTenantId(req);
    const { themeConfig } = req.body;
    
    if (!themeConfig) {
      return res.status(400).json({
        success: false,
        message: 'Theme configuration is required'
      });
    }
    
    console.log('[Settings/Theme] Updating theme for tenant:', tenantId);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    
    // Find or create settings
    let settings = await Settings.findOne();
    
    if (!settings) {
      settings = await Settings.create({
        companyName: '',
        themeConfig
      });
    } else {
      // Update existing settings with deep merge
      const existingTheme = settings.themeConfig || {};
      
      settings.themeConfig = {
        light: { ...existingTheme.light, ...(themeConfig.light || {}) },
        dark: { ...existingTheme.dark, ...(themeConfig.dark || {}) },
        typography: { ...existingTheme.typography, ...(themeConfig.typography || {}) },
        button: { ...existingTheme.button, ...(themeConfig.button || {}) },
        spacing: { ...existingTheme.spacing, ...(themeConfig.spacing || {}) },
        borderRadius: { ...existingTheme.borderRadius, ...(themeConfig.borderRadius || {}) },
        elevation: themeConfig.elevation !== undefined ? themeConfig.elevation : existingTheme.elevation,
        isDarkModeEnabled: themeConfig.isDarkModeEnabled !== undefined ? themeConfig.isDarkModeEnabled : existingTheme.isDarkModeEnabled,
        defaultThemeMode: themeConfig.defaultThemeMode || existingTheme.defaultThemeMode
      };
      
      await settings.save();
    }
    
    console.log('[Settings/Theme] Theme updated for tenant:', tenantId);
    
    // Return merged theme
    const mergedTheme = mergeThemeWithDefaults(settings.themeConfig);
    
    res.json({
      success: true,
      message: 'Theme configuration updated successfully',
      data: mergedTheme
    });
  } catch (error) {
    console.error('[Settings/Theme] Error updating theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating theme configuration',
      error: error.message
    });
  }
});

// @route   POST /api/settings/theme/reset
// @desc    Reset theme to defaults (Tenant Admin) - Uses tenant-specific database
// @access  Private (Admin or Tenant Admin)
router.post('/theme/reset', protect, setTenantContext, authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    // Ensure tenantId exists
    const tenantId = await ensureTenantId(req);
    
    console.log('[Settings/Theme] Resetting theme for tenant:', tenantId);
    
    // Get tenant database connection
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    
    // Find settings
    const settings = await Settings.findOne();
    
    if (!settings) {
      return res.status(404).json({
        success: false,
        message: 'Settings not found'
      });
    }
    
    // Reset theme to defaults
    settings.themeConfig = DEFAULT_THEME_CONFIG;
    await settings.save();
    
    console.log('[Settings/Theme] Theme reset for tenant:', tenantId);
    
    res.json({
      success: true,
      message: 'Theme reset to defaults successfully',
      data: DEFAULT_THEME_CONFIG
    });
  } catch (error) {
    console.error('[Settings/Theme] Error resetting theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error resetting theme',
      error: error.message
    });
  }
});

// @route   GET /api/settings/theme/defaults
// @desc    Get default theme configuration (Tenant Admin)
// @access  Private (Admin or Tenant Admin)
router.get('/theme/defaults', protect, setTenantContext, authorize('admin', 'tenant_admin'), async (req, res) => {
  res.json({
    success: true,
    data: DEFAULT_THEME_CONFIG
  });
});

module.exports = router;
