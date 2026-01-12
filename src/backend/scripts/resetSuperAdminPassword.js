const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const User = require('../models/User');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const resetSuperAdminPassword = async () => {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await connectDB();

    console.log('\n📋 Resetting Super Admin Password...\n');

    // Get password from command line argument or environment variable or use default
    const password = process.argv[2] || process.env.SUPERADMIN_PASSWORD || 'SuperAdmin@2024!';
    
    // Check if super admin exists
    const superAdmin = await User.findOne({ email: 'superadmin@admin.com' });
    
    if (!superAdmin) {
      console.error('❌ Super Admin not found!');
      console.log('   Creating new super admin...');
      
      const newSuperAdmin = await User.create({
        username: 'superadmin',
        email: 'superadmin@admin.com',
        password: password,
        role: 'superadmin'
      });
      
      console.log('   ✅ Super Admin created successfully!');
    } else {
      console.log('   ℹ️  Super Admin found, resetting password...');
      
      // Set password directly - the User model's pre-save hook will hash it automatically
      superAdmin.password = password;
      superAdmin.role = 'superadmin';
      superAdmin.tenantId = undefined; // Ensure no tenantId for superadmin
      
      // Mark password as modified to trigger the pre-save hook
      superAdmin.markModified('password');
      await superAdmin.save();
      
      console.log('   ✅ Super Admin password reset successfully!');
    }

    // Verify the user exists and has correct role
    const verifyUser = await User.findOne({ email: 'superadmin@admin.com' });
    console.log('\n📊 Verification:');
    console.log('   Email:', verifyUser.email);
    console.log('   Role:', verifyUser.role);
    console.log('   TenantId:', verifyUser.tenantId || 'null (correct for superadmin)');
    console.log('   Has Password:', !!verifyUser.password);

    // Display credentials
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔴 SUPER ADMIN CREDENTIALS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 Email:    superadmin@admin.com');
    console.log('🔑 Password: ' + password);
    console.log('👤 Role:     superadmin');
    console.log('🌐 Access:   Can login from any URL (no tenant required)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  IMPORTANT: Change password after first login!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error resetting super admin password:', error.message);
    if (error.code === 11000) {
      console.error('   Duplicate key error - user may already exist with different field');
    }
    console.error('   Stack:', error.stack);
    await disconnectDB();
    process.exit(1);
  }
};

resetSuperAdminPassword();
