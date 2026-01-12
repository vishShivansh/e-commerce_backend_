const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../../.env') });

/**
 * Connect to MongoDB database
 * @returns {Promise<void>}
 */
const connectDB = async (retries = 5, delay = 3000) => {
  const mongoURI = process.env.MONGODB_URI;
  
  if (!mongoURI) {
    throw new Error('MONGODB_URI is not defined in environment variables');
  }

  for (let i = 0; i < retries; i++) {
    try {
      const conn = await mongoose.connect(mongoURI, {
        serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
        // Connection pool settings for scalability
        maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE) || 10, // Maximum number of connections in the pool
        minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE) || 2, // Minimum number of connections
        maxIdleTimeMS: 30000, // Close connections after 30 seconds of inactivity
        socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
        connectTimeoutMS: 10000, // Give up initial connection after 10 seconds
      });

      console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
      console.log(`📊 Database: ${conn.connection.name}`);
      console.log(`🔗 Connection Pool: Max ${conn.connection.maxPoolSize || 10}, Min ${conn.connection.minPoolSize || 2}`);
      
      return conn;
    } catch (error) {
      console.error(`❌ MongoDB connection attempt ${i + 1}/${retries} failed: ${error.message}`);
      
      if (i < retries - 1) {
        console.log(`⏳ Retrying in ${delay / 1000} seconds...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        console.error('\n⚠️  Could not connect to MongoDB after multiple attempts.');
        console.error('Please ensure:');
        console.error('  1. MongoDB is running (for local: start MongoDB service)');
        console.error('  2. MONGODB_URI in .env file is correct');
        console.error('  3. Network/firewall allows connection');
        console.error('\n💡 Options:');
        console.error('  - Start local MongoDB: mongod (or start MongoDB service)');
        console.error('  - Use MongoDB Atlas: Update MONGODB_URI in .env with Atlas connection string');
        console.error('\n🔄 Server will continue but API endpoints will not work until MongoDB is connected.');
        throw error;
      }
    }
  }
};

/**
 * Disconnect from MongoDB database
 * @returns {Promise<void>}
 */
const disconnectDB = async () => {
  try {
    await mongoose.connection.close();
    console.log('MongoDB connection closed');
  } catch (error) {
    console.error('Error closing MongoDB connection:', error.message);
  }
};

/**
 * Check if MongoDB is connected
 * @returns {boolean}
 */
const isConnected = () => {
  return mongoose.connection.readyState === 1;
};

/**
 * Get MongoDB connection status
 * @returns {object}
 */
const getConnectionStatus = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };
  
  return {
    state: states[mongoose.connection.readyState] || 'unknown',
    readyState: mongoose.connection.readyState,
    host: mongoose.connection.host,
    name: mongoose.connection.name
  };
};

// Handle connection events
mongoose.connection.on('connected', () => {
  console.log('Mongoose connected to MongoDB');
});

mongoose.connection.on('error', (err) => {
  console.error('Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('Mongoose disconnected from MongoDB');
});

// Handle app termination
process.on('SIGINT', async () => {
  await disconnectDB();
  process.exit(0);
});

module.exports = {
  connectDB,
  disconnectDB,
  isConnected,
  getConnectionStatus
};

