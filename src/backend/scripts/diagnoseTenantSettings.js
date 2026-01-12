const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const TenantSettings = require('../models/TenantSettings');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const diagnoseTenantSettings = async () => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('DIAGNOSING TENANT SETTINGS ISSUES');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Get all tenants
    const tenants = await Tenant.find({}).select('name subdomain customDomain status settings _id');
    
    console.log(`Found ${tenants.length} tenants in database\n`);
    
    const issues = [];
    const working = [];
    
    for (const tenant of tenants) {
      console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`Tenant: ${tenant.name}`);
      console.log(`  ID: ${tenant._id}`);
      console.log(`  Subdomain: "${tenant.subdomain || 'N/A'}"`);
      console.log(`  Custom Domain: "${tenant.customDomain || 'N/A'}"`);
      console.log(`  Status: ${tenant.status}`);
      console.log(`  Tenant.settings reference: ${tenant.settings || 'NOT SET'}`);
      
      const tenantIssues = [];
      
      // Check 1: Tenant status
      if (tenant.status !== 'active' && tenant.status !== 'trial') {
        tenantIssues.push({
          type: 'STATUS',
          severity: 'HIGH',
          message: `Tenant status is "${tenant.status}" - Public routes will NOT work (only 'active' or 'trial' allowed)`
        });
      }
      
      // Check 2: Find settings by tenant.settings reference
      let settingsByRef = null;
      if (tenant.settings) {
        settingsByRef = await TenantSettings.findById(tenant.settings);
        if (settingsByRef) {
          console.log(`  ✅ Settings found via tenant.settings reference`);
          console.log(`     Settings ID: ${settingsByRef._id}`);
          console.log(`     Settings tenantId: ${settingsByRef.tenantId}`);
          
          // Check if tenantId matches
          if (settingsByRef.tenantId.toString() !== tenant._id.toString()) {
            tenantIssues.push({
              type: 'MISMATCH',
              severity: 'HIGH',
              message: `Settings tenantId (${settingsByRef.tenantId}) does NOT match tenant._id (${tenant._id})`
            });
          }
        } else {
          tenantIssues.push({
            type: 'BROKEN_REF',
            severity: 'HIGH',
            message: `Tenant has settings reference (${tenant.settings}) but settings document not found`
          });
        }
      } else {
        console.log(`  ⚠️  Tenant.settings reference is NOT SET`);
      }
      
      // Check 3: Find settings by tenantId
      let settingsByTenantId = null;
      settingsByTenantId = await TenantSettings.findOne({ tenantId: tenant._id });
      
      if (settingsByTenantId) {
        console.log(`  ✅ Settings found via tenantId lookup`);
        console.log(`     Settings ID: ${settingsByTenantId._id}`);
        console.log(`     Company Name: ${settingsByTenantId.companyName || 'N/A'}`);
        
        // Check if reference is missing or wrong
        if (!tenant.settings) {
          tenantIssues.push({
            type: 'MISSING_REF',
            severity: 'MEDIUM',
            message: `Settings exist but tenant.settings reference is not set. Settings ID: ${settingsByTenantId._id}`
          });
        } else if (tenant.settings.toString() !== settingsByTenantId._id.toString()) {
          tenantIssues.push({
            type: 'WRONG_REF',
            severity: 'MEDIUM',
            message: `Tenant.settings (${tenant.settings}) points to different settings than tenantId lookup (${settingsByTenantId._id})`
          });
        }
      } else {
        console.log(`  ❌ No settings found via tenantId lookup`);
        tenantIssues.push({
          type: 'NO_SETTINGS',
          severity: 'HIGH',
          message: `No TenantSettings document found for this tenant. Frontend will get default settings.`
        });
      }
      
      // Check 4: Subdomain/Custom Domain for tenant detection
      if (!tenant.subdomain && !tenant.customDomain) {
        tenantIssues.push({
          type: 'NO_DOMAIN',
          severity: 'HIGH',
          message: `Tenant has no subdomain or customDomain - cannot be detected by frontend`
        });
      }
      
      // Summary for this tenant
      if (tenantIssues.length === 0) {
        console.log(`  ✅ NO ISSUES FOUND - Tenant should work correctly`);
        working.push({
          tenant: tenant.name,
          id: tenant._id,
          subdomain: tenant.subdomain,
          status: tenant.status
        });
      } else {
        console.log(`  ❌ FOUND ${tenantIssues.length} ISSUE(S):`);
        tenantIssues.forEach((issue, idx) => {
          console.log(`     ${idx + 1}. [${issue.severity}] ${issue.type}: ${issue.message}`);
        });
        issues.push({
          tenant: tenant.name,
          id: tenant._id,
          subdomain: tenant.subdomain,
          status: tenant.status,
          issues: tenantIssues
        });
      }
    }
    
    // Overall Summary
    console.log('\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    console.log(`Total Tenants: ${tenants.length}`);
    console.log(`✅ Working Tenants: ${working.length}`);
    console.log(`❌ Tenants with Issues: ${issues.length}\n`);
    
    if (working.length > 0) {
      console.log('Working Tenants:');
      working.forEach(t => {
        console.log(`  ✅ ${t.name} (${t.subdomain || 'no subdomain'}) - Status: ${t.status}`);
      });
      console.log('');
    }
    
    if (issues.length > 0) {
      console.log('Tenants with Issues:');
      issues.forEach(t => {
        console.log(`\n  ❌ ${t.name} (${t.subdomain || 'no subdomain'}) - Status: ${t.status}`);
        t.issues.forEach(issue => {
          console.log(`     [${issue.severity}] ${issue.type}: ${issue.message}`);
        });
      });
      
      console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('RECOMMENDED FIXES');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      
      // Group issues by type
      const fixes = {
        MISSING_REF: [],
        WRONG_REF: [],
        NO_SETTINGS: [],
        STATUS: [],
        NO_DOMAIN: [],
        BROKEN_REF: [],
        MISMATCH: []
      };
      
      issues.forEach(t => {
        t.issues.forEach(issue => {
          if (!fixes[issue.type]) fixes[issue.type] = [];
          fixes[issue.type].push({ tenant: t.name, tenantId: t.id, ...issue });
        });
      });
      
      // Print fixes
      if (fixes.MISSING_REF.length > 0) {
        console.log('1. FIX MISSING REFERENCES (Link existing settings to tenant):');
        fixes.MISSING_REF.forEach(f => {
          const settings = TenantSettings.findOne({ tenantId: f.tenantId });
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Run: await Tenant.findByIdAndUpdate('${f.tenantId}', { settings: '<settings_id>' })`);
        });
        console.log('');
      }
      
      if (fixes.WRONG_REF.length > 0) {
        console.log('2. FIX WRONG REFERENCES (Update tenant.settings to point to correct settings):');
        fixes.WRONG_REF.forEach(f => {
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Update tenant.settings to match settings found by tenantId`);
        });
        console.log('');
      }
      
      if (fixes.NO_SETTINGS.length > 0) {
        console.log('3. CREATE MISSING SETTINGS (Settings will be auto-created on first API call, but you can create manually):');
        fixes.NO_SETTINGS.forEach(f => {
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Settings will be auto-created when /api/public/settings is called`);
        });
        console.log('');
      }
      
      if (fixes.STATUS.length > 0) {
        console.log('4. FIX TENANT STATUS (Update status to "active" or "trial"):');
        fixes.STATUS.forEach(f => {
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Current status: ${f.message.match(/status is "([^"]+)"/)?.[1] || 'unknown'}`);
          console.log(`     Run: await Tenant.findByIdAndUpdate('${f.tenantId}', { status: 'active' })`);
        });
        console.log('');
      }
      
      if (fixes.NO_DOMAIN.length > 0) {
        console.log('5. ADD SUBDOMAIN OR CUSTOM DOMAIN:');
        fixes.NO_DOMAIN.forEach(f => {
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Add subdomain or customDomain so tenant can be detected`);
        });
        console.log('');
      }
      
      if (fixes.BROKEN_REF.length > 0) {
        console.log('6. FIX BROKEN REFERENCES (Settings document was deleted but tenant still references it):');
        fixes.BROKEN_REF.forEach(f => {
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Clear tenant.settings or create new settings and link`);
        });
        console.log('');
      }
      
      if (fixes.MISMATCH.length > 0) {
        console.log('7. FIX MISMATCHED tenantId IN SETTINGS:');
        fixes.MISMATCH.forEach(f => {
          console.log(`   - Tenant: ${f.tenant} (${f.tenantId})`);
          console.log(`     Update settings.tenantId to match tenant._id`);
        });
        console.log('');
      }
    }

  } catch (error) {
    console.error('Error diagnosing tenant settings:', error);
    console.error(error.stack);
  } finally {
    await disconnectDB();
  }
};

diagnoseTenantSettings();

