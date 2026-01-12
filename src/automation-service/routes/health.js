const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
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

module.exports = router;

