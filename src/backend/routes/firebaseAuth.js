const express = require('express');
const admin = require('firebase-admin');
const path = require('path');
const dotenv = require('dotenv');
const User = require('../models/User');

// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../.env') });

const router = express.Router();

// Initialize Firebase Admin SDK
let firebaseInitialized = false;

try {
  // Option 1: Use service account JSON file path from environment variable
  if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const serviceAccount = require(path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    firebaseInitialized = true;
    console.log('✅ Firebase Admin SDK initialized with service account file');
  }
  // Option 2: Use service account JSON content from environment variable
  else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    firebaseInitialized = true;
    console.log('✅ Firebase Admin SDK initialized with service account from env');
  }
  // Option 3: Use default serviceAccountKey.json in backend directory
  else {
    try {
      const serviceAccount = require(path.join(__dirname, '../serviceAccountKey.json'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
      firebaseInitialized = true;
      console.log('✅ Firebase Admin SDK initialized with default service account');
    } catch (error) {
      console.warn('⚠️  Firebase Admin SDK not initialized. Service account file not found.');
      console.warn('   Please set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT in .env');
    }
  }
} catch (error) {
  console.error('❌ Error initializing Firebase Admin SDK:', error.message);
}

// Middleware to check if Firebase is initialized
const checkFirebaseInitialized = (req, res, next) => {
  if (!firebaseInitialized) {
    return res.status(503).json({
      success: false,
      message: 'Firebase Admin SDK is not initialized. Please configure Firebase service account.'
    });
  }
  next();
};

// @route   POST /api/firebase-auth/verify-token
// @desc    Verify ID Token from Frontend (Mobile Firebase Auth)
// @access  Public
router.post('/verify-token', checkFirebaseInitialized, async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        message: 'ID token is required'
      });
    }

    // Verify the ID token
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    const uid = decodedToken.uid;
    const phone = decodedToken.phone_number;
    const email = decodedToken.email || null;

    // Check if user exists in MongoDB, if not create one
    const userQuery = { $or: [] };
    if (uid) userQuery.$or.push({ firebaseUid: uid });
    if (email) userQuery.$or.push({ email: email });
    if (phone) userQuery.$or.push({ phone: phone });
    
    let user = userQuery.$or.length > 0 ? await User.findOne(userQuery) : null;

    if (!user && (phone || email)) {
      // Create new user in MongoDB
      user = await User.create({
        username: phone || email || `user_${uid.substring(0, 8)}`,
        email: email || `${uid}@firebase.local`,
        phone: phone || null,
        firebaseUid: uid,
        phoneVerified: true, // Phone is verified via Firebase
        phoneVerifiedAt: new Date(),
        role: 'user'
      });
    } else if (user) {
      // Update Firebase UID if not set
      if (!user.firebaseUid) {
        user.firebaseUid = uid;
      }
      // Update phone verification status if phone matches
      if (phone && user.phone === phone && !user.phoneVerified) {
        user.phoneVerified = true;
        user.phoneVerifiedAt = new Date();
      }
      // Update phone if it's different
      if (phone && user.phone !== phone) {
        user.phone = phone;
        user.phoneVerified = true;
        user.phoneVerifiedAt = new Date();
      }
      await user.save();
    }

    res.json({
      success: true,
      uid,
      phone,
      email,
      user: user ? {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        phoneVerified: user.phoneVerified,
        phoneVerifiedAt: user.phoneVerifiedAt,
        role: user.role
      } : null,
      message: 'User verified successfully'
    });
  } catch (error) {
    console.error('Firebase token verification error:', error.message);
    res.status(401).json({
      success: false,
      message: 'Invalid token',
      error: error.message
    });
  }
});

