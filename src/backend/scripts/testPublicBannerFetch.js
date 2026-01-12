const dotenv = require('dotenv');
const path = require('path');
const axios = require('axios');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const Banner = require('../models/Banner');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../../.env') });

/**
 * Test public banner fetch as frontend user would
 */
const testPublicBannerFetch = async () => {
  try {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 Testing Public Banner Fetch (Frontend User Simulation)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Connect to database
    await connectDB();
    console.log('✅ Connected to database\n');

    // Find shilpani tenant
    const tenant = await Tenant.findOne({ 
      $or: [
        { subdomain: 'shilpani' },
        { subdomain: 'shipani' },
        { name: /shilpani/i }
      ]
    });

    if (!tenant) {
      console.log('❌ No tenant found');
      await disconnectDB();
      return;
    }

    console.log(`✅ Found tenant: ${tenant.name} (${tenant.subdomain})`);
    console.log(`   Tenant ID: ${tenant._id}\n`);

    // Get API URL
    const API_URL = process.env.API_URL || 'http://localhost:5000';
    console.log(`📡 API URL: ${API_URL}\n`);

    // Test 1: Fetch banners with subdomain in host header
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 TEST 1: Fetch Banners with Subdomain Header');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    try {
      const response = await axios.get(`${API_URL}/api/public/banners?type=home`, {
        headers: {
          'Host': `${tenant.subdomain}.localhost:3000`,
          'X-Frontend-Host': `${tenant.subdomain}.localhost:3000`,
          'X-Tenant-Identifier': tenant.subdomain
        }
      });

      console.log('✅ Banners fetched successfully!');
      console.log('Response Status:', response.status);
      console.log('Response Success:', response.data.success);
      console.log('Banners Count:', response.data.count || response.data.data?.length || 0);
      
      if (response.data.data && response.data.data.length > 0) {
        console.log('\n🖼️  Banners:');
        response.data.data.forEach((banner, index) => {
          console.log(`\n${index + 1}. ${banner.title?.replace(/<[^>]*>/g, '') || 'No title'}`);
          console.log(`   Type: ${banner.type}`);
          console.log(`   Active: ${banner.isActive ? 'Yes' : 'No'}`);
          console.log(`   Image: ${banner.image ? '✅ Set' : '❌ Missing'}`);
          if (banner.image) {
            console.log(`   Image URL length: ${banner.image.length} chars`);
            console.log(`   Is S3 URL: ${banner.image.includes('s3.') || banner.image.includes('amazonaws.com') ? 'Yes' : 'No'}`);
          }
        });
      } else {
        console.log('\n⚠️  No banners found');
      }
    } catch (error) {
      console.log('❌ Banners fetch failed!');
      console.log('Status:', error.response?.status);
      console.log('Error Message:', error.response?.data?.message || error.message);
      console.log('Error Details:', JSON.stringify(error.response?.data, null, 2));
    }

    // Test 2: Fetch banners with path-based identifier
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 TEST 2: Fetch Banners with Path-Based Identifier');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    try {
      const response = await axios.get(`${API_URL}/api/public/banners?type=home`, {
        headers: {
          'X-Tenant-Identifier': tenant.subdomain,
          'Host': 'localhost:3000'
        }
      });

      console.log('✅ Banners fetched successfully!');
      console.log('Banners Count:', response.data.count || response.data.data?.length || 0);
    } catch (error) {
      console.log('❌ Banners fetch failed!');
      console.log('Status:', error.response?.status);
      console.log('Error:', error.response?.data?.message || error.message);
    }

    // Test 3: Check banners in database
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🗄️  TEST 3: Check Banners in Database');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    const dbBanners = await Banner.find({ 
      tenantId: tenant._id,
      isActive: true
    }).sort({ order: 1, createdAt: -1 });
    
    console.log(`Found ${dbBanners.length} active banner(s) in main database for tenant ${tenant.name}`);
    console.log(`   Query: { tenantId: ${tenant._id}, isActive: true }`);
    
    if (dbBanners.length > 0) {
      dbBanners.forEach((banner, index) => {
        console.log(`\n${index + 1}. ${banner.title?.replace(/<[^>]*>/g, '') || 'No title'}`);
        console.log(`   Type: ${banner.type}`);
        console.log(`   Banner Tenant ID: ${banner.tenantId}`);
        console.log(`   Tenant Match: ${banner.tenantId?.toString() === tenant._id.toString() ? '✅ Yes' : '❌ No'}`);
        console.log(`   Image: ${banner.image ? '✅ Set' : '❌ Missing'}`);
      });
    } else {
      console.log('⚠️  No active banners found in database for this tenant');
      
      // Check if there are banners with different tenantId
      const allBanners = await Banner.find({ isActive: true }).limit(5);
      if (allBanners.length > 0) {
        console.log(`\n⚠️  Found ${allBanners.length} active banner(s) with different tenantId:`);
        allBanners.forEach((banner, index) => {
          console.log(`   ${index + 1}. Tenant ID: ${banner.tenantId} (${banner.tenantId?.toString() === tenant._id.toString() ? 'Match' : 'Mismatch'})`);
        });
      }
    }

    // Summary
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    console.log('Tenant:', tenant.name);
    console.log('Subdomain:', tenant.subdomain);
    console.log('Status:', tenant.status);
    console.log('Banners in DB:', dbBanners.length);
    console.log('\n✅ Test completed!\n');

  } catch (error) {
    console.error('\n❌ Test Error:', error.message);
    console.error('Stack:', error.stack);
  } finally {
    await disconnectDB();
    console.log('🔌 Disconnected from database\n');
  }
};

// Run the test
testPublicBannerFetch();

