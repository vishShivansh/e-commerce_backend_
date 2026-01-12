/**
 * Centralized URL Configuration for Backend
 * All URLs must be defined in environment variables
 * No hardcoded fallback URLs allowed (except development localhost)
 */

const validateUrl = (url, name) => {
  if (!url) {
    return null; // Allow optional URLs
  }
  
  // Basic URL validation
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    throw new Error(`${name} must start with http:// or https://. Got: ${url}`);
  }
  
  return url;
};

// Backend URLs
const MAIN_BACKEND_URL = process.env.MAIN_BACKEND_URL || process.env.BACKEND_URL;
if (!MAIN_BACKEND_URL) {
  console.warn('⚠️  MAIN_BACKEND_URL or BACKEND_URL environment variable is not set');
  console.warn('   Some features (OAuth callbacks) may not work correctly');
}

const AUTOMATION_SERVICE_URL = process.env.AUTOMATION_SERVICE_URL;
if (!AUTOMATION_SERVICE_URL) {
  console.warn('⚠️  AUTOMATION_SERVICE_URL not set. Automation features will not work.');
}

// Frontend URLs
const FRONTEND_URL = process.env.FRONTEND_URL;
const ADMIN_FRONTEND_URL = process.env.ADMIN_FRONTEND_URL;
const USER_FRONTEND_URL = process.env.USER_FRONTEND_URL;
const SAAS_ADMIN_URL = process.env.SAAS_ADMIN_URL;
const FRONTEND_BASE_URL = process.env.FRONTEND_BASE_URL || USER_FRONTEND_URL;

// Validate critical URLs
if (!FRONTEND_URL && !USER_FRONTEND_URL) {
  console.warn('⚠️  No frontend URLs configured. CORS may not work properly.');
}

// Development defaults (only for local development)
const isDevelopment = process.env.NODE_ENV === 'development';
const DEV_LOCALHOST_PORTS = isDevelopment ? [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3002',
] : [];

/**
 * Get all allowed CORS origins
 * @returns {Array<string>} Array of allowed origin URLs
 */
const getAllowedOrigins = () => {
  const origins = [
    FRONTEND_URL,
    ADMIN_FRONTEND_URL,
    USER_FRONTEND_URL,
    SAAS_ADMIN_URL,
    ...DEV_LOCALHOST_PORTS
  ].filter(Boolean);
  
  return [...new Set(origins)]; // Remove duplicates
};

/**
 * Check if origin is a valid tenant subdomain or custom domain
 * Supports multi-tenant SaaS with dynamic tenant URLs
 * @param {string} origin - Request origin
 * @returns {boolean}
 */
const isValidTenantOrigin = (origin) => {
  if (!origin) return false;
  
  try {
    const url = new URL(origin);
    const hostname = url.hostname;
    
    // Get your main domain from env (e.g., 'yoursaas.com')
    const MAIN_DOMAIN = process.env.MAIN_DOMAIN;
    
    if (!MAIN_DOMAIN) {
      // If MAIN_DOMAIN not set, log warning but don't block
      // (Fallback to explicit allowed origins only)
      return false;
    }
    
    // Check if it's a subdomain of your main domain
    // Examples: tenant1.yoursaas.com, tenant2.yoursaas.com, shilpani.yoursaas.com
    if (hostname.endsWith(`.${MAIN_DOMAIN}`)) {
      console.log(`✅ [CORS] Allowing tenant subdomain: ${hostname}`);
      return true;
    }
    
    // Check if it's exactly the main domain (for root-level access)
    if (hostname === MAIN_DOMAIN) {
      console.log(`✅ [CORS] Allowing main domain: ${hostname}`);
      return true;
    }
    
    // For development: allow *.localhost (tenant.localhost, tenant2.localhost, etc.)
    if (isDevelopment && hostname.includes('.localhost')) {
      console.log(`✅ [CORS] Allowing development subdomain: ${hostname}`);
      return true;
    }
    
    return false;
  } catch (error) {
    console.error('❌ [CORS] Error validating tenant origin:', error.message);
    return false;
  }
};

module.exports = {
  // Backend
  MAIN_BACKEND_URL,
  AUTOMATION_SERVICE_URL,
  
  // Frontend
  FRONTEND_URL,
  ADMIN_FRONTEND_URL,
  USER_FRONTEND_URL,
  SAAS_ADMIN_URL,
  FRONTEND_BASE_URL,
  
  // Development
  isDevelopment,
  DEV_LOCALHOST_PORTS,
  
  // Helpers
  getAllowedOrigins,
  isValidTenantOrigin,
  validateUrl
};

