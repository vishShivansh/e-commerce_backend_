/**
 * Sanitize folder/file names for S3
 * Removes special characters and spaces, converts to lowercase
 */
const sanitizeFolderName = (name) => {
  if (!name) return '';
  return name
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-') // Replace special chars with hyphen
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
};

/**
 * Build folder path for category image
 */
const getCategoryFolderPath = (categoryName) => {
  const sanitized = sanitizeFolderName(categoryName);
  return `categories/${sanitized}`;
};

/**
 * Build folder path for subcategory image
 */
const getSubcategoryFolderPath = (categoryName, subcategoryName, parentSubcategoryName = null) => {
  const sanitizedCategory = sanitizeFolderName(categoryName);
  const sanitizedSubcategory = sanitizeFolderName(subcategoryName);
  
  if (parentSubcategoryName) {
    const sanitizedParent = sanitizeFolderName(parentSubcategoryName);
    return `categories/${sanitizedCategory}/subcategories/${sanitizedParent}/subcategories/${sanitizedSubcategory}`;
  }
  
  return `categories/${sanitizedCategory}/subcategories/${sanitizedSubcategory}`;
};

/**
 * Build folder path for product images
 */
const getProductFolderPath = (categoryName, subcategoryName, productName) => {
  const sanitizedCategory = sanitizeFolderName(categoryName);
  const sanitizedSubcategory = sanitizeFolderName(subcategoryName);
  const sanitizedProduct = sanitizeFolderName(productName);
  
  return `categories/${sanitizedCategory}/subcategories/${sanitizedSubcategory}/products/${sanitizedProduct}/images`;
};

/**
 * Build folder path for blog images
 */
const getBlogFolderPath = (categoryName = null) => {
  if (categoryName) {
    const sanitizedCategory = sanitizeFolderName(categoryName);
    return `blogs/${sanitizedCategory}`;
  }
  return 'blogs';
};

/**
 * Build folder path for workshop images
 */
const getWorkshopFolderPath = () => {
  return 'workshops';
};

module.exports = {
  sanitizeFolderName,
  getCategoryFolderPath,
  getSubcategoryFolderPath,
  getProductFolderPath,
  getBlogFolderPath,
  getWorkshopFolderPath
};

