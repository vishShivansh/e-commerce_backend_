const aws = require('aws-sdk');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

/**
 * Get tenant S3 path prefix from tenant object or subdomain
 * Format: tenant_{subdomain} or tenant_{sanitized_name}
 * This ensures tenant isolation in S3, similar to tenant databases
 * @param {Object|String} tenant - Tenant object with subdomain/name, or tenantId string
 * @returns {string} Tenant S3 path prefix
 */
const getTenantS3Prefix = (tenant) => {
  // If tenant is a string (tenantId), we need to fetch it
  // For now, we'll handle tenant objects directly
  if (typeof tenant === 'string') {
    // If it's already a prefix format, return as-is
    if (tenant.startsWith('tenant_')) {
      return tenant;
    }
    // Otherwise, treat as subdomain
    const sanitized = tenant.toLowerCase().replace(/[^a-z0-9-]/g, '_');
    return `tenant_${sanitized}`;
  }
  
  // If tenant is an object with subdomain or name
  if (tenant && typeof tenant === 'object') {
    let prefix;
    if (tenant.subdomain) {
      prefix = tenant.subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '_');
    } else if (tenant.name) {
      prefix = tenant.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    } else {
      throw new Error('Tenant object must have subdomain or name property');
    }
    return `tenant_${prefix}`;
  }
  
  throw new Error('Invalid tenant parameter for S3 prefix');
};

/**
 * Configure and initialize AWS S3 client
 * @returns {AWS.S3} Configured S3 instance
 */
const configureS3 = () => {
  try {
    // Check if required environment variables are set
    // Also check for common alternative naming conventions (including lowercase variations)
    const accessKey = process.env.S3_Access_Key_ID || process.env.S3_ACCESS_KEY_ID || process.env.S3_access_key_id || process.env.AWS_ACCESS_KEY_ID;
    const secretKey = process.env.S3_Secret_Access_Key || process.env.S3_SECRET_ACCESS_KEY || process.env.S3_secret_access_key || process.env.AWS_SECRET_ACCESS_KEY;
    const region = process.env.S3_Region || process.env.S3_REGION || process.env.S3_region || process.env.AWS_REGION;
    const bucket = process.env.S3_Bucket || process.env.S3_BUCKET || process.env.S3_bucket || process.env.S3_BUCKET_NAME;
    
    const missingVars = [];
    if (!accessKey) missingVars.push('S3_Access_Key_ID (or S3_ACCESS_KEY_ID, S3_access_key_id, or AWS_ACCESS_KEY_ID)');
    if (!secretKey) missingVars.push('S3_Secret_Access_Key (or S3_SECRET_ACCESS_KEY, S3_secret_access_key, or AWS_SECRET_ACCESS_KEY)');
    if (!region) missingVars.push('S3_Region (or S3_REGION, S3_region, or AWS_REGION)');
    if (!bucket) missingVars.push('S3_Bucket (or S3_BUCKET, S3_bucket, or S3_BUCKET_NAME)');
    
    if (missingVars.length > 0) {
      console.warn(`⚠️  Warning: Missing S3 environment variables: ${missingVars.join(', ')}`);
      console.warn('   Image upload and presigned URL generation will not work without these variables.');
      console.warn('   Images will be returned as-is (original S3 URLs) if they exist.');
      return null;
    }
    
    // Configure AWS SDK
    aws.config.update({
      accessKeyId: accessKey,
      secretAccessKey: secretKey,
      region: region
    });
    
    // Create S3 instance with explicit configuration
    const s3 = new aws.S3({
      accessKeyId: accessKey,
      secretAccessKey: secretKey,
      region: region,
      signatureVersion: 'v4'
    });
    
    console.log(`✅ S3 configured successfully`);
    console.log(`   Region: ${region}`);
    console.log(`   Bucket: ${bucket}`);
    console.log(`   Access Key: ${accessKey.substring(0, 8)}...`);
    
    return s3;
  } catch (error) {
    console.error('❌ S3 configuration error:', error.message);
    return null;
  }
};

