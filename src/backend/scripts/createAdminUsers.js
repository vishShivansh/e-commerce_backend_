const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const User = require('../models/User');
const Tenant = require('../models/Tenant');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const createAdminUsers = async () => {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await connectDB();

    console.log('\n📋 Creating Admin Users...\n');

    // 1. Create or update Super Admin
    console.log('1️⃣  Creating Super Admin...');
    let superAdmin = await User.findOne({ email: 'superadmin@admin.com' });
    
    if (superAdmin) {
      // Update password if user exists
      superAdmin.password = 'admin123';
      await superAdmin.save();
      console.log('   ✅ Super Admin already exists - password reset to: admin123');
    } else {
      superAdmin = await User.create({
        username: 'superadmin',
        email: 'superadmin@admin.com',
        password: 'admin123',
        role: 'superadmin'
      });
      console.log('   ✅ Super Admin created successfully!');
    }

    // 2. Create or update Tenant Admin (with a demo tenant)
    console.log('\n2️⃣  Creating Tenant Admin...');
    let tenantAdmin = await User.findOne({ email: 'admin@admin.com' });
    
    if (tenantAdmin) {
      // Update password if user exists
      tenantAdmin.password = 'admin123';
      await tenantAdmin.save();
      console.log('   ✅ Tenant Admin already exists - password reset to: admin123');
      
      // Check if tenant exists
      if (tenantAdmin.tenantId) {
        const tenant = await Tenant.findById(tenantAdmin.tenantId);
        if (tenant) {
          console.log(`   📦 Tenant: ${tenant.name} (${tenant.subdomain})`);
        }
      }
    } else {
      // Create tenant admin user first (without tenantId temporarily)
      tenantAdmin = await User.create({
        username: 'admin',
        email: 'admin@admin.com',
        password: 'admin123',
        role: 'tenant_admin'
      });

      // Create a demo tenant with the admin as owner
      console.log('   📦 Creating demo tenant...');
      let demoTenant = await Tenant.findOne({ subdomain: 'demo' });
      
      if (!demoTenant) {
        demoTenant = await Tenant.create({
          name: 'Demo Tenant',
          subdomain: 'demo',
          status: 'active',
          plan: 'pro',
          owner: tenantAdmin._id
        });
        console.log('   ✅ Demo tenant created');
      } else {
        // Update existing tenant owner if needed
        if (!demoTenant.owner) {
          demoTenant.owner = tenantAdmin._id;
          await demoTenant.save();
        }
      }

      // Update tenant admin with tenantId
      tenantAdmin.tenantId = demoTenant._id;
      await tenantAdmin.save();

      console.log('   ✅ Tenant Admin created successfully!');
      console.log(`   📦 Tenant: ${demoTenant.name} (${demoTenant.subdomain})`);
    }

    // Display credentials
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 LOGIN CREDENTIALS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n🔴 SUPER ADMIN (SaaS Admin Panel - localhost:3002)');
    console.log('   Email:    superadmin@admin.com');
    console.log('   Password: admin123');
    console.log('   Role:     superadmin');
    
    console.log('\n🟢 TENANT ADMIN (Admin Panel - localhost:3000)');
    console.log('   Email:    admin@admin.com');
    console.log('   Password: admin123');
    console.log('   Role:     tenant_admin');
    
    if (tenantAdmin.tenantId) {
      const tenant = await Tenant.findById(tenantAdmin.tenantId);
      if (tenant) {
        console.log(`   Tenant:   ${tenant.name} (${tenant.subdomain})`);
        console.log(`   URL:      http://${tenant.subdomain}.localhost:3000`);
      }
    }
    
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  IMPORTANT: Change passwords after first login!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error creating admin users:', error.message);
    if (error.code === 11000) {
      console.error('   Duplicate key error - user may already exist with different field');
    }
    await disconnectDB();
    process.exit(1);
  }
};

createAdminUsers();

