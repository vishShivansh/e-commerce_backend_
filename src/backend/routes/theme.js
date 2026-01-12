const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const TenantSettings = require('../models/TenantSettings');
const FRONTEND_THEMES = require('../config/themes');

const router = express.Router();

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
const mergeWithDefaults = (theme) => {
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

// ==========================================
// SuperAdmin Routes (Protected)
// ==========================================

/**
 * @route   GET /api/theme/saas/tenants/:id
 * @desc    Get tenant theme configuration (SuperAdmin)
 * @access  SuperAdmin
 */
router.get('/saas/tenants/:id', protect, authorize('superadmin'), async (req, res) => {
  try {
    const tenantId = req.params.id;
    
    // Find tenant
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Find tenant settings
    let settings = await TenantSettings.findOne({ tenantId });
    
    // If no settings exist, create default
    if (!settings) {
      settings = await TenantSettings.create({
        tenantId,
        companyName: tenant.name
      });
      
      // Link to tenant
      await Tenant.findByIdAndUpdate(tenantId, { settings: settings._id });
    }
    
    // Return theme config merged with defaults
    const themeConfig = mergeWithDefaults(settings.themeConfig);
    
    res.json({
      success: true,
      data: {
        tenantId,
        tenantName: tenant.name,
        themeConfig
      }
    });
  } catch (error) {
    console.error('[Theme] Error fetching tenant theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching tenant theme',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/theme/saas/tenants/:id
 * @desc    Update tenant theme configuration (SuperAdmin)
 * @access  SuperAdmin
 */
router.put('/saas/tenants/:id', protect, authorize('superadmin'), async (req, res) => {
  try {
    const tenantId = req.params.id;
    const { themeConfig } = req.body;
    
    if (!themeConfig) {
      return res.status(400).json({
        success: false,
        message: 'Theme configuration is required'
      });
    }
    
    // Find tenant
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Find or create tenant settings
    let settings = await TenantSettings.findOne({ tenantId });
    
    if (!settings) {
      settings = await TenantSettings.create({
        tenantId,
        companyName: tenant.name,
        themeConfig
      });
      
      // Link to tenant
      await Tenant.findByIdAndUpdate(tenantId, { settings: settings._id });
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
    
    console.log('[Theme] Updated theme for tenant:', tenant.name);
    
    // Return merged theme
    const mergedTheme = mergeWithDefaults(settings.themeConfig);
    
    res.json({
      success: true,
      message: 'Theme configuration updated successfully',
      data: {
        tenantId,
        tenantName: tenant.name,
        themeConfig: mergedTheme
      }
    });
  } catch (error) {
    console.error('[Theme] Error updating tenant theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating tenant theme',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/theme/saas/tenants/:id/reset
 * @desc    Reset tenant theme to defaults (SuperAdmin)
 * @access  SuperAdmin
 */
router.post('/saas/tenants/:id/reset', protect, authorize('superadmin'), async (req, res) => {
  try {
    const tenantId = req.params.id;
    
    // Find tenant
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Find tenant settings
    const settings = await TenantSettings.findOne({ tenantId });
    
    if (!settings) {
      return res.status(404).json({
        success: false,
        message: 'Tenant settings not found'
      });
    }
    
    // Reset theme to defaults
    settings.themeConfig = DEFAULT_THEME_CONFIG;
    await settings.save();
    
    console.log('[Theme] Reset theme to defaults for tenant:', tenant.name);
    
    res.json({
      success: true,
      message: 'Theme reset to defaults successfully',
      data: {
        tenantId,
        tenantName: tenant.name,
        themeConfig: DEFAULT_THEME_CONFIG
      }
    });
  } catch (error) {
    console.error('[Theme] Error resetting tenant theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error resetting tenant theme',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/theme/defaults
 * @desc    Get default theme configuration
 * @access  SuperAdmin
 */
router.get('/defaults', protect, authorize('superadmin'), async (req, res) => {
  res.json({
    success: true,
    data: DEFAULT_THEME_CONFIG
  });
});

// ==========================================
// Frontend Theme Selection Routes
// ==========================================

/**
 * @route   GET /api/theme/saas/tenants/:id/frontend-themes
 * @desc    Get available frontend themes and current selection
 * @access  SuperAdmin
 */
router.get('/saas/tenants/:id/frontend-themes', protect, authorize('superadmin'), async (req, res) => {
  try {
    const tenantId = req.params.id;
    
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    let settings = await TenantSettings.findOne({ tenantId });
    if (!settings) {
      settings = await TenantSettings.create({
        tenantId,
        companyName: tenant.name,
        selectedFrontendTheme: 'MODERN_ART'
      });
      await Tenant.findByIdAndUpdate(tenantId, { settings: settings._id });
    }
    
    const selectedTheme = settings.selectedFrontendTheme || 'MODERN_ART';
    const themesList = Object.values(FRONTEND_THEMES);
    
    res.json({
      success: true,
      data: {
        themes: themesList,
        selectedTheme,
        currentTheme: FRONTEND_THEMES[selectedTheme]
      }
    });
  } catch (error) {
    console.error('[Theme] Error fetching frontend themes:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching frontend themes',
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/theme/saas/tenants/:id/frontend-theme
 * @desc    Select frontend theme for tenant
 * @access  SuperAdmin
 */
router.put('/saas/tenants/:id/frontend-theme', protect, authorize('superadmin'), async (req, res) => {
  try {
    const tenantId = req.params.id;
    const { themeCode } = req.body;
    
    if (!themeCode || !FRONTEND_THEMES[themeCode]) {
      return res.status(400).json({
        success: false,
        message: 'Invalid theme code'
      });
    }
    
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    let settings = await TenantSettings.findOne({ tenantId });
    if (!settings) {
      settings = await TenantSettings.create({
        tenantId,
        companyName: tenant.name,
        selectedFrontendTheme: themeCode
      });
      await Tenant.findByIdAndUpdate(tenantId, { settings: settings._id });
    } else {
      settings.selectedFrontendTheme = themeCode;
      await settings.save();
    }
    
    res.json({
      success: true,
      message: 'Frontend theme updated successfully',
      data: {
        tenantId,
        selectedTheme: themeCode,
        theme: FRONTEND_THEMES[themeCode]
      }
    });
  } catch (error) {
    console.error('[Theme] Error updating frontend theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating frontend theme',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/theme/public/frontend
 * @desc    Get selected frontend theme for public access (user-facing frontend)
 * @access  Public
 */
router.get('/public/frontend', async (req, res) => {
  try {
    // Helper to get tenant from request (similar to public routes)
    const getTenantFromRequest = async () => {
      try {
        // Check for path-based tenant first (via X-Tenant-Identifier header)
        const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
        
        if (xTenantIdentifier) {
          const tenant = await Tenant.findOne({
            subdomain: xTenantIdentifier.toLowerCase().trim(),
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
          
          if (tenant) {
            return tenant;
          }
        }
        
        // Get hostname from various sources
        let hostname = req.get('host') || req.headers.host || '';
        const xFrontendHost = req.get('x-frontend-host') || req.headers['x-frontend-host'] || '';
        const origin = req.get('origin') || req.get('referer') || req.headers.origin || req.headers.referer || '';
        
        if (xFrontendHost) {
          if (!xFrontendHost.includes(':')) {
            const hostPort = req.get('host')?.includes(':') ? `:${req.get('host').split(':')[1]}` : '';
            hostname = xFrontendHost + hostPort;
          } else {
            hostname = xFrontendHost;
          }
        } else if (origin) {
          try {
            const originUrl = new URL(origin);
            hostname = originUrl.hostname + (originUrl.port ? `:${originUrl.port}` : '');
          } catch (e) {
            // Continue with original hostname
          }
        }
        
        const hostnameWithoutPort = hostname.split(':')[0];
        const subdomain = hostnameWithoutPort.split('.')[0];
        
        let tenant = null;
        
        // Try custom domain first
        if (hostnameWithoutPort && !hostnameWithoutPort.includes('localhost') && hostnameWithoutPort !== '127.0.0.1') {
          tenant = await Tenant.findOne({ 
            customDomain: hostnameWithoutPort.toLowerCase(),
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
          
          if (tenant) {
            return tenant;
          }
        }
        
        // Try subdomain
        if (!tenant && subdomain && subdomain !== 'localhost' && subdomain !== '127' && subdomain !== 'www') {
          tenant = await Tenant.findOne({ 
            subdomain: subdomain.toLowerCase(),
            status: { $in: ['active', 'trial'] }
          }).select('_id name subdomain status customDomain');
          
          if (tenant) {
            return tenant;
          }
        }
        
        return null;
      } catch (error) {
        console.error('[Theme] Error getting tenant from request:', error);
        return null;
      }
    };
    
    const tenant = await getTenantFromRequest();
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    const settings = await TenantSettings.findOne({ tenantId: tenant._id });
    const themeCode = settings?.selectedFrontendTheme || 'MODERN_ART';
    const theme = FRONTEND_THEMES[themeCode] || FRONTEND_THEMES.MODERN_ART;
    
    res.json({
      success: true,
      data: {
        themeCode,
        theme: theme.config,
        themeName: theme.name
      }
    });
  } catch (error) {
    console.error('[Theme] Error fetching public frontend theme:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching theme',
      error: error.message
    });
  }
});

module.exports = router;
module.exports.DEFAULT_THEME_CONFIG = DEFAULT_THEME_CONFIG;
module.exports.mergeWithDefaults = mergeWithDefaults;

