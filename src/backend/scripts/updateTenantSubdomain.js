const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const updateTenantSubdomain = async () => {
  await connectDB();
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Updating tenant subdomain...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Find tenant with subdomain "shilpani"
    const tenant = await Tenant.findOne({ subdomain: 'shilpani' });
    
    if (tenant) {
      console.log(`Found tenant: ${tenant.name}`);
      console.log(`Current subdomain: "${tenant.subdomain}"`);
      console.log(`Updating to: "shipani"\n`);
      
      tenant.subdomain = 'shipani';
      await tenant.save();
      
      console.log('✅ Successfully updated tenant subdomain to "shipani"');
      console.log(`   Tenant: ${tenant.name}`);
      console.log(`   New subdomain: ${tenant.subdomain}`);
    } else {
      console.log('❌ No tenant found with subdomain "shilpani"');
      console.log('\nAvailable tenants:');
      const allTenants = await Tenant.find({}).select('name subdomain');
      allTenants.forEach(t => console.log(`  - ${t.name}: "${t.subdomain}"`));
    }

  } catch (error) {
    console.error('Error updating tenant subdomain:', error);
  } finally {
    await disconnectDB();
  }
};

updateTenantSubdomain();

