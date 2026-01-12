/**
 * Script to delete all data except superadmin user
 * 
 * This script will:
 * 1. Close all tenant database connections
 * 2. Delete all tenant databases
 * 3. Delete all tenants from main database
 * 4. Delete all users except superadmin
 * 5. Delete all tenant-specific data from main database
 * 
 * WARNING: This is a destructive operation. Use with caution!
 * 
 * Run: node scripts/cleanupAllData.js
 * Dry run: node scripts/cleanupAllData.js --dry-run
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const mongoose = require('mongoose');
const { closeAllTenantConnections, getTenantDatabaseName } = require('../config/tenantDatabase');

// Import models
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const TenantModule = require('../models/TenantModule');
const TenantSettings = require('../models/TenantSettings');

// Import tenant-specific models (from main DB - old data)
const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const ProductAttribute = require('../models/ProductAttribute');
const Order = require('../models/Order');
const Blog = require('../models/Blog');
const Banner = require('../models/Banner');
const Review = require('../models/Review');
const Coupon = require('../models/Coupon');
const SEO = require('../models/SEO');
const Workshop = require('../models/Workshop');
const WorkshopBooking = require('../models/WorkshopBooking');
const Conversation = require('../models/Conversation');
const Automation = require('../models/Automation');
const Workflow = require('../models/Workflow');
const AIConfig = require('../models/AIConfig');
const Billing = require('../models/Billing');

// Parse command line arguments
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const confirm = args.includes('--confirm');

async function connectDB() {
  try {
    const mongoURI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/shilpani';
    
    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ Connected to MongoDB');
    console.log(`📊 Database: ${mongoose.connection.name}`);
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
}

/**
 * Delete a tenant database
 */
async function deleteTenantDatabase(tenant) {
  try {
    const dbName = getTenantDatabaseName(tenant);
    const baseURI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/shilpani';
    
    // Extract base URI without database name
    let uriWithoutDB;
    if (baseURI.includes('/?') || baseURI.includes('?')) {
      const uriParts = baseURI.split('?');
      const basePart = uriParts[0];
      const queryPart = uriParts[1] ? `?${uriParts[1]}` : '';
      const lastSlash = basePart.lastIndexOf('/');
      uriWithoutDB = basePart.substring(0, lastSlash) + '/' + dbName + queryPart;
    } else {
      const lastSlash = baseURI.lastIndexOf('/');
      uriWithoutDB = baseURI.substring(0, lastSlash) + '/' + dbName;
    }

    // Create temporary connection to drop database
    const tempConn = mongoose.createConnection(uriWithoutDB);
    await tempConn.asPromise();
    
    // Drop the database
    await tempConn.db.dropDatabase();
    await tempConn.close();
    
    return true;
  } catch (error) {
    console.error(`   ⚠️  Error deleting tenant database for ${tenant.name}:`, error.message);
    return false;
  }
}

/**
 * Delete all tenant databases
 */
async function deleteAllTenantDatabases() {
  console.log('\n📋 Step 1: Closing tenant database connections...');
  try {
    await closeAllTenantConnections();
    console.log('   ✅ All tenant connections closed');
  } catch (error) {
    console.error('   ⚠️  Error closing connections:', error.message);
  }

  console.log('\n📋 Step 2: Deleting tenant databases...');
  const tenants = await Tenant.find({});
  console.log(`   Found ${tenants.length} tenant(s) to process`);

  let deleted = 0;
  let failed = 0;

  for (const tenant of tenants) {
    if (dryRun) {
      console.log(`   [DRY RUN] Would delete database: tenant_${tenant.subdomain || tenant.name}`);
      deleted++;
    } else {
      const success = await deleteTenantDatabase(tenant);
      if (success) {
        console.log(`   ✅ Deleted database for tenant: ${tenant.name}`);
        deleted++;
      } else {
        failed++;
      }
    }
  }

  console.log(`   ✅ Deleted ${deleted} tenant database(s)`);
  if (failed > 0) {
    console.log(`   ⚠️  Failed to delete ${failed} tenant database(s)`);
  }
}

/**
 * Delete all tenants
 */
async function deleteAllTenants() {
  console.log('\n📋 Step 3: Deleting all tenants...');
  
  const count = await Tenant.countDocuments();
  console.log(`   Found ${count} tenant(s)`);

  if (dryRun) {
    console.log(`   [DRY RUN] Would delete ${count} tenant(s)`);
  } else {
    const result = await Tenant.deleteMany({});
    console.log(`   ✅ Deleted ${result.deletedCount} tenant(s)`);
  }
}

/**
 * Delete all users except superadmin
 */