/**
 * Get S3 bucket name from environment
 * @returns {string|null}
 */
const getBucketName = () => {
  return process.env.S3_Bucket || process.env.S3_BUCKET || process.env.S3_bucket || process.env.S3_BUCKET_NAME || null;
};

/**
 * Check if S3 is properly configured
 * @returns {boolean}
 */
const isS3Configured = () => {
  // Check for multiple possible environment variable names (including lowercase variations)
  const accessKey = process.env.S3_Access_Key_ID || process.env.S3_ACCESS_KEY_ID || process.env.S3_access_key_id || process.env.AWS_ACCESS_KEY_ID;
  const secretKey = process.env.S3_Secret_Access_Key || process.env.S3_SECRET_ACCESS_KEY || process.env.S3_secret_access_key || process.env.AWS_SECRET_ACCESS_KEY;
  const region = process.env.S3_Region || process.env.S3_REGION || process.env.S3_region || process.env.AWS_REGION;
  const bucket = process.env.S3_Bucket || process.env.S3_BUCKET || process.env.S3_bucket || process.env.S3_BUCKET_NAME;
  
  return !!(accessKey && secretKey && region && bucket);
};

/**
 * Upload file to S3
 * @param {Buffer} fileBuffer - File buffer
 * @param {string} fileName - File name
 * @param {string} contentType - MIME type
 * @param {string} folder - Folder path in bucket (optional)
 * @param {Object|String} tenant - Tenant object or tenantId for path prefix (optional)
 * @returns {Promise<object>} Upload result with url and key
 */
const uploadToS3 = async (fileBuffer, fileName, contentType, folder = 'uploads', tenant = null) => {
  if (!isS3Configured()) {
    throw new Error('S3 is not properly configured. Please check your .env file.');
  }

  const s3 = configureS3();
  if (!s3) {
    throw new Error('Failed to configure S3');
  }

  const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
  
  // Add tenant prefix if tenant is provided
  let key;
  if (tenant) {
    try {
      const tenantPrefix = getTenantS3Prefix(tenant);
      key = `${tenantPrefix}/${folder}/${uniqueSuffix}-${fileName}`;
    } catch (error) {
      console.warn('[uploadToS3] Error getting tenant prefix, using default path:', error.message);
      key = `${folder}/${uniqueSuffix}-${fileName}`;
    }
  } else {
    key = `${folder}/${uniqueSuffix}-${fileName}`;
  }
  
  const bucketName = getBucketName();

  const params = {
    Bucket: bucketName,
    Key: key,
    Body: fileBuffer,
    ContentType: contentType
    // Removed ACL - bucket doesn't allow ACLs, use bucket policy instead
  };

  try {
    const result = await s3.upload(params).promise();
    console.log(`✅ [S3 Upload] File uploaded - Tenant: ${tenant ? getTenantS3Prefix(tenant) : 'none'}, Key: ${key}`);
    return {
      url: result.Location,
      key: result.Key,
      bucket: result.Bucket
    };
  } catch (error) {
    console.error('S3 upload error:', error);
    throw new Error(`Failed to upload file to S3: ${error.message}`);
  }
};

/**
 * Delete file from S3
 * @param {string} key - S3 object key
 * @returns {Promise<void>}
 */
const deleteFromS3 = async (key) => {
  if (!isS3Configured()) {
    throw new Error('S3 is not properly configured. Please check your .env file.');
  }

  const s3 = configureS3();
  if (!s3) {
    throw new Error('Failed to configure S3');
  }

  const bucketName = getBucketName();
  const params = {
    Bucket: bucketName,
    Key: key
  };

  try {
    await s3.deleteObject(params).promise();
    console.log(`File deleted from S3: ${key}`);
  } catch (error) {
    console.error('S3 delete error:', error);
    throw new Error(`Failed to delete file from S3: ${error.message}`);
  }
};

