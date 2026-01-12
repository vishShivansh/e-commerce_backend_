const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const TenantSettings = require('../models/TenantSettings');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const verifySettingsTenantId = async () => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Verifying TenantSettings have tenantId...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Find all tenants
    const tenants = await Tenant.find({}).select('_id name subdomain settings');
    console.log(`Found ${tenants.length} tenant(s) in database\n`);

    // Find all TenantSettings
    const allSettings = await TenantSettings.find({}).select('_id tenantId companyName createdAt updatedAt');
    console.log(`Found ${allSettings.length} TenantSettings document(s)\n`);

    // Check for settings without tenantId
    const settingsWithoutTenant = allSettings.filter(s => !s.tenantId);
    
    if (settingsWithoutTenant.length > 0) {
      console.log(`⚠️  Found ${settingsWithoutTenant.length} TenantSettings WITHOUT tenantId:\n`);
      settingsWithoutTenant.forEach(s => {
        console.log(`  - ID: ${s._id}`);
        console.log(`    Company: ${s.companyName || 'N/A'}`);
        console.log(`    Created: ${s.createdAt}`);
        console.log(`    Updated: ${s.updatedAt}\n`);
      });
    } else {
      console.log('✅ All TenantSettings have tenantId\n');
    }

    // Verify each tenant has settings
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Verifying tenant-settings relationships...');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    for (const tenant of tenants) {
      console.log(`Tenant: ${tenant.name} (${tenant.subdomain})`);
      console.log(`  Tenant ID: ${tenant._id}`);
      
      // Check if tenant has settings reference
      if (tenant.settings) {
        console.log(`  ✅ Has settings reference: ${tenant.settings}`);
        
        const settings = await TenantSettings.findById(tenant.settings);
        if (settings) {
          if (settings.tenantId && settings.tenantId.toString() === tenant._id.toString()) {
            console.log(`  ✅ Settings tenantId matches tenant ID`);
          } else {
            console.log(`  ⚠️  Settings tenantId mismatch!`);
            console.log(`     Settings tenantId: ${settings.tenantId}`);
            console.log(`     Tenant ID: ${tenant._id}`);
          }
        } else {
          console.log(`  ❌ Settings reference points to non-existent document`);
        }
      } else {
        console.log(`  ⚠️  No settings reference in tenant`);
        
        // Check if settings exist by tenantId
        const settingsByTenantId = await TenantSettings.findOne({ tenantId: tenant._id });
        if (settingsByTenantId) {
          console.log(`  ✅ Found settings by tenantId: ${settingsByTenantId._id}`);
          console.log(`  ⚠️  But tenant.settings is not linked!`);
        } else {
          console.log(`  ❌ No settings found for this tenant`);
        }
      }
      console.log('');
    }

    // Check for orphaned settings (settings with tenantId that doesn't exist)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Checking for orphaned settings...');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const tenantIds = tenants.map(t => t._id.toString());
    const orphanedSettings = allSettings.filter(s => {
      if (!s.tenantId) return false;
      return !tenantIds.includes(s.tenantId.toString());
    });

    if (orphanedSettings.length > 0) {
      console.log(`⚠️  Found ${orphanedSettings.length} orphaned TenantSettings:\n`);
      orphanedSettings.forEach(s => {
        console.log(`  - ID: ${s._id}`);
        console.log(`    TenantId: ${s.tenantId} (tenant not found)`);
        console.log(`    Company: ${s.companyName || 'N/A'}\n`);
      });
    } else {
      console.log('✅ No orphaned settings found\n');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ Verification complete!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (error) {
    console.error('Error verifying settings:', error);
    console.error('Error stack:', error.stack);
  } finally {
    await disconnectDB();
  }
};

verifySettingsTenantId();

