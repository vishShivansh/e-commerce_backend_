/**
 * Script to check if tenant databases exist
 * 
 * This script verifies:
 * 1. All tenants in main database
 * 2. Whether their corresponding tenant databases exist
 * 3. Collections in each tenant database
 * 
 * Run: node scripts/checkTenantDatabases.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const { checkAllTenantDatabases, getTenantDatabaseName } = require('../config/tenantDatabase');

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
  console.log('🔍 TENANT DATABASE VERIFICATION');
  console.log('='.repeat(60));
  console.log('');

  await connectDB();

  try {
    // Get all tenants
    const tenants = await Tenant.find({}).select('_id name subdomain status plan createdAt');
    console.log(`📋 Found ${tenants.length} tenant(s) in main database\n`);

    if (tenants.length === 0) {
      console.log('ℹ️  No tenants found. Create a tenant to generate tenant databases.');
      await mongoose.connection.close();
      return;
    }

    // Check all tenant databases
    console.log('🔍 Checking tenant databases...\n');
    const results = await checkAllTenantDatabases();

    // Display results
    let existingCount = 0;
    let missingCount = 0;

    console.log('='.repeat(60));
    console.log('TENANT DATABASE STATUS');
    console.log('='.repeat(60));
    console.log('');

    results.forEach((result, index) => {
      const statusIcon = result.exists ? '✅' : '❌';
      const statusText = result.exists ? 'EXISTS' : 'MISSING';
      
      console.log(`${index + 1}. ${statusIcon} ${result.tenantName}`);
      console.log(`   Tenant ID: ${result.tenantId}`);
      console.log(`   Subdomain: ${result.subdomain || 'N/A'}`);
      console.log(`   Database: ${result.databaseName}`);
      console.log(`   Status: ${statusText}`);
      
      if (result.exists) {
        existingCount++;
        console.log(`   Collections: ${result.collectionCount} (${result.collections.join(', ') || 'none'})`);
      } else {
        missingCount++;
        if (result.error) {
          console.log(`   Error: ${result.error}`);
        }
      }
      console.log('');
    });

    // Summary
    console.log('='.repeat(60));
    console.log('SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Tenants: ${tenants.length}`);
    console.log(`✅ Databases Created: ${existingCount}`);
    console.log(`❌ Databases Missing: ${missingCount}`);
    console.log('');

    if (missingCount > 0) {
      console.log('⚠️  WARNING: Some tenant databases are missing!');
      console.log('   These tenants may have been created before database-per-tenant was implemented.');
      console.log('   You may need to create these databases manually or run a migration.\n');
    } else {
      console.log('✅ All tenant databases exist!\n');
    }

  } catch (error) {
    console.error('❌ Error checking tenant databases:', error);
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

