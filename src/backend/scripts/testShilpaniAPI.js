const dotenv = require('dotenv');
const path = require('path');
const axios = require('axios');
const { connectDB, disconnectDB } = require('../config/database');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const jwt = require('jsonwebtoken');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../../.env') });

/**
 * Test API endpoints as if called from frontend
 */
const testShilpaniAPI = async () => {
  try {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 Testing Shilpani API Endpoints (Frontend Simulation)');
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

    console.log(`✅ Found tenant: ${tenant.name} (${tenant.subdomain})\n`);

    // Find tenant admin user
    const adminUser = await User.findOne({ 
      tenantId: tenant._id,
      role: { $in: ['tenant_admin', 'admin'] }
    });

    if (!adminUser) {
      console.log('❌ No admin user found for this tenant');
      await disconnectDB();
      return;
    }

    console.log(`✅ Found admin user: ${adminUser.email} (${adminUser.role})\n`);

    // Generate JWT token (same as backend does)
    const token = jwt.sign(
      { id: adminUser._id },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '7d' }
    );

    console.log('✅ Generated JWT token\n');

    // Get API URL
    const API_URL = process.env.API_URL || 'http://localhost:5000';
    console.log(`📡 API URL: ${API_URL}\n`);

    // Test 1: Analytics Dashboard
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 TEST 1: Analytics Dashboard');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    try {
      const analyticsResponse = await axios.get(`${API_URL}/api/analytics/dashboard`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('✅ Analytics API Success!');
      console.log('Response Status:', analyticsResponse.status);
      console.log('Response Success:', analyticsResponse.data.success);
      
      if (analyticsResponse.data.data) {
        const data = analyticsResponse.data.data;
        console.log('\n📊 Analytics Data:');
        console.log(`   Products: ${data.inventory?.totalProducts || 0}`);
        console.log(`   Categories: ${data.inventory?.totalCategories || 0}`);
        console.log(`   Banners: ${data.content?.totalBanners || 0} (${data.content?.activeBanners || 0} active)`);
        console.log(`   Blogs: ${data.content?.totalBlogs || 0}`);
        console.log(`   Orders: ${data.orders?.totalOrders || 0}`);
        console.log(`   Revenue: ₹${data.orders?.totalRevenue || 0}`);
      }
    } catch (error) {
      console.log('❌ Analytics API Failed!');
      console.log('Status:', error.response?.status);
      console.log('Error Message:', error.response?.data?.message || error.message);
      console.log('Error Details:', JSON.stringify(error.response?.data, null, 2));
      
      if (error.response?.data?.status === 'module_disabled') {
        console.log('\n⚠️  Module Access Issue:');
        console.log(`   Module Code: ${error.response.data.moduleCode}`);
        console.log('   The ANALYTICS module may not be enabled for this tenant');
      }
    }

    // Test 2: Banners
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🖼️  TEST 2: Banners');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    try {
      const bannersResponse = await axios.get(`${API_URL}/api/banners`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('✅ Banners API Success!');
      console.log('Response Status:', bannersResponse.status);
      console.log('Response Success:', bannersResponse.data.success);
      console.log('Banners Count:', bannersResponse.data.count || bannersResponse.data.data?.length || 0);
      
      if (bannersResponse.data.data && bannersResponse.data.data.length > 0) {
        console.log('\n🖼️  Banners:');
        bannersResponse.data.data.forEach((banner, index) => {
          console.log(`   ${index + 1}. ${banner.title?.replace(/<[^>]*>/g, '') || 'No title'}`);
          console.log(`      Type: ${banner.type}, Active: ${banner.isActive ? 'Yes' : 'No'}`);
        });
      }
    } catch (error) {
      console.log('❌ Banners API Failed!');
      console.log('Status:', error.response?.status);
      console.log('Error Message:', error.response?.data?.message || error.message);
      console.log('Error Details:', JSON.stringify(error.response?.data, null, 2));
    }

    // Test 3: Auth Me (verify token works)
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔐 TEST 3: Auth Verification');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    try {
      const authResponse = await axios.get(`${API_URL}/api/auth/me`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('✅ Auth API Success!');
      console.log('User:', authResponse.data.user?.email);
      console.log('Role:', authResponse.data.user?.role);
      console.log('Tenant ID:', authResponse.data.user?.tenantId);
    } catch (error) {
      console.log('❌ Auth API Failed!');
      console.log('Status:', error.response?.status);
      console.log('Error Message:', error.response?.data?.message || error.message);
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ API Testing Complete');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (error) {
    console.error('\n❌ Test Error:', error.message);
    console.error('Stack:', error.stack);
  } finally {
    await disconnectDB();
    console.log('🔌 Disconnected from database\n');
  }
};

// Run the test
testShilpaniAPI();