/**
 * Get file URL from S3
 * @param {string} key - S3 object key
 * @returns {string} Public URL
 */
const getS3FileURL = (key) => {
  if (!key || typeof key !== 'string' || key.trim().length === 0) {
    return null;
  }
  
  const bucketName = getBucketName();
  const region = process.env.S3_Region || process.env.S3_REGION || process.env.S3_region || process.env.AWS_REGION;
  
  // If we have bucket and region, construct the URL
  if (bucketName && region) {
    return `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;
  }
  
  // If key is already a full URL, return it
  if (key.startsWith('http://') || key.startsWith('https://')) {
    return key;
  }
  
  return null;
};

/**
 * Generate pre-signed URL for S3 object
 * @param {string} key - S3 object key
 * @param {number} expiresIn - Expiration time in seconds (default: 3600 = 1 hour)
 * @returns {Promise<string>} Pre-signed URL
 */
const getPreSignedURL = async (key, expiresIn = 86400) => { // Default 24 hours for admin
  if (!key || typeof key !== 'string' || key.trim().length === 0) {
    console.warn('[getPreSignedURL] Invalid key provided:', key);
    return null;
  }

  if (!isS3Configured()) {
    // If S3 not configured, try to return the public URL
    console.error('[getPreSignedURL] ❌ S3 not configured! Cannot generate presigned URL for key:', key);
    console.error('[getPreSignedURL] Check environment variables: S3_Access_Key_ID, S3_Secret_Access_Key, S3_Region, S3_Bucket');
    const publicUrl = getS3FileURL(key);
    if (!publicUrl) {
      console.error('[getPreSignedURL] Could not generate public URL for key:', key);
    }
    return publicUrl;
  }

  try {
    // Configure S3 instance (in case it wasn't configured at module load)
    console.log('[getPreSignedURL] Configuring S3 instance...');
    const s3Instance = configureS3();
    if (!s3Instance) {
      console.error('[getPreSignedURL] ❌ S3 instance configuration FAILED! Returning public URL for key:', key);
      const publicUrl = getS3FileURL(key);
      if (!publicUrl) {
        console.error('[getPreSignedURL] Could not generate public URL for key:', key);
      }
      return publicUrl;
    }

    const bucketName = getBucketName();
    if (!bucketName) {
      console.error('[getPreSignedURL] ❌ Bucket name not configured!');
      return getS3FileURL(key);
    }

    console.log(`[getPreSignedURL] Generating presigned URL for bucket: ${bucketName}, key: ${key.substring(0, 80)}...`);
    const params = {
      Bucket: bucketName,
      Key: key,
      Expires: expiresIn
    };

    const url = await s3Instance.getSignedUrlPromise('getObject', params);
    
    if (!url || typeof url !== 'string') {
      console.error('[getPreSignedURL] ❌ getSignedUrlPromise returned invalid result:', url);
      console.error('[getPreSignedURL] Type:', typeof url, 'Value:', url);
      // Fallback to public URL
      return getS3FileURL(key);
    }
    
    // Verify the URL is actually presigned
    const isPresigned = url.includes('X-Amz-Algorithm') || url.includes('X-Amz-Signature');
    if (!isPresigned) {
      console.error('[getPreSignedURL] ❌ Generated URL is NOT presigned! URL:', url.substring(0, 150));
    } else {
      console.log('[getPreSignedURL] ✅ Successfully generated presigned URL');
    }
    
    return url;
  } catch (error) {
    console.error('[getPreSignedURL] ❌ ERROR generating pre-signed URL for key:', key);
    console.error('[getPreSignedURL] Error details:', {
      message: error.message,
      code: error.code,
      statusCode: error.statusCode,
      stack: error.stack?.substring(0, 200)
    });
    // Fallback to public URL if pre-signed URL generation fails
    const publicUrl = getS3FileURL(key);
    if (!publicUrl) {
      console.error('[getPreSignedURL] Could not generate public URL as fallback for key:', key);
    }
    return publicUrl;
  }
};

/**
 * Generate pre-signed URL from full S3 URL
 * @param {string} url - Full S3 URL (e.g., https://bucket.s3.region.amazonaws.com/key)
 * @param {number} expiresIn - Expiration time in seconds (default: 3600 = 1 hour)
 * @returns {Promise<string>} Pre-signed URL
 */
const getPreSignedURLFromURL = async (url, expiresIn = 86400) => { // Default 24 hours for admin
  if (!url || typeof url !== 'string' || url.trim().length === 0) {
    console.warn('[getPreSignedURLFromURL] Invalid URL provided:', url);
    return null;
  }
  
  // Check S3 configuration status first
  const s3Configured = isS3Configured();
  if (!s3Configured) {
    console.error('[getPreSignedURLFromURL] ❌ S3 is NOT configured! Cannot generate presigned URLs.');
    console.error('[getPreSignedURLFromURL] Missing environment variables. Check: S3_Access_Key_ID, S3_Secret_Access_Key, S3_Region, S3_Bucket');
    // Return original URL as fallback
    return url;
  }
  
  // If it's already a pre-signed URL, strip it and regenerate (to avoid expired URLs)
  // Always generate fresh pre-signed URLs to ensure they're not expired
  if (url.includes('X-Amz-Algorithm') || url.includes('X-Amz-Signature') || url.includes('X-Amz-SignedHeaders')) {
    // Strip existing pre-signed URL parameters and regenerate
    // Handle both ? and & (malformed URLs)
    if (url.includes('?')) {
      url = url.split('?')[0];
    } else if (url.includes('&')) {
      // Malformed URL with & but no ?
      url = url.split('&')[0];
    }
    // Remove fragments
    url = url.split('#')[0];
  }
  
  // If it's not an S3 URL, return as is (could be external URL)
  if (!url.includes('amazonaws.com') && !url.includes('s3')) {
    if (process.env.NODE_ENV === 'development' || process.env.LOG_IMAGES === 'true') {
      console.log('[getPreSignedURLFromURL] Non-S3 URL, returning as-is:', url.substring(0, 100));
    }
    return url;
  }

  try {
    // Extract key from URL
    // URL formats:
    // 1. https://bucket.s3.region.amazonaws.com/key
    // 2. https://s3.region.amazonaws.com/bucket/key
    // 3. https://bucket.s3-region.amazonaws.com/key
    
    // First, remove any existing query parameters or fragments
    // Handle both full URLs and URLs that might have been partially processed
    let cleanUrl = url;
    // Remove query parameters (handle both ? and &)
    if (cleanUrl.includes('?')) {
      cleanUrl = cleanUrl.split('?')[0];
    } else if (cleanUrl.includes('&')) {
      // Malformed URL with & but no ?
      cleanUrl = cleanUrl.split('&')[0];
    }
    // Remove fragments
    if (cleanUrl.includes('#')) {
      cleanUrl = cleanUrl.split('#')[0];
    }
    
    let key = '';
    try {
      const urlObj = new URL(cleanUrl);
      // Remove leading slash and get the path
      key = urlObj.pathname.substring(1);
      
      // If the bucket name is in the hostname, the pathname is the key
      // If the bucket name is in the pathname, we need to remove it
      if (urlObj.hostname.includes('.s3.') || urlObj.hostname.includes('.s3-')) {
        // Format: bucket.s3.region.amazonaws.com/key
        // The pathname is already the key
        key = urlObj.pathname.substring(1);
      } else if (urlObj.hostname.startsWith('s3.')) {
        // Format: s3.region.amazonaws.com/bucket/key
        // Need to remove bucket name from pathname
        const parts = urlObj.pathname.split('/');
        if (parts.length > 2) {
          key = parts.slice(2).join('/'); // Remove leading slash and bucket name
        }
      }
    } catch (parseError) {
      // If URL parsing fails, try to extract key manually
      // Handle malformed URLs with query params attached
      let urlToMatch = cleanUrl;
      // Remove any remaining query-like parameters
      if (urlToMatch.includes('&')) {
        urlToMatch = urlToMatch.split('&')[0];
      }
      if (urlToMatch.includes('?')) {
        urlToMatch = urlToMatch.split('?')[0];
      }
      
      const match = urlToMatch.match(/amazonaws\.com\/(.+)$/);
      if (match && match[1]) {
        key = match[1]; // Already cleaned of query params
      } else {
        console.error('URL parse error:', parseError.message, 'URL:', url);
        throw new Error('Could not extract key from URL');
      }
    }
    
    if (!key || key.trim().length === 0) {
      console.warn('[getPreSignedURLFromURL] Could not extract key from URL:', url);
      // Try to return a cleaned base URL as fallback
      try {
        const baseUrl = url.split('?')[0].split('&')[0].split('#')[0];
        console.warn('[getPreSignedURLFromURL] Returning cleaned base URL as fallback:', baseUrl);
        return baseUrl;
      } catch (fallbackError) {
        console.error('[getPreSignedURLFromURL] Fallback URL cleaning failed:', fallbackError.message);
        return url; // Return original URL if all else fails
      }
    }
    
    // Generate fresh pre-signed URL
    console.log(`[getPreSignedURLFromURL] Attempting to generate presigned URL for key: ${key.substring(0, 80)}...`);
    const preSignedUrl = await getPreSignedURL(key, expiresIn);
    
    if (!preSignedUrl) {
      console.error('[getPreSignedURLFromURL] ❌ getPreSignedURL returned null for key:', key);
      console.error('[getPreSignedURLFromURL] This means presigned URL generation FAILED!');
      // Fallback to public URL
      const publicUrl = getS3FileURL(key);
      console.warn('[getPreSignedURLFromURL] ⚠️  Falling back to public URL (may not work if bucket is private):', publicUrl);
      return publicUrl || url; // Return public URL or original URL as last resort
    }
    
    // Check if the URL is actually presigned
    const isPresigned = preSignedUrl.includes('X-Amz-Algorithm') || preSignedUrl.includes('X-Amz-Signature');
    
    if (!isPresigned) {
      console.error('[getPreSignedURLFromURL] ❌ Generated URL is NOT presigned! URL:', preSignedUrl.substring(0, 150));
      console.error('[getPreSignedURLFromURL] This means presigned URL generation returned a non-presigned URL!');
      // Still return it, but log the issue
    } else {
      console.log('[getPreSignedURLFromURL] ✅ Successfully generated presigned URL');
    }
    
    // Always log in production for debugging
    console.log('[getPreSignedURLFromURL] Result:', {
      key: key.substring(0, 80),
      originalUrl: url.substring(0, 100),
      presignedUrl: preSignedUrl.substring(0, 150),
      isPresigned: isPresigned,
      hasXAmzAlgorithm: preSignedUrl.includes('X-Amz-Algorithm'),
      hasXAmzSignature: preSignedUrl.includes('X-Amz-Signature')
    });
    
    return preSignedUrl;
  } catch (error) {
    console.error('[getPreSignedURLFromURL] Error generating pre-signed URL from URL:', error.message, 'URL:', url);
    // Try to return a cleaned base URL if possible
    try {
      const baseUrl = url.split('?')[0].split('&')[0].split('#')[0];
      console.warn('[getPreSignedURLFromURL] Returning cleaned base URL as fallback after error:', baseUrl);
      return baseUrl;
    } catch (fallbackError) {
      console.error('[getPreSignedURLFromURL] Fallback URL cleaning failed:', fallbackError.message);
      return url; // Return original URL if all else fails
    }
  }
};

// Initialize S3 on module load
const s3 = configureS3();

module.exports = {
  configureS3,
  getBucketName,
  isS3Configured,
  getTenantS3Prefix,
  uploadToS3,
  deleteFromS3,
  getS3FileURL,
  getPreSignedURL,
  getPreSignedURLFromURL,
  s3
};

