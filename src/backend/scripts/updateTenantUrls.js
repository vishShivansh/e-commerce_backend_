const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const { USER_FRONTEND_URL } = require('../config/urls');

const updateTenantUrls = async () => {
  try {
    // Connect to MongoDB
    await connectDB();
    console.log('✅ Connected to database\n');

    // Get all tenants
    const tenants = await Tenant.find({});
    console.log(`Found ${tenants.length} tenant(s) in database\n`);

    if (tenants.length === 0) {
      console.log('No tenants found. Exiting...');
      await disconnectDB();
      process.exit(0);
    }

    // Default port from environment or 3000
    const defaultPort = process.env.USER_FRONTEND_URL 
      ? (process.env.USER_FRONTEND_URL.match(/:(\d+)/)?.[1] || '3000')
      : '3000';

    let updatedCount = 0;
    let skippedCount = 0;

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Checking and updating tenant URLs...');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    for (const tenant of tenants) {
      console.log(`Tenant: ${tenant.name}`);
      console.log(`  Subdomain: ${tenant.subdomain || 'N/A'}`);
      console.log(`  Current Frontend URL: ${tenant.frontendUrl || 'N/A'}`);

      let needsUpdate = false;
      let newUrl = tenant.frontendUrl;

      // If no frontendUrl, generate one
      if (!tenant.frontendUrl && tenant.subdomain) {
        needsUpdate = true;
        const baseUrl = USER_FRONTEND_URL || 'http://localhost:3000';
        const port = baseUrl.match(/:(\d+)/)?.[1] || defaultPort;
        
        if (baseUrl.includes('localhost')) {
          const baseHost = baseUrl.replace(/^https?:\/\//, '').replace(/:\d+/, '');
          newUrl = `http://${tenant.subdomain}.${baseHost}:${port}`;
        } else {
          const domain = baseUrl.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/:\d+/, '');
          newUrl = `http://${tenant.subdomain}.${domain}`;
        }
      }
      // If frontendUrl has wrong port (3004 instead of 3000), update it
      else if (tenant.frontendUrl && tenant.subdomain) {
        const urlMatch = tenant.frontendUrl.match(/^http:\/\/([^:]+):(\d+)/);
        if (urlMatch) {
          const [, hostname, port] = urlMatch;
          
          // Check if it's a localhost URL with wrong port
          if (hostname.includes('localhost') && port !== defaultPort) {
            needsUpdate = true;
            newUrl = tenant.frontendUrl.replace(/:(\d+)/, `:${defaultPort}`);
          }
          // Check if subdomain doesn't match
          else if (hostname.includes('localhost') && !hostname.startsWith(`${tenant.subdomain}.`)) {
            needsUpdate = true;
            const baseHost = hostname.replace(/^[^.]+\./, '');
            newUrl = `http://${tenant.subdomain}.${baseHost}:${defaultPort}`;
          }
        }
      }

      if (needsUpdate) {
        tenant.frontendUrl = newUrl;
        await tenant.save();
        console.log(`  ✅ Updated to: ${newUrl}`);
        updatedCount++;
      } else {
        console.log(`  ⏭️  No update needed`);
        skippedCount++;
      }
      console.log('');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`✅ Update complete!`);
    console.log(`   Updated: ${updatedCount} tenant(s)`);
    console.log(`   Skipped: ${skippedCount} tenant(s)`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating tenant URLs:', error);
    await disconnectDB();
    process.exit(1);
  }
};

updateTenantUrls();

