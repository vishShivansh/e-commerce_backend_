const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const TenantSettings = require('../models/TenantSettings');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const checkTenantSettings = async () => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Checking Tenant Settings...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Get all tenants
    const tenants = await Tenant.find({}).select('name subdomain customDomain status settings');
    
    console.log(`Found ${tenants.length} tenants:\n`);
    
    for (const tenant of tenants) {
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`Tenant: ${tenant.name}`);
      console.log(`  ID: ${tenant._id}`);
      console.log(`  Subdomain: "${tenant.subdomain || 'N/A'}"`);
      console.log(`  Custom Domain: "${tenant.customDomain || 'N/A'}"`);
      console.log(`  Status: ${tenant.status}`);
      console.log(`  Settings Reference: ${tenant.settings || 'N/A'}`);
      
      // Check if settings exist
      let settings = null;
      if (tenant.settings) {
        settings = await TenantSettings.findById(tenant.settings);
      }
      
      // Also try to find by tenantId
      if (!settings) {
        settings = await TenantSettings.findOne({ tenantId: tenant._id });
      }
      
      if (settings) {
        console.log(`  ✅ Settings Found:`);
        console.log(`     - Company Name: ${settings.companyName || 'N/A'}`);
        console.log(`     - Email: ${settings.email || 'N/A'}`);
        console.log(`     - Logo: ${settings.logo ? 'Yes' : 'No'}`);
        console.log(`     - Has Address: ${settings.address ? 'Yes' : 'No'}`);
        console.log(`     - Has Payment API: ${settings.paymentApi ? 'Yes' : 'No'}`);
        
        // Check if settings are linked to tenant
        if (!tenant.settings || tenant.settings.toString() !== settings._id.toString()) {
          console.log(`  ⚠️  WARNING: Settings exist but not linked to tenant!`);
          console.log(`     Tenant settings ref: ${tenant.settings || 'null'}`);
          console.log(`     Settings ID: ${settings._id}`);
        }
      } else {
        console.log(`  ❌ No Settings Found`);
        console.log(`     This tenant will get default settings when accessing /api/public/settings`);
      }
      
      // Check tenant status for public access
      if (tenant.status !== 'active' && tenant.status !== 'trial') {
        console.log(`  ⚠️  WARNING: Tenant status is "${tenant.status}"`);
        console.log(`     Public routes will NOT work for this tenant (only 'active' or 'trial' allowed)`);
      }
      
      console.log('');
    }
    
    // Summary
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Summary:');
    const tenantsWithSettings = await Promise.all(
      tenants.map(async (t) => {
        let hasSettings = false;
        if (t.settings) {
          const s = await TenantSettings.findById(t.settings);
          hasSettings = !!s;
        }
        if (!hasSettings) {
          const s = await TenantSettings.findOne({ tenantId: t._id });
          hasSettings = !!s;
        }
        return { tenant: t, hasSettings };
      })
    );
    
    const withSettings = tenantsWithSettings.filter(t => t.hasSettings).length;
    const withoutSettings = tenantsWithSettings.filter(t => !t.hasSettings).length;
    const activeTenants = tenants.filter(t => t.status === 'active' || t.status === 'trial').length;
    const inactiveTenants = tenants.filter(t => t.status !== 'active' && t.status !== 'trial').length;
    
    console.log(`  Total Tenants: ${tenants.length}`);
    console.log(`  Tenants with Settings: ${withSettings}`);
    console.log(`  Tenants without Settings: ${withoutSettings}`);
    console.log(`  Active/Trial Tenants: ${activeTenants}`);
    console.log(`  Suspended/Expired Tenants: ${inactiveTenants}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (error) {
    console.error('Error checking tenant settings:', error);
  } finally {
    await disconnectDB();
  }
};

checkTenantSettings();

