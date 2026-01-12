const dotenv = require('dotenv');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/database');
const User = require('../models/User');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const seedAdmin = async () => {
  try {
    // Connect to MongoDB using the database utility
    await connectDB();

    // Check if admin already exists
    const adminExists = await User.findOne({ email: 'admin@admin.com' });
    
    if (adminExists) {
      console.log('Admin user already exists!');
      console.log('Email: admin@admin.com');
      console.log('Password: admin123');
      await disconnectDB();
      return;
    }

    // Create admin user
    const admin = await User.create({
      username: 'admin',
      email: 'admin@admin.com',
      password: 'admin123',
      role: 'admin'
    });

    console.log('✅ Admin user created successfully!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 Email: admin@admin.com');
    console.log('🔑 Password: admin123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  Please change the password after first login!');

    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error('Error seeding admin:', error);
    await disconnectDB();
    process.exit(1);
  }
};

seedAdmin();