async function deleteAllUsersExceptSuperadmin() {
  console.log('\n📋 Step 4: Deleting all users except superadmin...');
  
  const totalUsers = await User.countDocuments({});
  const superadminCount = await User.countDocuments({ role: 'superadmin' });
  const otherUsers = totalUsers - superadminCount;
  
  console.log(`   Found ${totalUsers} total user(s)`);
  console.log(`   - ${superadminCount} superadmin(s) (will be kept)`);
  console.log(`   - ${otherUsers} other user(s) (will be deleted)`);

  if (dryRun) {
    console.log(`   [DRY RUN] Would delete ${otherUsers} user(s)`);
  } else {
    const result = await User.deleteMany({ role: { $ne: 'superadmin' } });
    console.log(`   ✅ Deleted ${result.deletedCount} user(s)`);
  }
}

/**
 * Delete all tenant-specific data from main database
 */
async function deleteTenantSpecificData() {
  console.log('\n📋 Step 5: Deleting tenant-specific data from main database...');
  
  const models = [
    { model: Product, name: 'Product' },
    { model: Category, name: 'Category' },
    { model: Subcategory, name: 'Subcategory' },
    { model: ProductAttribute, name: 'ProductAttribute' },
    { model: Order, name: 'Order' },
    { model: Blog, name: 'Blog' },
    { model: Banner, name: 'Banner' },
    { model: Review, name: 'Review' },
    { model: Coupon, name: 'Coupon' },
    { model: SEO, name: 'SEO' },
    { model: Workshop, name: 'Workshop' },
    { model: WorkshopBooking, name: 'WorkshopBooking' },
    { model: Conversation, name: 'Conversation' },
    { model: Automation, name: 'Automation' },
    { model: Workflow, name: 'Workflow' },
    { model: AIConfig, name: 'AIConfig' },
    { model: Billing, name: 'Billing' },
    { model: TenantModule, name: 'TenantModule' },
    { model: TenantSettings, name: 'TenantSettings' }
  ];

  for (const { model, name } of models) {
    try {
      const count = await model.countDocuments({});
      if (dryRun) {
        console.log(`   [DRY RUN] Would delete ${count} ${name}(s)`);
      } else {
        const result = await model.deleteMany({});
        console.log(`   ✅ Deleted ${result.deletedCount} ${name}(s)`);
      }
    } catch (error) {
      console.error(`   ⚠️  Error deleting ${name}:`, error.message);
    }
  }
}

/**
 * Verify superadmin still exists
 */
async function verifySuperadmin() {
  console.log('\n📋 Step 6: Verifying superadmin user...');
  
  const superadmins = await User.find({ role: 'superadmin' });
  
  if (superadmins.length === 0) {
    console.error('   ❌ ERROR: No superadmin user found!');
    return false;
  }
  
  console.log(`   ✅ Found ${superadmins.length} superadmin(s):`);
  superadmins.forEach(admin => {
    console.log(`      - ${admin.email || admin.username} (${admin._id})`);
  });
  
  return true;
}

async function main() {
  console.log('🚨 CLEANUP SCRIPT - DELETE ALL DATA EXCEPT SUPERADMIN');
  console.log('='.repeat(60));
  
  if (dryRun) {
    console.log('⚠️  DRY RUN MODE - No changes will be made');
  } else {
    console.log('⚠️  WARNING: This will DELETE ALL DATA except superadmin!');
    if (!confirm) {
      console.log('\n❌ This is a destructive operation!');
      console.log('   Add --confirm flag to proceed: node scripts/cleanupAllData.js --confirm');
      process.exit(1);
    }
  }
  
  console.log('');

  await connectDB();

  try {
    // Step 1 & 2: Delete tenant databases
    await deleteAllTenantDatabases();
    
    // Step 3: Delete all tenants
    await deleteAllTenants();
    
    // Step 4: Delete all users except superadmin
    await deleteAllUsersExceptSuperadmin();
    
    // Step 5: Delete tenant-specific data
    await deleteTenantSpecificData();
    
    // Step 6: Verify superadmin
    const superadminExists = await verifySuperadmin();
    
    console.log('\n' + '='.repeat(60));
    if (dryRun) {
      console.log('✅ DRY RUN completed - No changes were made');
      console.log('   Run without --dry-run to apply changes');
    } else if (superadminExists) {
      console.log('✅ Cleanup completed successfully!');
      console.log('   All data deleted except superadmin user');
    } else {
      console.log('❌ Cleanup completed with errors');
      console.log('   Superadmin user not found!');
      process.exit(1);
    }
  } catch (error) {
    console.error('\n❌ Cleanup failed:', error);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Database connection closed');
  }
}

// Run cleanup
if (require.main === module) {
  main();
}

module.exports = { main };

