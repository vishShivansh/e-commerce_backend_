const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const Tenant = require('../models/Tenant');
const TenantModule = require('../models/TenantModule');

async function checkTenantModules() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    // Find the shipani tenant
    const tenant = await Tenant.findOne({ subdomain: 'shipani' });
    
    if (!tenant) {
      console.log('❌ Tenant "shipani" not found');
      process.exit(1);
    }
    
    console.log('\n📋 Tenant Info:');
    console.log('  ID:', tenant._id);
    console.log('  Name:', tenant.name);
    console.log('  Subdomain:', tenant.subdomain);
    console.log('  Plan:', tenant.plan);
    console.log('  Status:', tenant.status);
    
    // Get all modules for this tenant
    const tenantModules = await TenantModule.find({ tenantId: tenant._id });
    
    console.log('\n📦 Tenant Modules:');
    if (tenantModules.length === 0) {
      console.log('  ⚠️  No modules found!');
    } else {
      tenantModules.forEach(tm => {
        console.log(`  ${tm.enabled ? '✅' : '❌'} ${tm.moduleCode} - ${tm.enabled ? 'ENABLED' : 'DISABLED'}`);
        if (tm.enabledAt) {
          console.log(`     Enabled at: ${tm.enabledAt}`);
        }
      });
    }
    
    // Check specifically for WORKSHOPS
    const workshopModule = tenantModules.find(tm => tm.moduleCode === 'WORKSHOPS');
    console.log('\n🎪 WORKSHOPS Module:');
    if (!workshopModule) {
      console.log('  ❌ NOT FOUND in TenantModule collection');
      console.log('  ℹ️  You need to enable it via SaaS admin or create it manually');
    } else {
      console.log('  Status:', workshopModule.enabled ? '✅ ENABLED' : '❌ DISABLED');
      console.log('  Config:', JSON.stringify(workshopModule.config, null, 2));
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

checkTenantModules();

