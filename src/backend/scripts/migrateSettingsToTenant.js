const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const TenantSettings = require('../models/TenantSettings');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const migrateSettingsToTenant = async () => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Migrating Settings to Tenant-based System...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Find all tenants
    const tenants = await Tenant.find({}).select('_id name subdomain settings');
    console.log(`Found ${tenants.length} tenant(s) in database\n`);

    // Find all TenantSettings without tenantId or with missing tenantId
    const allSettings = await TenantSettings.find({});
    console.log(`Found ${allSettings.length} TenantSettings document(s)\n`);

    let updatedCount = 0;
    let createdCount = 0;
    let skippedCount = 0;

    for (const tenant of tenants) {
      console.log(`\nProcessing tenant: ${tenant.name} (${tenant.subdomain})`);
      console.log(`  Tenant ID: ${tenant._id}`);

      // Check if tenant already has settings linked
      let settings = null;
      
      if (tenant.settings) {
        // Try to find settings by the linked ID
        settings = await TenantSettings.findById(tenant.settings);
        if (settings) {
          console.log(`  ✅ Found linked settings: ${settings._id}`);
          
          // Update tenantId if missing or incorrect
          if (!settings.tenantId || settings.tenantId.toString() !== tenant._id.toString()) {
            settings.tenantId = tenant._id;
            await settings.save();
            console.log(`  ✅ Updated tenantId in settings`);
            updatedCount++;
          } else {
            console.log(`  ⏭️  Settings already has correct tenantId`);
            skippedCount++;
          }
        }
      }

      // If no settings found, check if there's a settings without tenantId that matches this tenant
      if (!settings) {
        // Try to find settings by company name match (for migration)
        const settingsByName = await TenantSettings.findOne({
          $or: [
            { tenantId: { $exists: false } },
            { tenantId: null }
          ],
          companyName: { $regex: new RegExp(tenant.name, 'i') }
        });

        if (settingsByName) {
          console.log(`  🔄 Found settings by name match: ${settingsByName._id}`);
          settingsByName.tenantId = tenant._id;
          await settingsByName.save();
          
          // Link to tenant
          tenant.settings = settingsByName._id;
          await tenant.save();
          
          console.log(`  ✅ Migrated and linked settings to tenant`);
          updatedCount++;
          settings = settingsByName;
        } else {
          // Create new settings for this tenant
          console.log(`  ➕ Creating new TenantSettings for tenant`);
          settings = await TenantSettings.create({
            tenantId: tenant._id,
            companyName: tenant.name || 'My Store'
          });
          
          // Link to tenant
          tenant.settings = settings._id;
          await tenant.save();
          
          console.log(`  ✅ Created and linked new settings: ${settings._id}`);
          createdCount++;
        }
      }

      // Check for any orphaned settings (settings with this tenantId but not linked)
      const orphanedSettings = await TenantSettings.find({
        tenantId: tenant._id,
        _id: { $ne: tenant.settings }
      });

      if (orphanedSettings.length > 0) {
        console.log(`  ⚠️  Found ${orphanedSettings.length} orphaned settings document(s)`);
        // Optionally merge or delete orphaned settings
        // For now, just log them
      }
    }

    // Find and report any settings without tenantId
    const settingsWithoutTenant = await TenantSettings.find({
      $or: [
        { tenantId: { $exists: false } },
        { tenantId: null }
      ]
    });

    if (settingsWithoutTenant.length > 0) {
      console.log(`\n⚠️  Found ${settingsWithoutTenant.length} TenantSettings document(s) without tenantId:`);
      settingsWithoutTenant.forEach(s => {
        console.log(`  - ID: ${s._id}, Company: ${s.companyName || 'N/A'}`);
      });
      console.log(`\n  These settings cannot be properly linked to tenants.`);
      console.log(`  Please manually assign them to tenants or delete them.`);
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ Migration complete!');
    console.log(`   Updated: ${updatedCount} settings document(s)`);
    console.log(`   Created: ${createdCount} new settings document(s)`);
    console.log(`   Skipped: ${skippedCount} settings document(s)`);
    console.log(`   Orphaned: ${settingsWithoutTenant.length} settings document(s)`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (error) {
    console.error('Error migrating settings:', error);
    console.error('Error stack:', error.stack);
  } finally {
    await disconnectDB();
  }
};

migrateSettingsToTenant();

