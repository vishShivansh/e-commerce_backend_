/**
 * Script to check which database categories are stored in
 * 
 * This script checks:
 * 1. Categories in main database
 * 2. Categories in tenant databases
 * 
 * Run: node scripts/checkCategoryDatabase.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const Category = require('../models/Category');
const { getTenantDatabaseName, getTenantConnection } = require('../config/tenantDatabase');
const { createCategoryModel } = require('../models/tenantModels');

async function connectDB() {
  try {
    const mongoURI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/shilpani';
    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Main Database: ${mongoose.connection.name}\n`);
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
}

async function main() {
  console.log('🔍 CATEGORY DATABASE VERIFICATION');
  console.log('='.repeat(60));
  console.log('');

  await connectDB();

  try {
    // Check categories in main database
    console.log('📋 Checking categories in MAIN database...');
    const mainCategories = await Category.find({});
    console.log(`   Found ${mainCategories.length} category(ies) in main database`);
    
    if (mainCategories.length > 0) {
      console.log('   ⚠️  WARNING: Categories found in main database!');
      console.log('   These should be in tenant databases, not main database.\n');
      mainCategories.forEach((cat, index) => {
        console.log(`   ${index + 1}. ${cat.name} (ID: ${cat._id})`);
        if (cat.tenantId) {
          console.log(`      Tenant ID: ${cat.tenantId}`);
        }
      });
      console.log('');
    } else {
      console.log('   ✅ No categories in main database (correct)\n');
    }

    // Check categories in tenant databases
    console.log('📋 Checking categories in TENANT databases...');
    const tenants = await Tenant.find({}).select('_id name subdomain');
    console.log(`   Found ${tenants.length} tenant(s)\n`);

    if (tenants.length === 0) {
      console.log('   ℹ️  No tenants found.\n');
    } else {
      for (const tenant of tenants) {
        try {
          const dbName = getTenantDatabaseName(tenant);
          console.log(`   Checking tenant: ${tenant.name}`);
          console.log(`   Database: ${dbName}`);
          
          const tenantConn = await getTenantConnection(tenant._id);
          const TenantCategory = createCategoryModel(tenantConn);
          
          const tenantCategories = await TenantCategory.find({});
          console.log(`   ✅ Found ${tenantCategories.length} category(ies) in tenant database`);
          
          if (tenantCategories.length > 0) {
            tenantCategories.forEach((cat, index) => {
              console.log(`      ${index + 1}. ${cat.name} (ID: ${cat._id})`);
            });
          }
          console.log('');
        } catch (error) {
          console.log(`   ❌ Error checking tenant database: ${error.message}\n`);
        }
      }
    }

    // Summary
    console.log('='.repeat(60));
    console.log('SUMMARY');
    console.log('='.repeat(60));
    console.log(`Categories in Main DB: ${mainCategories.length}`);
    
    let totalTenantCategories = 0;
    for (const tenant of tenants) {
      try {
        const tenantConn = await getTenantConnection(tenant._id);
        const TenantCategory = createCategoryModel(tenantConn);
        const count = await TenantCategory.countDocuments({});
        totalTenantCategories += count;
      } catch (error) {
        // Skip errors
      }
    }
    console.log(`Categories in Tenant DBs: ${totalTenantCategories}`);
    console.log('');

    if (mainCategories.length > 0) {
      console.log('⚠️  WARNING: Categories are being saved to main database!');
      console.log('   This indicates the tenant database switching is not working correctly.');
      console.log('   Check the server logs when creating categories to see what database is being used.\n');
    } else {
      console.log('✅ All categories are in tenant databases (correct)!\n');
    }

  } catch (error) {
    console.error('❌ Error checking categories:', error);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Database connection closed');
  }
}

// Run check
if (require.main === module) {
  main();
}

module.exports = { main };

