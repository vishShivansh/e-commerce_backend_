/**
 * Migration Script: Add tenantId to existing data
 * 
 * This script helps migrate existing data to support multi-tenancy.
 * It assigns existing data to a default tenant or creates a default tenant.
 * 
 * Usage: node scripts/migrateTenantData.js [--tenant-id=<id>] [--dry-run]
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const Banner = require('../models/Banner');
const Blog = require('../models/Blog');
const Review = require('../models/Review');
const Workshop = require('../models/Workshop');
const WorkshopBooking = require('../models/WorkshopBooking');
const SEO = require('../models/SEO');
const Automation = require('../models/Automation');
const Workflow = require('../models/Workflow');
const Conversation = require('../models/Conversation');
const AIConfig = require('../models/AIConfig');

// Parse command line arguments
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const tenantIdArg = args.find(arg => arg.startsWith('--tenant-id='));
const tenantId = tenantIdArg ? tenantIdArg.split('=')[1] : null;

const MODELS_TO_MIGRATE = [
  { model: Product, name: 'Product' },
  { model: Order, name: 'Order' },
  { model: Category, name: 'Category' },
  { model: Subcategory, name: 'Subcategory' },
  { model: Banner, name: 'Banner' },
  { model: Blog, name: 'Blog' },
  { model: Review, name: 'Review' },
  { model: Workshop, name: 'Workshop' },
  { model: WorkshopBooking, name: 'WorkshopBooking' },
  { model: SEO, name: 'SEO' },
  { model: Automation, name: 'Automation' },
  { model: Workflow, name: 'Workflow' },
  { model: Conversation, name: 'Conversation' },
  { model: AIConfig, name: 'AIConfig' }
];

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/shilpani', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
}

async function getOrCreateDefaultTenant() {
  if (tenantId) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      throw new Error(`Tenant with ID ${tenantId} not found`);
    }
    console.log(`✅ Using existing tenant: ${tenant.name} (${tenant._id})`);
    return tenant._id;
  }

  // Try to find an existing default tenant
  let tenant = await Tenant.findOne({ name: 'Default Tenant' });
  
  if (!tenant) {
    // Find a superadmin user to be the owner
    const superAdmin = await User.findOne({ role: 'superadmin' });
    
    if (!superAdmin) {
      throw new Error('No superadmin user found. Please create a superadmin first.');
    }

    if (dryRun) {
      console.log('🔍 [DRY RUN] Would create default tenant');
      return null;
    }

    tenant = await Tenant.create({
      name: 'Default Tenant',
      subdomain: 'default',
      status: 'active',
      plan: 'enterprise',
      owner: superAdmin._id
    });
    console.log(`✅ Created default tenant: ${tenant.name} (${tenant._id})`);
  } else {
    console.log(`✅ Using existing default tenant: ${tenant.name} (${tenant._id})`);
  }

  return tenant._id;
}

async function migrateModel(Model, modelName, defaultTenantId) {
  if (!defaultTenantId) {
    console.log(`⏭️  [DRY RUN] Skipping ${modelName} migration`);
    return { count: 0, updated: 0 };
  }

  try {
    // Count documents without tenantId
    const count = await Model.countDocuments({ tenantId: { $exists: false } });
    
    if (count === 0) {
      console.log(`✅ ${modelName}: All documents already have tenantId`);
      return { count: 0, updated: 0 };
    }

    console.log(`📊 ${modelName}: Found ${count} documents without tenantId`);

    if (dryRun) {
      console.log(`🔍 [DRY RUN] Would update ${count} ${modelName} documents`);
      return { count, updated: 0 };
    }

    // Update all documents without tenantId
    const result = await Model.updateMany(
      { tenantId: { $exists: false } },
      { $set: { tenantId: defaultTenantId } }
    );

    console.log(`✅ ${modelName}: Updated ${result.modifiedCount} documents`);
    return { count, updated: result.modifiedCount };
  } catch (error) {
    console.error(`❌ Error migrating ${modelName}:`, error.message);
    return { count: 0, updated: 0, error: error.message };
  }
}

async function migrateUsers(defaultTenantId) {
  if (!defaultTenantId) {
    console.log(`⏭️  [DRY RUN] Skipping User migration`);
    return { count: 0, updated: 0 };
  }

  try {
    // Count users without tenantId (excluding superadmin)
    const count = await User.countDocuments({
      tenantId: { $exists: false },
      role: { $ne: 'superadmin' }
    });

    if (count === 0) {
      console.log(`✅ User: All non-superadmin users already have tenantId`);
      return { count: 0, updated: 0 };
    }

    console.log(`📊 User: Found ${count} users without tenantId`);

    if (dryRun) {
      console.log(`🔍 [DRY RUN] Would update ${count} User documents`);
      return { count, updated: 0 };
    }

    // Update all non-superadmin users without tenantId
    const result = await User.updateMany(
      {
        tenantId: { $exists: false },
        role: { $ne: 'superadmin' }
      },
      { $set: { tenantId: defaultTenantId } }
    );

    console.log(`✅ User: Updated ${result.modifiedCount} documents`);
    return { count, updated: result.modifiedCount };
  } catch (error) {
    console.error(`❌ Error migrating User:`, error.message);
    return { count: 0, updated: 0, error: error.message };
  }
}

async function main() {
  console.log('🚀 Starting Tenant Data Migration');
  console.log(`Mode: ${dryRun ? 'DRY RUN (no changes will be made)' : 'LIVE (changes will be saved)'}`);
  console.log('');

  await connectDB();

  try {
    const defaultTenantId = await getOrCreateDefaultTenant();
    console.log('');

    const results = {
      users: await migrateUsers(defaultTenantId),
      models: {}
    };

    for (const { model, name } of MODELS_TO_MIGRATE) {
      results.models[name] = await migrateModel(model, name, defaultTenantId);
    }

    console.log('');
    console.log('📊 Migration Summary:');
    console.log('===================');
    console.log(`Users: ${results.users.updated}/${results.users.count} updated`);
    
    for (const [name, result] of Object.entries(results.models)) {
      console.log(`${name}: ${result.updated}/${result.count} updated`);
    }

    if (dryRun) {
      console.log('');
      console.log('⚠️  This was a DRY RUN. No changes were made.');
      console.log('Run without --dry-run to apply changes.');
    } else {
      console.log('');
      console.log('✅ Migration completed successfully!');
    }
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Database connection closed');
  }
}

// Run migration
if (require.main === module) {
  main();
}

module.exports = { main };

