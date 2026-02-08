const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const mongoose = require('mongoose');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

const app = express();

// Connect to MongoDB (optional - can use same DB as main backend)
const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/shilpani';
mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('[AUTOMATION SERVICE] MongoDB connected'))
.catch(err => console.error('[AUTOMATION SERVICE] MongoDB connection error:', err));

// Start scheduler if enabled
if (process.env.ENABLE_SCHEDULER !== 'false') {
  const scheduler = require('./services/scheduler');
  scheduler.start();
}

// Middleware
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests from main backend and frontends
    const allowedOrigins = [
      'http://localhost:5000',
      'http://localhost:3000',
      'http://localhost:3001',
      process.env.MAIN_BACKEND_URL,
      process.env.SAAS_ADMIN_URL,
      process.env.USER_FRONTEND_URL,
      process.env.ADMIN_FRONTEND_URL
    ].filter(Boolean);
    
    if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:')) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/whatsapp', require('./routes/whatsapp'));
app.use('/api/meta', require('./routes/meta'));
app.use('/api/google', require('./routes/google'));
app.use('/api/automation', require('./routes/automation'));
app.use('/api/workflows', require('./routes/workflows'));
app.use('/api/health', require('./routes/health'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'Automation Service',
    timestamp: new Date().toISOString(),
    apis: {
      whatsapp: process.env.WHATSAPP_API_URL ? 'Configured' : 'Not Configured',
      meta: process.env.META_ACCESS_TOKEN ? 'Configured' : 'Not Configured',
      google: process.env.GOOGLE_CLIENT_ID ? 'Configured' : 'Not Configured'
    }
  });
});

const PORT = process.env.AUTOMATION_SERVICE_PORT || 5001;

app.listen(PORT, () => {
  console.log(`[AUTOMATION SERVICE] Server running on port ${PORT}`);
  console.log(`[AUTOMATION SERVICE] Health check: http://localhost:${PORT}/api/health`);
});

