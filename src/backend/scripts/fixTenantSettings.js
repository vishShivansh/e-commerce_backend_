const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const TenantSettings = require('../models/TenantSettings');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const fixTenantSettings = async (dryRun = true) => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(dryRun ? 'DRY RUN - Tenant Settings Fix' : 'FIXING TENANT SETTINGS');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    const tenants = await Tenant.find({}).select('name subdomain customDomain status settings _id');
    console.log(`Found ${tenants.length} tenants\n`);
    
    const fixes = [];
    
    for (const tenant of tenants) {
      console.log(`\nProcessing: ${tenant.name} (${tenant._id})`);
      
      // Fix 1: Settings exist but tenant.settings reference is missing
      const settingsByTenantId = await TenantSettings.findOne({ tenantId: tenant._id });
      if (settingsByTenantId && (!tenant.settings || tenant.settings.toString() !== settingsByTenantId._id.toString())) {
        console.log(`  🔧 Fix: Linking settings to tenant`);
        console.log(`     Settings ID: ${settingsByTenantId._id}`);
        if (!dryRun) {
          await Tenant.findByIdAndUpdate(tenant._id, { settings: settingsByTenantId._id });
          console.log(`     ✅ Fixed: tenant.settings now points to ${settingsByTenantId._id}`);
        } else {
          console.log(`     [DRY RUN] Would update tenant.settings to ${settingsByTenantId._id}`);
        }
        fixes.push({ tenant: tenant.name, fix: 'LINKED_SETTINGS', settingsId: settingsByTenantId._id });
      }
      
      // Fix 2: Tenant has broken reference (settings document doesn't exist)
      if (tenant.settings) {
        const settingsByRef = await TenantSettings.findById(tenant.settings);
        if (!settingsByRef) {
          console.log(`  🔧 Fix: Removing broken settings reference`);
          if (!dryRun) {
            await Tenant.findByIdAndUpdate(tenant._id, { $unset: { settings: 1 } });
            console.log(`     ✅ Fixed: Removed broken reference`);
          } else {
            console.log(`     [DRY RUN] Would remove broken reference`);
          }
          fixes.push({ tenant: tenant.name, fix: 'REMOVED_BROKEN_REF' });
        }
      }
      
      // Fix 3: Settings exist but tenantId doesn't match tenant._id
      if (settingsByTenantId && settingsByTenantId.tenantId.toString() !== tenant._id.toString()) {
        console.log(`  🔧 Fix: Updating settings.tenantId to match tenant._id`);
        if (!dryRun) {
          await TenantSettings.findByIdAndUpdate(settingsByTenantId._id, { tenantId: tenant._id });
          console.log(`     ✅ Fixed: Updated settings.tenantId to ${tenant._id}`);
        } else {
          console.log(`     [DRY RUN] Would update settings.tenantId to ${tenant._id}`);
        }
        fixes.push({ tenant: tenant.name, fix: 'FIXED_TENANT_ID_MISMATCH' });
      }
      
      // Fix 4: No settings exist - create default (but don't auto-create, just report)
      if (!settingsByTenantId) {
        console.log(`  ⚠️  No settings found - will be auto-created on first /api/public/settings call`);
        fixes.push({ tenant: tenant.name, fix: 'NO_SETTINGS', action: 'AUTO_CREATE_ON_API_CALL' });
      }
    }
    
    console.log('\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('FIX SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    if (fixes.length === 0) {
      console.log('✅ No fixes needed - all tenants are properly configured');
    } else {
      console.log(`Applied ${fixes.length} fix(es):\n`);
      fixes.forEach((f, idx) => {
        console.log(`${idx + 1}. ${f.tenant}: ${f.fix}`);
        if (f.settingsId) console.log(`   Settings ID: ${f.settingsId}`);
        if (f.action) console.log(`   Action: ${f.action}`);
      });
      
      if (dryRun) {
        console.log('\n⚠️  This was a DRY RUN. No changes were made.');
        console.log('To apply fixes, run: node src/backend/scripts/fixTenantSettings.js --apply');
      } else {
        console.log('\n✅ All fixes have been applied');
      }
    }

  } catch (error) {
    console.error('Error fixing tenant settings:', error);
    console.error(error.stack);
  } finally {
    await disconnectDB();
  }
};

// Check command line arguments
const args = process.argv.slice(2);
const applyFixes = args.includes('--apply') || args.includes('-a');

fixTenantSettings(!applyFixes);

