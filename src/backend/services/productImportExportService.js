const csv = require('csv-parser');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const XLSX = require('xlsx');
const Product = require('../models/Product');
const Category = require('../models/Category');
const fs = require('fs');
const path = require('path');

/**
 * Export products to CSV
 * @param {string} tenantId - Tenant ID
 * @param {string} filePath - Output file path
 * @returns {Promise<Object>} - Result object
 */
const exportProductsToCSV = async (tenantId, filePath) => {
  try {
    const products = await Product.find({ tenantId })
      .populate('category', 'name')
      .populate('subcategory', 'name')
      .lean();

    if (products.length === 0) {
      return {
        success: false,
        message: 'No products found to export'
      };
    }

    const csvWriter = createCsvWriter({
      path: filePath,
      header: [
        { id: 'name', title: 'Name' },
        { id: 'description', title: 'Description' },
        { id: 'price', title: 'Price' },
        { id: 'currency', title: 'Currency' },
        { id: 'discount', title: 'Discount (%)' },
        { id: 'category', title: 'Category' },
        { id: 'subcategory', title: 'Subcategory' },
        { id: 'stock', title: 'Stock' },
        { id: 'images', title: 'Images (comma-separated URLs)' },
        { id: 'moreInfo', title: 'More Info' },
        { id: 'careGuide', title: 'Care Guide' },
        { id: 'weight', title: 'Weight (kg)' },
        { id: 'length', title: 'Length (cm)' },
        { id: 'width', title: 'Width (cm)' },
        { id: 'height', title: 'Height (cm)' },
        { id: 'isActive', title: 'Is Active' }
      ]
    });

    const records = products.map(product => ({
      name: product.name || '',
      description: product.description || '',
      price: product.price || 0,
      currency: product.currency || 'INR',
      discount: product.discount || 0,
      category: product.category?.name || '',
      subcategory: product.subcategory?.name || '',
      stock: product.stock || 0,
      images: product.images?.join(',') || '',
      moreInfo: product.moreInfo || '',
      careGuide: product.careGuide || '',
      weight: product.weight || 0,
      length: product.dimensions?.length || 0,
      width: product.dimensions?.width || 0,
      height: product.dimensions?.height || 0,
      isActive: product.isActive ? 'Yes' : 'No'
    }));

    await csvWriter.writeRecords(records);

    return {
      success: true,
      message: `Exported ${products.length} products successfully`,
      count: products.length,
      filePath
    };
  } catch (error) {
    console.error('Error exporting products to CSV:', error);
    return {
      success: false,
      message: error.message || 'Failed to export products'
    };
  }
};

/**
 * Export products to Excel
 * @param {string} tenantId - Tenant ID
 * @param {string} filePath - Output file path
 * @returns {Promise<Object>} - Result object
 */
