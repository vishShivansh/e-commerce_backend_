const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const TenantModule = require('../models/TenantModule');
const Banner = require('../models/Banner');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Order = require('../models/Order');
const Blog = require('../models/Blog');
const Review = require('../models/Review');
const TenantSettings = require('../models/TenantSettings');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

/**
 * Test function to fetch all Shilpani tenant data
 */
const testShilpaniData = async () => {
  try {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 Testing Shilpani Data Fetch from Database');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Connect to database
    await connectDB();
    console.log('✅ Connected to database\n');

    // Try to find tenant by subdomain first, then by name
    let tenant = await Tenant.findOne({ 
      $or: [
        { subdomain: 'shilpani' },
        { subdomain: 'shipani' },
        { name: /shilpani/i }
      ]
    }).populate('owner', 'username email role').populate('settings');

    if (!tenant) {
      console.log('❌ No tenant found with subdomain "shilpani" or "shipani"');
      console.log('\n📋 Available tenants in database:');
      const allTenants = await Tenant.find({}).select('name subdomain status');
      if (allTenants.length === 0) {
        console.log('   No tenants found in database');
      } else {
        allTenants.forEach((t, i) => {
          console.log(`   ${i + 1}. ${t.name} (subdomain: "${t.subdomain}", status: ${t.status})`);
        });
      }
      await disconnectDB();
      return;
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📦 TENANT INFORMATION');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log(`ID: ${tenant._id}`);
    console.log(`Name: ${tenant.name}`);
    console.log(`Subdomain: "${tenant.subdomain}"`);
    console.log(`Custom Domain: ${tenant.customDomain || 'None'}`);
    console.log(`Status: ${tenant.status}`);
    console.log(`Plan: ${tenant.plan}`);
    console.log(`Frontend URL: ${tenant.frontendUrl || 'Not set'}`);
    console.log(`Owner: ${tenant.owner?.username || 'N/A'} (${tenant.owner?.email || 'N/A'})`);
    console.log(`Created: ${tenant.createdAt}`);
    console.log(`Updated: ${tenant.updatedAt}`);

    // Subscription info
    if (tenant.subscription) {
      console.log('\n📅 SUBSCRIPTION:');
      console.log(`   Billing Cycle: ${tenant.subscription.billingCycle || 'N/A'}`);
      console.log(`   Start Date: ${tenant.subscription.startDate || 'N/A'}`);
      console.log(`   End Date: ${tenant.subscription.endDate || 'N/A'}`);
      console.log(`   Auto Renew: ${tenant.subscription.autoRenew ? 'Yes' : 'No'}`);
      console.log(`   Payment Status: ${tenant.subscription.paymentStatus || 'N/A'}`);
      console.log(`   Payment Method: ${tenant.subscription.paymentMethod || 'N/A'}`);
    }

    // Limits
    if (tenant.limits) {
      console.log('\n📊 LIMITS:');
      console.log(`   Products: ${tenant.limits.products || 'N/A'}`);
      console.log(`   Orders: ${tenant.limits.orders || 'N/A'}`);
      console.log(`   Storage: ${tenant.limits.storage || 'N/A'} MB`);
      console.log(`   Users: ${tenant.limits.users || 'N/A'}`);
    }

    const tenantId = tenant._id;

    // Fetch Users
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('👥 USERS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const users = await User.find({ tenantId }).select('username email role profile createdAt');
    console.log(`Total Users: ${users.length}`);
    if (users.length > 0) {
      users.forEach((user, index) => {
        console.log(`\n${index + 1}. ${user.username || 'N/A'}`);
        console.log(`   Email: ${user.email || 'N/A'}`);
        console.log(`   Role: ${user.role}`);
        console.log(`   Full Name: ${user.profile?.fullName || 'N/A'}`);
        console.log(`   Created: ${user.createdAt}`);
      });
    } else {
      console.log('   No users found for this tenant');
    }

    // Fetch Modules
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔌 MODULES');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const modules = await TenantModule.find({ tenantId }).sort({ moduleCode: 1 });
    console.log(`Total Modules: ${modules.length}`);
    if (modules.length > 0) {
      const enabledModules = modules.filter(m => m.enabled);
      const disabledModules = modules.filter(m => !m.enabled);
      console.log(`   Enabled: ${enabledModules.length}`);
      console.log(`   Disabled: ${disabledModules.length}\n`);
      
      modules.forEach((module, index) => {
        console.log(`${index + 1}. ${module.moduleCode}`);
        console.log(`   Enabled: ${module.enabled ? '✅ Yes' : '❌ No'}`);
        if (module.enabledAt) {
          console.log(`   Enabled At: ${module.enabledAt}`);
        }
        if (module.usage) {
          console.log(`   Usage Count: ${module.usage.usageCount || 0}`);
          if (module.usage.lastUsed) {
            console.log(`   Last Used: ${module.usage.lastUsed}`);
          }
        }
      });
    } else {
      console.log('   No modules configured for this tenant');
    }

    // Fetch Banners
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🖼️  BANNERS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const banners = await Banner.find({ tenantId }).sort({ order: 1, createdAt: -1 });
    console.log(`Total Banners: ${banners.length}`);
    if (banners.length > 0) {
      const activeBanners = banners.filter(b => b.isActive);
      console.log(`   Active: ${activeBanners.length}`);
      console.log(`   Inactive: ${banners.length - activeBanners.length}\n`);
      
      banners.forEach((banner, index) => {
        console.log(`${index + 1}. ${banner.title}`);
        console.log(`   Type: ${banner.type}`);
        console.log(`   Active: ${banner.isActive ? '✅ Yes' : '❌ No'}`);
        console.log(`   Order: ${banner.order}`);
        console.log(`   Created: ${banner.createdAt}`);
      });
    } else {
      console.log('   No banners found for this tenant');
    }

    // Fetch Products
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📦 PRODUCTS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const products = await Product.find({ tenantId }).select('name price stock isActive category createdAt').limit(10);
    const totalProducts = await Product.countDocuments({ tenantId });
    const activeProducts = await Product.countDocuments({ tenantId, isActive: true });
    console.log(`Total Products: ${totalProducts}`);
    console.log(`   Active: ${activeProducts}`);
    console.log(`   Inactive: ${totalProducts - activeProducts}`);
    if (products.length > 0) {
      console.log('\n   Sample Products (first 10):');
      products.forEach((product, index) => {
        console.log(`\n${index + 1}. ${product.name}`);
        console.log(`   Price: ₹${product.price || 'N/A'}`);
        console.log(`   Stock: ${product.stock || 0}`);
        console.log(`   Active: ${product.isActive ? '✅ Yes' : '❌ No'}`);
        console.log(`   Created: ${product.createdAt}`);
      });
    } else {
      console.log('   No products found for this tenant');
    }

    // Fetch Categories
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🏷️  CATEGORIES');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const categories = await Category.find({ tenantId }).select('name isActive createdAt');
    console.log(`Total Categories: ${categories.length}`);
    if (categories.length > 0) {
      categories.forEach((category, index) => {
        console.log(`${index + 1}. ${category.name} (Active: ${category.isActive ? '✅' : '❌'})`);
      });
    } else {
      console.log('   No categories found for this tenant');
    }

    // Fetch Orders
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🛒 ORDERS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const totalOrders = await Order.countDocuments({ tenantId });
    const pendingOrders = await Order.countDocuments({ tenantId, status: 'pending' });
    const completedOrders = await Order.countDocuments({ tenantId, status: 'delivered' });
    const orders = await Order.find({ tenantId }).select('orderNumber total status payment.createdAt').sort({ createdAt: -1 }).limit(5);
    
    console.log(`Total Orders: ${totalOrders}`);
    console.log(`   Pending: ${pendingOrders}`);
    console.log(`   Completed: ${completedOrders}`);
    if (orders.length > 0) {
      console.log('\n   Recent Orders (last 5):');
      orders.forEach((order, index) => {
        console.log(`\n${index + 1}. Order #${order.orderNumber || order._id}`);
        console.log(`   Total: ₹${order.total || 'N/A'}`);
        console.log(`   Status: ${order.status}`);
        console.log(`   Created: ${order.createdAt}`);
      });
    } else {
      console.log('   No orders found for this tenant');
    }

    // Fetch Blogs
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📝 BLOGS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const totalBlogs = await Blog.countDocuments({ tenantId });
    const publishedBlogs = await Blog.countDocuments({ tenantId, isPublished: true });
    const blogs = await Blog.find({ tenantId }).select('title slug isPublished createdAt').sort({ createdAt: -1 }).limit(5);
    
    console.log(`Total Blogs: ${totalBlogs}`);
    console.log(`   Published: ${publishedBlogs}`);
    console.log(`   Drafts: ${totalBlogs - publishedBlogs}`);
    if (blogs.length > 0) {
      console.log('\n   Recent Blogs (last 5):');
      blogs.forEach((blog, index) => {
        console.log(`${index + 1}. ${blog.title} (${blog.isPublished ? 'Published' : 'Draft'})`);
      });
    } else {
      console.log('   No blogs found for this tenant');
    }

    // Fetch Reviews
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⭐ REVIEWS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    const totalReviews = await Review.countDocuments({ tenantId });
    const reviews = await Review.find({ tenantId }).select('rating comment product createdAt').limit(5).populate('product', 'name');
    
    console.log(`Total Reviews: ${totalReviews}`);
    if (reviews.length > 0) {
      console.log('\n   Recent Reviews (last 5):');
      reviews.forEach((review, index) => {
        console.log(`${index + 1}. ${review.rating}⭐ - ${review.comment?.substring(0, 50) || 'No comment'}...`);
        console.log(`   Product: ${review.product?.name || 'N/A'}`);
      });
    } else {
      console.log('   No reviews found for this tenant');
    }

    // Fetch Settings
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚙️  SETTINGS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    let settings = null;
    if (tenant.settings) {
      if (typeof tenant.settings === 'object' && tenant.settings._id) {
        settings = await TenantSettings.findById(tenant.settings._id);
      } else {
        settings = await TenantSettings.findById(tenant.settings);
      }
    } else {
      settings = await TenantSettings.findOne({ tenantId });
    }

    if (settings) {
      console.log('✅ Settings found:');
      console.log(`   Company Name: ${settings.companyName || 'N/A'}`);
      console.log(`   Email: ${settings.email || 'N/A'}`);
      console.log(`   Phone: ${settings.phone || 'N/A'}`);
      console.log(`   Address: ${settings.address?.street || 'N/A'}, ${settings.address?.city || ''}`);
    } else {
      console.log('❌ No settings found for this tenant');
    }

    // Summary
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log(`Tenant: ${tenant.name} (${tenant.subdomain})`);
    console.log(`Status: ${tenant.status} | Plan: ${tenant.plan}`);
    console.log(`Users: ${users.length}`);
    console.log(`Modules Enabled: ${modules.filter(m => m.enabled).length}/${modules.length}`);
    console.log(`Banners: ${banners.length} (${banners.filter(b => b.isActive).length} active)`);
    console.log(`Products: ${totalProducts} (${activeProducts} active)`);
    console.log(`Categories: ${categories.length}`);
    console.log(`Orders: ${totalOrders}`);
    console.log(`Blogs: ${totalBlogs} (${publishedBlogs} published)`);
    console.log(`Reviews: ${totalReviews}`);
    console.log(`Settings: ${settings ? '✅ Configured' : '❌ Not configured'}`);

    console.log('\n✅ Test completed successfully!\n');

  } catch (error) {
    console.error('\n❌ Error testing Shilpani data:', error);
    console.error('Stack:', error.stack);
  } finally {
    await disconnectDB();
    console.log('🔌 Disconnected from database\n');
  }
};

// Run the test
testShilpaniData();

