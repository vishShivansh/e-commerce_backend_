/**
 * Script to fix the customDomain unique index issue
 * 
 * This script:
 * 1. Drops the existing customDomain index
 * 2. Creates a new partial index that excludes null/empty values
 * 3. Updates existing tenants to use undefined instead of null for customDomain
 * 
 * Run: node scripts/fixCustomDomainIndex.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');

async function fixCustomDomainIndex() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!mongoUri) {
      console.error('❌ MONGODB_URI not found in environment variables');
      process.exit(1);
    }

    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const collection = db.collection('tenants');

    // Step 1: Drop existing customDomain index
    console.log('\n📋 Step 1: Dropping existing customDomain index...');
    try {
      await collection.dropIndex('customDomain_1');
      console.log('   ✅ Dropped existing customDomain_1 index');
    } catch (error) {
      if (error.code === 27) {
        console.log('   ℹ️  Index customDomain_1 does not exist (this is okay)');
      } else {
        console.error('   ⚠️  Error dropping index:', error.message);
      }
    }

    // Step 2: Update all tenants with customDomain: null to customDomain: undefined
    console.log('\n📋 Step 2: Updating tenants with null customDomain...');
    const result = await collection.updateMany(
      { customDomain: null },
      { $unset: { customDomain: '' } }
    );
    console.log(`   ✅ Updated ${result.modifiedCount} tenant(s) with null customDomain`);

    // Step 3: Create new partial index
    console.log('\n📋 Step 3: Creating new partial index for customDomain...');
    await collection.createIndex(
      { customDomain: 1 },
      {
        unique: true,
        partialFilterExpression: {
          customDomain: { $exists: true, $ne: null, $ne: '' }
        },
        name: 'customDomain_1'
      }
    );
    console.log('   ✅ Created new partial index for customDomain');

    // Step 4: Verify the index
    console.log('\n📋 Step 4: Verifying index...');
    const indexes = await collection.indexes();
    const customDomainIndex = indexes.find(idx => idx.name === 'customDomain_1');
    
    if (customDomainIndex) {
      console.log('   ✅ Index exists:', {
        name: customDomainIndex.name,
        unique: customDomainIndex.unique,
        partialFilterExpression: customDomainIndex.partialFilterExpression
      });
    } else {
      console.error('   ❌ Index not found!');
    }

    // Step 5: Test - count tenants with null/undefined customDomain
    console.log('\n📋 Step 5: Verifying data...');
    const tenantsWithNull = await collection.countDocuments({ customDomain: null });
    const tenantsWithUndefined = await collection.countDocuments({ customDomain: { $exists: false } });
    const tenantsWithValue = await collection.countDocuments({ 
      customDomain: { $exists: true, $ne: null, $ne: '' } 
    });
    
    console.log(`   📊 Tenants with customDomain: null → ${tenantsWithNull}`);
    console.log(`   📊 Tenants with customDomain: undefined → ${tenantsWithUndefined}`);
    console.log(`   📊 Tenants with customDomain: value → ${tenantsWithValue}`);
    console.log(`   📊 Total tenants → ${await collection.countDocuments({})}`);

    if (tenantsWithNull === 0) {
      console.log('\n✅ Success! All tenants have been updated. The index should now work correctly.');
    } else {
      console.log('\n⚠️  Warning: Some tenants still have customDomain: null');
      console.log('   You may need to run this script again or manually update them.');
    }

    console.log('\n✅ Index fix completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error fixing index:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n📴 Disconnected from MongoDB');
  }
}

// Run the script
fixCustomDomainIndex();
