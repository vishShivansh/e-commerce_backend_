const express = require('express');
const axios = require('axios');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const { MAIN_BACKEND_URL } = require('../config/urls');

const router = express.Router();

// OAuth callback GET route must be public (called by OAuth providers via redirect)
// Define it before auth middleware
const handleOAuthCallbackGet = async (req, res) => {
  try {
    const { platform } = req.params;
    const { code, error, state } = req.query;

    if (error) {
      return res.send(`
        <html>
          <head><title>Authorization Failed</title></head>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({
                  type: 'OAUTH_CALLBACK',
                  platform: '${platform}',
                  error: '${error}'
                }, '*');
              }
              setTimeout(() => window.close(), 2000);
            </script>
            <p style="text-align: center; padding: 20px; font-family: Arial; color: red;">
              ❌ Authorization failed: ${error}
            </p>
          </body>
        </html>
      `);
    }

    if (!code) {
      return res.send(`
        <html>
          <head><title>Authorization Failed</title></head>
          <body>
            <p>No authorization code received.</p>
          </body>
        </html>
      `);
    }

    // Get tenant from request for OAuth callback
    // Try to get tenantId from state parameter or query
    // Note: 'state' is already destructured from req.query on line 16
    let tenantId = null;
    
    // Try to extract tenantId from state if it contains it
    if (state.includes('tenantId=')) {
      const match = state.match(/tenantId=([^&]+)/);
      if (match) {
        tenantId = match[1];
      }
    }
    
    // If no tenantId in state, try to get from request headers
    if (!tenantId) {
      const Tenant = require('../models/Tenant');
      const xTenantIdentifier = req.get('x-tenant-identifier') || req.headers['x-tenant-identifier'] || '';
      if (xTenantIdentifier) {
        const tenant = await Tenant.findOne({
          subdomain: xTenantIdentifier.toLowerCase().trim(),
          status: { $in: ['active', 'trial'] }
        }).select('_id');
        if (tenant) {
          tenantId = tenant._id.toString();
        }
      }
    }
    
    if (!tenantId) {
      return res.send(`
        <html>
          <head><title>Error</title></head>
          <body>
            <p>Tenant not found. Please ensure you're accessing from the correct tenant URL.</p>
          </body>
        </html>
      `);
    }
    
    const tenant = { _id: tenantId };
    if (!tenant) {
      return res.send(`
        <html>
          <head><title>Error</title></head>
          <body>
            <p>Tenant not found</p>
          </body>
        </html>
      `);
    }
    
    // Get tenant database connection
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createAIConfigModel } = require('../models/tenantModels');
    const tenantConnection = await getTenantConnection(tenant._id);
    const AIConfig = createAIConfigModel(tenantConnection);
    
    const config = await AIConfig.getConfig();

    if (platform === 'meta') {
      const redirectUri = `${MAIN_BACKEND_URL}/api/ai-config/meta/oauth-callback`;
      // Using latest Graph API version for token exchange
      const tokenUrl = `https://graph.facebook.com/v24.0/oauth/access_token?client_id=${config.meta.appId}&client_secret=${config.meta.appSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&code=${code}`;

      try {
        const tokenResponse = await axios.get(tokenUrl);
        const { access_token } = tokenResponse.data;

        config.meta.accessToken = access_token;
        await config.save();

        res.send(`
          <html>
            <head><title>Authorization Successful</title></head>
            <body>
              <script>
                if (window.opener) {
                  window.opener.postMessage({
                    type: 'OAUTH_CALLBACK',
                    platform: 'meta',
                    code: '${code}',
                    success: true
                  }, '*');
                }
                setTimeout(() => window.close(), 1000);
              </script>
              <p style="text-align: center; padding: 20px; font-family: Arial;">
                ✅ Authorization successful!<br/>
                This window will close automatically...
              </p>
            </body>
          </html>
        `);
      } catch (error) {
        res.send(`
          <html>
            <head><title>Authorization Failed</title></head>
            <body>
              <script>
                if (window.opener) {
                  window.opener.postMessage({
                    type: 'OAUTH_CALLBACK',
                    platform: 'meta',
                    error: '${(error.response?.data?.error?.message || error.message).replace(/'/g, "\\'")}'
                  }, '*');
                }
                setTimeout(() => window.close(), 2000);
              </script>
              <p style="text-align: center; padding: 20px; font-family: Arial; color: red;">
                ❌ Authorization failed<br/>
                ${error.response?.data?.error?.message || error.message}
              </p>
            </body>
          </html>
        `);
      }
    } else if (platform === 'google') {
      const redirectUri = config.google.redirectUri || `${MAIN_BACKEND_URL}/api/ai-config/google/oauth-callback`;
      const tokenUrl = 'https://oauth2.googleapis.com/token';

      try {
        const tokenResponse = await axios.post(tokenUrl, {
          client_id: config.google.clientId,
          client_secret: config.google.clientSecret,
          code: code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri
        });

        const { refresh_token } = tokenResponse.data;

        config.google.refreshToken = refresh_token;
        await config.save();

        res.send(`
          <html>
            <head><title>Authorization Successful</title></head>
            <body>
              <script>
                if (window.opener) {
                  window.opener.postMessage({
                    type: 'OAUTH_CALLBACK',
                    platform: 'google',
                    code: '${code}',
                    success: true
                  }, '*');
                }
                setTimeout(() => window.close(), 1000);
              </script>
              <p style="text-align: center; padding: 20px; font-family: Arial;">
                ✅ Authorization successful!<br/>
                This window will close automatically...
              </p>
            </body>
          </html>
        `);
      } catch (error) {
        res.send(`
          <html>
            <head><title>Authorization Failed</title></head>
            <body>
              <script>
                if (window.opener) {
                  window.opener.postMessage({
                    type: 'OAUTH_CALLBACK',
                    platform: 'google',
                    error: '${(error.response?.data?.error || error.message).replace(/'/g, "\\'")}'
                  }, '*');
                }
                setTimeout(() => window.close(), 2000);
              </script>
              <p style="text-align: center; padding: 20px; font-family: Arial; color: red;">
                ❌ Authorization failed<br/>
                ${error.response?.data?.error || error.message}
              </p>
            </body>
          </html>
        `);
      }
    }
  } catch (error) {
    console.error('Error handling OAuth callback:', error);
    res.send(`
      <html>
        <head><title>Error</title></head>
        <body>
          <p>An error occurred: ${error.message}</p>
        </body>
      </html>
    `);
  }
};

