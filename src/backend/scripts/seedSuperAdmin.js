const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const User = require('../models/User');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const seedSuperAdmin = async () => {
  try {
    // Connect to MongoDB using the database utility
    await connectDB();

    // Check if super admin already exists
    const superAdminExists = await User.findOne({ email: 'superadmin@admin.com' });
    
    if (superAdminExists) {
      console.log('Super admin user already exists!');
      console.log('Email: superadmin@admin.com');
      console.log('Password: admin123');
      await disconnectDB();
      return;
    }

    // Create super admin user
    const superAdmin = await User.create({
      username: 'superadmin',
      email: 'superadmin@admin.com',
      password: 'admin123',
      role: 'superadmin'
    });

    console.log('✅ Super admin user created successfully!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 Email: superadmin@admin.com');
    console.log('🔑 Password: admin123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  Please change the password after first login!');

    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error('Error seeding super admin:', error);
    await disconnectDB();
    process.exit(1);
  }
};

seedSuperAdmin();

