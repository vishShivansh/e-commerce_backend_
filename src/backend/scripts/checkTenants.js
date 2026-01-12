const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const checkTenants = async () => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Checking all tenants in database...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    const tenants = await Tenant.find({}).select('name subdomain status customDomain');
    console.log(`Found ${tenants.length} tenant(s) in database:\n`);

    tenants.forEach((tenant, index) => {
      console.log(`${index + 1}. ${tenant.name}`);
      console.log(`   Subdomain: "${tenant.subdomain}"`);
      console.log(`   Custom Domain: ${tenant.customDomain || 'None'}`);
      console.log(`   Status: ${tenant.status}`);
      console.log('');
    });

    // Check for "shipani" vs "shilpani"
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Checking for subdomain variations:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    const shipani = await Tenant.findOne({ subdomain: 'shipani' });
    const shilpani = await Tenant.findOne({ subdomain: 'shilpani' });
    
    if (shipani) {
      console.log('✅ Found tenant with subdomain "shipani":', shipani.name);
    } else {
      console.log('❌ No tenant found with subdomain "shipani"');
    }
    
    if (shilpani) {
      console.log('✅ Found tenant with subdomain "shilpani":', shilpani.name);
    } else {
      console.log('❌ No tenant found with subdomain "shilpani"');
    }

  } catch (error) {
    console.error('Error checking tenants:', error);
  } finally {
    await disconnectDB();
  }
};

checkTenants();