// Public OAuth callback route (must be before auth middleware)
router.get('/:platform/oauth-callback', handleOAuthCallbackGet);

// All other routes require authentication, tenant context, database switching, subscription check, and module access
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
router.use(checkModuleAccess('AI_CHATBOT')); // Check if AI_CHATBOT module is enabled
router.use(authorize('admin', 'tenant_admin'));

// @route   GET /api/ai-config
// @desc    Get AI configuration
// @access  Private/Admin
router.get('/', async (req, res) => {
  try {
    const AIConfig = req.models.AIConfig;
    const config = await AIConfig.getConfig();
    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    console.error('Error fetching AI config:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/ai-config/:platform
// @desc    Update platform configuration
// @access  Private/Admin
router.put('/:platform', async (req, res) => {
  try {
    const { platform } = req.params;
    const validPlatforms = ['whatsapp', 'meta', 'google', 'openrouter'];

    if (!validPlatforms.includes(platform.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid platform. Must be one of: whatsapp, meta, google, openrouter'
      });
    }

    const AIConfig = req.models.AIConfig;
    const config = await AIConfig.getConfig();
    config[platform] = { ...config[platform], ...req.body };
    await config.save();

    // Update environment variables in automation service (if running)
    // This is optional - you can also read from database in automation service

    res.json({
      success: true,
      message: `${platform} configuration updated successfully`,
      data: config[platform]
    });
  } catch (error) {
    console.error('Error updating AI config:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/ai-config/:platform/oauth-url
// @desc    Get OAuth authorization URL for platform
// @access  Private/Admin
router.get('/:platform/oauth-url', async (req, res) => {
  try {
    const { platform } = req.params;
    const AIConfig = req.models.AIConfig;
    const config = await AIConfig.getConfig();

    let authUrl = '';

    if (platform === 'meta') {
      // Meta OAuth URL
      const appId = config.meta.appId;
      const redirectUri = `${MAIN_BACKEND_URL}/api/ai-config/meta/oauth-callback`;
      const scopes = 'pages_show_list,instagram_basic,instagram_content_publish,pages_read_engagement,business_management';
      
      if (!appId) {
        return res.status(400).json({
          success: false,
          message: 'Meta App ID is required. Please configure it first.'
        });
      }

      // Using latest Graph API version for OAuth
      authUrl = `https://www.facebook.com/v24.0/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scopes}&response_type=code&state=meta_auth`;
    } else if (platform === 'google') {
      // Google OAuth URL
      const clientId = config.google.clientId;
      const redirectUri = config.google.redirectUri || `${MAIN_BACKEND_URL}/api/ai-config/google/oauth-callback`;
      const scopes = 'https://www.googleapis.com/auth/adwords';
      
      if (!clientId) {
        return res.status(400).json({
          success: false,
          message: 'Google Client ID is required. Please configure it first.'
        });
      }

      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scopes)}&access_type=offline&prompt=consent&state=google_auth`;
    } else {
      return res.status(400).json({
        success: false,
        message: 'OAuth not supported for this platform'
      });
    }

    res.json({
      success: true,
      data: {
        authUrl,
        redirectUri: platform === 'meta' 
          ? `${MAIN_BACKEND_URL}/api/ai-config/meta/oauth-callback`
          : config.google.redirectUri || `${MAIN_BACKEND_URL}/api/ai-config/google/oauth-callback`
      }
    });
  } catch (error) {
    console.error('Error getting OAuth URL:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/ai-config/:platform/oauth-callback
// @desc    Handle OAuth callback and exchange code for tokens
// @access  Private (requires auth, called after OAuth redirect)
router.post('/:platform/oauth-callback', async (req, res) => {
  try {
    const { platform } = req.params;
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: 'Authorization code is required'
      });
    }

    if (!req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Tenant context required'
      });
    }

    const config = await AIConfig.getConfig(req.tenantId);

    if (platform === 'meta') {
      // Exchange code for access token
      const redirectUri = `${MAIN_BACKEND_URL}/api/ai-config/meta/oauth-callback`;
      const tokenUrl = `https://graph.facebook.com/v18.0/oauth/access_token?client_id=${config.meta.appId}&client_secret=${config.meta.appSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&code=${code}`;

      try {
        const tokenResponse = await axios.get(tokenUrl);
        const { access_token, expires_in } = tokenResponse.data;

        // Update config with access token
        config.meta.accessToken = access_token;
        await config.save();

        // Send message to parent window (popup)
        res.send(`
          <html>
            <head><title>Authorization Successful</title></head>
            <body>
              <script>
                window.opener.postMessage({
                  type: 'OAUTH_CALLBACK',
                  platform: 'meta',
                  code: '${code}',
                  success: true
                }, '*');
                window.close();
              </script>
              <p>Authorization successful! You can close this window.</p>
            </body>
          </html>
        `);
      } catch (error) {
        console.error('Error exchanging Meta code:', error.response?.data || error.message);
        res.send(`
          <html>
            <head><title>Authorization Failed</title></head>
            <body>
              <script>
                window.opener.postMessage({
                  type: 'OAUTH_CALLBACK',
                  platform: 'meta',
                  error: '${error.response?.data?.error?.message || error.message}'
                }, '*');
                window.close();
              </script>
              <p>Authorization failed. Please try again.</p>
            </body>
          </html>
        `);
      }
    } else if (platform === 'google') {
      // Exchange code for refresh token
      const redirectUri = config.google.redirectUri || `${MAIN_BACKEND_URL}/api/ai-config/google/oauth-callback`;
      const tokenUrl = 'https://oauth2.googleapis.com/token';

      try {
        const tokenResponse = await axios.post(tokenUrl, {
          client_id: config.google.clientId,
          client_secret: config.google.clientSecret,
          code: code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri
        });

        const { access_token, refresh_token, expires_in } = tokenResponse.data;

        // Update config with tokens
        config.google.refreshToken = refresh_token;
        if (access_token) {
          // Store access token temporarily if needed
        }
        await config.save();

        // Send message to parent window (popup)
        res.send(`
          <html>
            <head><title>Authorization Successful</title></head>
            <body>
              <script>
                window.opener.postMessage({
                  type: 'OAUTH_CALLBACK',
                  platform: 'google',
                  code: '${code}',
                  success: true
                }, '*');
                window.close();
              </script>
              <p>Authorization successful! You can close this window.</p>
            </body>
          </html>
        `);
      } catch (error) {
        console.error('Error exchanging Google code:', error.response?.data || error.message);
        res.send(`
          <html>
            <head><title>Authorization Failed</title></head>
            <body>
              <script>
                window.opener.postMessage({
                  type: 'OAUTH_CALLBACK',
                  platform: 'google',
                  error: '${error.response?.data?.error || error.message}'
                }, '*');
                window.close();
              </script>
              <p>Authorization failed. Please try again.</p>
            </body>
          </html>
        `);
      }
    } else {
      res.status(400).json({
        success: false,
        message: 'Unsupported platform for OAuth'
      });
    }
  } catch (error) {
    console.error('Error handling OAuth callback:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

module.exports = router;