// @route   POST /api/firebase-auth/get-user
// @desc    Get user by phone number
// @access  Public
router.post('/get-user', checkFirebaseInitialized, async (req, res) => {
  try {
    const { phoneNumber } = req.body;

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number is required'
      });
    }

    // Get user from Firebase Auth
    const firebaseUser = await admin.auth().getUserByPhoneNumber(phoneNumber);

    // Get user from MongoDB
    const mongoUser = await User.findOne({ 
      $or: [
        { phone: phoneNumber },
        { firebaseUid: firebaseUser.uid }
      ]
    });

    res.json({
      success: true,
      firebaseUser: {
        uid: firebaseUser.uid,
        phoneNumber: firebaseUser.phoneNumber,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        disabled: firebaseUser.disabled,
        metadata: {
          creationTime: firebaseUser.metadata.creationTime,
          lastSignInTime: firebaseUser.metadata.lastSignInTime
        }
      },
      mongoUser: mongoUser ? {
        id: mongoUser._id,
        username: mongoUser.username,
        email: mongoUser.email,
        phone: mongoUser.phone,
        phoneVerified: mongoUser.phoneVerified,
        phoneVerifiedAt: mongoUser.phoneVerifiedAt,
        role: mongoUser.role
      } : null
    });
  } catch (error) {
    console.error('Get user error:', error.message);
    res.status(404).json({
      success: false,
      message: 'User not found',
      error: error.message
    });
  }
});

// @route   POST /api/firebase-auth/get-user-by-uid
// @desc    Get user by Firebase UID
// @access  Public
router.post('/get-user-by-uid', checkFirebaseInitialized, async (req, res) => {
  try {
    const { uid } = req.body;

    if (!uid) {
      return res.status(400).json({
        success: false,
        message: 'Firebase UID is required'
      });
    }

    // Get user from Firebase Auth
    const firebaseUser = await admin.auth().getUser(uid);

    // Get user from MongoDB
    const mongoUser = await User.findOne({ firebaseUid: uid });

    res.json({
      success: true,
      firebaseUser: {
        uid: firebaseUser.uid,
        phoneNumber: firebaseUser.phoneNumber,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        disabled: firebaseUser.disabled,
        metadata: {
          creationTime: firebaseUser.metadata.creationTime,
          lastSignInTime: firebaseUser.metadata.lastSignInTime
        }
      },
      mongoUser: mongoUser ? {
        id: mongoUser._id,
        username: mongoUser.username,
        email: mongoUser.email,
        phone: mongoUser.phone,
        phoneVerified: mongoUser.phoneVerified,
        phoneVerifiedAt: mongoUser.phoneVerifiedAt,
        role: mongoUser.role
      } : null
    });
  } catch (error) {
    console.error('Get user by UID error:', error.message);
    res.status(404).json({
      success: false,
      message: 'User not found',
      error: error.message
    });
  }
});

// @route   POST /api/firebase-auth/create-custom-token
// @desc    Create a custom token for a user (for testing or server-side auth)
// @access  Public (should be protected in production)
router.post('/create-custom-token', checkFirebaseInitialized, async (req, res) => {
  try {
    const { uid, additionalClaims } = req.body;

    if (!uid) {
      return res.status(400).json({
        success: false,
        message: 'UID is required'
      });
    }

    const customToken = await admin.auth().createCustomToken(uid, additionalClaims || {});

    res.json({
      success: true,
      customToken
    });
  } catch (error) {
    console.error('Create custom token error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to create custom token',
      error: error.message
    });
  }
});

// @route   GET /api/firebase-auth/verified-users
// @desc    Get all phone-verified users (for inventory/export)
// @access  Public (should be protected in production)
router.get('/verified-users', checkFirebaseInitialized, async (req, res) => {
  try {
    const { limit = 100, skip = 0 } = req.query;
    
    const verifiedUsers = await User.find({
      phoneVerified: true,
      phone: { $exists: true, $ne: null }
    })
    .select('username email phone phoneVerified phoneVerifiedAt firebaseUid role createdAt updatedAt')
    .sort({ phoneVerifiedAt: -1 })
    .limit(parseInt(limit))
    .skip(parseInt(skip));

    const total = await User.countDocuments({
      phoneVerified: true,
      phone: { $exists: true, $ne: null }
    });

    res.json({
      success: true,
      data: verifiedUsers,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    });
  } catch (error) {
    console.error('Get verified users error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch verified users',
      error: error.message
    });
  }
});

module.exports = router;