const exportProductsToExcel = async (tenantId, filePath) => {
  try {
    const products = await Product.find({ tenantId })
      .populate('category', 'name')
      .populate('subcategory', 'name')
      .lean();

    if (products.length === 0) {
      return {
        success: false,
        message: 'No products found to export'
      };
    }

    const data = products.map(product => ({
      'Name': product.name || '',
      'Description': product.description || '',
      'Price': product.price || 0,
      'Currency': product.currency || 'INR',
      'Discount (%)': product.discount || 0,
      'Category': product.category?.name || '',
      'Subcategory': product.subcategory?.name || '',
      'Stock': product.stock || 0,
      'Images': product.images?.join(',') || '',
      'More Info': product.moreInfo || '',
      'Care Guide': product.careGuide || '',
      'Weight (kg)': product.weight || 0,
      'Length (cm)': product.dimensions?.length || 0,
      'Width (cm)': product.dimensions?.width || 0,
      'Height (cm)': product.dimensions?.height || 0,
      'Is Active': product.isActive ? 'Yes' : 'No'
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');
    XLSX.writeFile(workbook, filePath);

    return {
      success: true,
      message: `Exported ${products.length} products successfully`,
      count: products.length,
      filePath
    };
  } catch (error) {
    console.error('Error exporting products to Excel:', error);
    return {
      success: false,
      message: error.message || 'Failed to export products'
    };
  }
};

/**
 * Import products from CSV
 * @param {string} tenantId - Tenant ID
 * @param {string} filePath - Input file path
 * @returns {Promise<Object>} - Result object with success count and errors
 */
const importProductsFromCSV = async (tenantId, filePath) => {
  return new Promise((resolve, reject) => {
    const results = {
      success: true,
      imported: 0,
      failed: 0,
      errors: []
    };

    const products = [];
    const errors = [];

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => {
        products.push(row);
      })
      .on('end', async () => {
        try {
          // Get all categories for lookup
          const categories = await Category.find({ tenantId });
          const categoryMap = new Map(categories.map(cat => [cat.name.toLowerCase(), cat._id]));

          for (const row of products) {
            try {
              // Find category
              const categoryName = row.Category || row.category || '';
              const categoryId = categoryMap.get(categoryName.toLowerCase());

              if (!categoryId) {
                errors.push({
                  row: row.Name || row.name || 'Unknown',
                  error: `Category "${categoryName}" not found`
                });
                results.failed++;
                continue;
              }

              // Parse images
              const images = row.Images || row.images ? 
                (row.Images || row.images).split(',').map(img => img.trim()).filter(Boolean) : [];

              // Create product
              const productData = {
                name: row.Name || row.name || '',
                description: row.Description || row.description || '',
                price: parseFloat(row.Price || row.price || 0),
                currency: row.Currency || row.currency || 'INR',
                discount: parseFloat(row.Discount || row.discount || 0),
                category: categoryId,
                stock: parseInt(row.Stock || row.stock || 0),
                images: images,
                moreInfo: row['More Info'] || row.moreInfo || '',
                careGuide: row['Care Guide'] || row.careGuide || '',
                weight: parseFloat(row.Weight || row.weight || 0),
                dimensions: {
                  length: parseFloat(row.Length || row.length || 0),
                  width: parseFloat(row.Width || row.width || 0),
                  height: parseFloat(row.Height || row.height || 0)
                },
                isActive: (row['Is Active'] || row.isActive || 'Yes').toLowerCase() === 'yes',
                tenantId: tenantId
              };

              // Validate required fields
              if (!productData.name || !productData.price) {
                errors.push({
                  row: productData.name || 'Unknown',
                  error: 'Name and price are required'
                });
                results.failed++;
                continue;
              }

              await Product.create(productData);
              results.imported++;
            } catch (error) {
              errors.push({
                row: row.Name || row.name || 'Unknown',
                error: error.message
              });
              results.failed++;
            }
          }

          results.errors = errors;
          resolve(results);
        } catch (error) {
          reject(error);
        }
      })
      .on('error', reject);
  });
};

/**
 * Import products from Excel
 * @param {string} tenantId - Tenant ID
 * @param {string} filePath - Input file path
 * @returns {Promise<Object>} - Result object
 */
const importProductsFromExcel = async (tenantId, filePath) => {
  try {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    if (data.length === 0) {
      return {
        success: true,
        imported: 0,
        failed: 0,
        errors: [],
        message: 'No data found in Excel file'
      };
    }

    // Get all categories for lookup
    const categories = await Category.find({ tenantId });
    const categoryMap = new Map(categories.map(cat => [cat.name.toLowerCase(), cat._id]));

    const results = {
      success: true,
      imported: 0,
      failed: 0,
      errors: []
    };

    for (const row of data) {
      try {
        // Find category
        const categoryName = row.Category || row.category || '';
        const categoryId = categoryMap.get(categoryName.toLowerCase());

        if (!categoryId) {
          results.errors.push({
            row: row.Name || row.name || 'Unknown',
            error: `Category "${categoryName}" not found`
          });
          results.failed++;
          continue;
        }

        // Parse images
        const images = row.Images || row.images ? 
          (row.Images || row.images).toString().split(',').map(img => img.trim()).filter(Boolean) : [];

        // Create product
        const productData = {
          name: row.Name || row.name || '',
          description: row.Description || row.description || '',
          price: parseFloat(row.Price || row.price || 0),
          currency: row.Currency || row.currency || 'INR',
          discount: parseFloat(row['Discount (%)'] || row.discount || 0),
          category: categoryId,
          stock: parseInt(row.Stock || row.stock || 0),
          images: images,
          moreInfo: row['More Info'] || row.moreInfo || '',
          careGuide: row['Care Guide'] || row.careGuide || '',
          weight: parseFloat(row['Weight (kg)'] || row.weight || 0),
          dimensions: {
            length: parseFloat(row['Length (cm)'] || row.length || 0),
            width: parseFloat(row['Width (cm)'] || row.width || 0),
            height: parseFloat(row['Height (cm)'] || row.height || 0)
          },
          isActive: (row['Is Active'] || row.isActive || 'Yes').toLowerCase() === 'yes',
          tenantId: tenantId
        };

        // Validate required fields
        if (!productData.name || !productData.price) {
          results.errors.push({
            row: productData.name || 'Unknown',
            error: 'Name and price are required'
          });
          results.failed++;
          continue;
        }

        await Product.create(productData);
        results.imported++;
      } catch (error) {
        results.errors.push({
          row: row.Name || row.name || 'Unknown',
          error: error.message
        });
        results.failed++;
      }
    }

    return results;
  } catch (error) {
    console.error('Error importing products from Excel:', error);
    return {
      success: false,
      imported: 0,
      failed: 0,
      errors: [{ row: 'All', error: error.message }],
      message: 'Failed to import products'
    };
  }
};

/**
 * Generate import template CSV
 * @param {string} filePath - Output file path
 * @returns {Promise<Object>} - Result object
 */
const generateImportTemplate = async (filePath) => {
  try {
    const csvWriter = createCsvWriter({
      path: filePath,
      header: [
        { id: 'name', title: 'Name' },
        { id: 'description', title: 'Description' },
        { id: 'price', title: 'Price' },
        { id: 'currency', title: 'Currency' },
        { id: 'discount', title: 'Discount (%)' },
        { id: 'category', title: 'Category' },
        { id: 'subcategory', title: 'Subcategory' },
        { id: 'stock', title: 'Stock' },
        { id: 'images', title: 'Images (comma-separated URLs)' },
        { id: 'moreInfo', title: 'More Info' },
        { id: 'careGuide', title: 'Care Guide' },
        { id: 'weight', title: 'Weight (kg)' },
        { id: 'length', title: 'Length (cm)' },
        { id: 'width', title: 'Width (cm)' },
        { id: 'height', title: 'Height (cm)' },
        { id: 'isActive', title: 'Is Active' }
      ]
    });

    // Write example row
    await csvWriter.writeRecords([{
      name: 'Example Product',
      description: 'Product description',
      price: '1000',
      currency: 'INR',
      discount: '10',
      category: 'Category Name',
      subcategory: '',
      stock: '50',
      images: 'https://example.com/image1.jpg,https://example.com/image2.jpg',
      moreInfo: '',
      careGuide: '',
      weight: '1.5',
      length: '10',
      width: '10',
      height: '10',
      isActive: 'Yes'
    }]);

    return {
      success: true,
      message: 'Template generated successfully',
      filePath
    };
  } catch (error) {
    console.error('Error generating template:', error);
    return {
      success: false,
      message: error.message || 'Failed to generate template'
    };
  }
};

module.exports = {
  exportProductsToCSV,
  exportProductsToExcel,
  importProductsFromCSV,
  importProductsFromExcel,
  generateImportTemplate
};
