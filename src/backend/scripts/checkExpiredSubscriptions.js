/**
 * Scheduled Job: Check and Update Expired Subscriptions
 * 
 * This script should be run periodically (via cron or scheduled task)
 * to check for expired subscriptions and update tenant statuses.
 * 
 * Usage:
 * - Manual: node scripts/checkExpiredSubscriptions.js
 * - Cron: Add to crontab to run daily/hourly
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const subscriptionService = require('../services/subscriptionService');

async function connectDB() {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/shilpani';
    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
}

async function main() {
  console.log('🔄 Checking expired subscriptions...');
  console.log(`⏰ Time: ${new Date().toISOString()}\n`);

  await connectDB();

  try {
    const results = await subscriptionService.checkExpiredSubscriptions();

    console.log('📊 Results:');
    console.log(`   ✅ Expired: ${results.expired.length} tenants`);
    console.log(`   🔄 Renewed: ${results.renewed.length} tenants`);
    console.log(`   ❌ Errors: ${results.errors.length}`);

    if (results.expired.length > 0) {
      console.log(`\n📋 Expired Tenant IDs: ${results.expired.join(', ')}`);
    }

    if (results.renewed.length > 0) {
      console.log(`\n🔄 Renewed Tenant IDs: ${results.renewed.join(', ')}`);
    }

    if (results.errors.length > 0) {
      console.log(`\n❌ Errors:`);
      results.errors.forEach(err => {
        console.log(`   - Tenant ${err.tenantId}: ${err.error}`);
      });
    }

    console.log('\n✅ Subscription check completed!');
  } catch (error) {
    console.error('❌ Error checking subscriptions:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Database connection closed');
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { main };

