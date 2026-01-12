const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const createSuperAdmin = async () => {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await connectDB();

    console.log('\n📋 Creating/Updating Super Admin...\n');

    // Check if super admin already exists
    let superAdmin = await User.findOne({ email: 'superadmin@admin.com' });
    
    const password = process.env.SUPERADMIN_PASSWORD || 'SuperAdmin@2024!';
    
    if (superAdmin) {
      // Update password and ensure role is correct
      console.log('   ℹ️  Super Admin already exists, updating password...');
      
      // Set password directly - the User model's pre-save hook will hash it automatically
      superAdmin.password = password;
      superAdmin.role = 'superadmin';
      superAdmin.tenantId = undefined; // Ensure no tenantId for superadmin
      await superAdmin.save();
      
      console.log('   ✅ Super Admin password updated successfully!');
    } else {
      // Create new super admin
      superAdmin = await User.create({
        username: 'superadmin',
        email: 'superadmin@admin.com',
        password: password,
        role: 'superadmin'
        // tenantId is not set for superadmin (as per User model)
      });
      
      console.log('   ✅ Super Admin created successfully!');
    }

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
    console.error('\n❌ Error creating/updating super admin:', error.message);
    if (error.code === 11000) {
      console.error('   Duplicate key error - user may already exist with different field');
    }
    console.error('   Stack:', error.stack);
    await disconnectDB();
    process.exit(1);
  }
};

createSuperAdmin();
