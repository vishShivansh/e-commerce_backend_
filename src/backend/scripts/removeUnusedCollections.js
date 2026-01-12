/**
 * Script to remove unused collections from main database
 * These collections have been migrated to tenant-specific databases
 * 
 * WARNING: This script will DELETE data from main database!
 * Only run this after confirming all data has been migrated to tenant databases.
 * 
 * Usage: node src/backend/scripts/removeUnusedCollections.js [--dry-run]
 */

// Try multiple paths for .env file
const path = require('path');
const envPath1 = path.join(__dirname, '../../../.env');
const envPath2 = path.join(__dirname, '../../.env');
require('dotenv').config({ path: require('fs').existsSync(envPath1) ? envPath1 : envPath2 });
const mongoose = require('mongoose');

// Collections that should be removed from main DB (moved to tenant DB)
const COLLECTIONS_TO_REMOVE = [
  'products',
  'categories',
  'subcategories',
  'productattributes',
  'orders',
  'blogs',
  'banners',
  'workshops',
  'seos',
  'reviews',
  'coupons',
  'workshopbookings',
  'billings',
  'aiconfigs',
  'automations',
  'conversations',
  'workflows',
  'settings' // Old Settings model (replaced by tenant-specific Settings)
];

// Collections that should STAY in main DB
const COLLECTIONS_TO_KEEP = [
  'tenants',
  'users',
  'tenantmodules',
  'tenantsettings' // Keep for backward compatibility during migration
];

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ Error connecting to MongoDB:', error);
    process.exit(1);
  }
}

async function removeUnusedCollections(dryRun = false) {
  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    
    console.log('\n📋 Current collections in main database:');
    collections.forEach(col => {
      const shouldRemove = COLLECTIONS_TO_REMOVE.includes(col.name.toLowerCase());
      const shouldKeep = COLLECTIONS_TO_KEEP.includes(col.name.toLowerCase());
      const status = shouldRemove ? '❌ REMOVE' : shouldKeep ? '✅ KEEP' : '⚠️ UNKNOWN';
      console.log(`  ${status}: ${col.name}`);
    });
    
    if (dryRun) {
      console.log('\n🔍 [DRY RUN] Would remove the following collections:');
      COLLECTIONS_TO_REMOVE.forEach(colName => {
        const exists = collections.find(c => c.name.toLowerCase() === colName.toLowerCase());
        if (exists) {
          console.log(`  - ${exists.name} (${exists.name} collection)`);
        } else {
          console.log(`  - ${colName} (not found)`);
        }
      });
      console.log('\n⚠️ This was a DRY RUN. No collections were removed.');
      return;
    }
    
    console.log('\n🗑️ Removing unused collections...');
    let removedCount = 0;
    
    for (const colName of COLLECTIONS_TO_REMOVE) {
      const collection = collections.find(c => c.name.toLowerCase() === colName.toLowerCase());
      if (collection) {
        try {
          await db.collection(collection.name).drop();
          console.log(`  ✅ Removed: ${collection.name}`);
          removedCount++;
        } catch (error) {
          if (error.code === 26) {
            console.log(`  ⚠️ Collection ${collection.name} does not exist (already removed)`);
          } else {
            console.error(`  ❌ Error removing ${collection.name}:`, error.message);
          }
        }
      } else {
        console.log(`  ⚠️ Collection ${colName} not found (may already be removed)`);
      }
    }
    
    console.log(`\n✅ Removed ${removedCount} collection(s) from main database`);
    console.log('\n📋 Remaining collections in main database:');
    const remainingCollections = await db.listCollections().toArray();
    remainingCollections.forEach(col => {
      console.log(`  - ${col.name}`);
    });
    
  } catch (error) {
    console.error('❌ Error removing collections:', error);
    throw error;
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  
  if (dryRun) {
    console.log('🔍 DRY RUN MODE - No collections will be removed\n');
  } else {
    console.log('⚠️ WARNING: This will DELETE collections from the main database!');
    console.log('⚠️ Make sure all data has been migrated to tenant databases.\n');
  }
  
  try {
    await connectDB();
    await removeUnusedCollections(dryRun);
    await mongoose.connection.close();
    console.log('\n✅ Script completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Script failed:', error);
    await mongoose.connection.close();
    process.exit(1);
  }
}

main();

