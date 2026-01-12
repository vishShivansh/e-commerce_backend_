# Automation Service

Separate microservice for handling AI automation across multiple platforms (Meta, Google, WhatsApp).

## Features

- **WhatsApp Business API** - Send messages, templates, media
- **Meta (Facebook/Instagram)** - Post creation, reels, ads
- **Google Ads API** - Campaign management
- **Automated Scheduling** - Cron-based scheduler for scheduled posts
- **Service Orchestration** - Centralized automation execution

## Environment Variables

Create a `.env` file in the root directory with:

```env
# Service Configuration
AUTOMATION_SERVICE_PORT=5001
AUTOMATION_SERVICE_URL=http://localhost:5001
MAIN_BACKEND_URL=http://localhost:5000

# WhatsApp Business API
WHATSAPP_API_URL=https://graph.facebook.com/v18.0
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_ACCESS_TOKEN=your_access_token
WHATSAPP_VERIFY_TOKEN=your_verify_token

# Meta (Facebook/Instagram) API
META_ACCESS_TOKEN=your_meta_access_token
META_API_VERSION=v18.0
FACEBOOK_PAGE_ID=your_facebook_page_id
INSTAGRAM_BUSINESS_ACCOUNT_ID=your_instagram_account_id

# Google Ads API
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REFRESH_TOKEN=your_refresh_token
GOOGLE_CUSTOMER_ID=your_customer_id
GOOGLE_DEVELOPER_TOKEN=your_developer_token

# MongoDB (if using separate database)
MONGODB_URI=mongodb://localhost:27017/automation
```

## Installation

```bash
cd src/automation-service
npm install
```

## Running the Service

```bash
# Development
npm run dev

# Production
npm start
```

## API Endpoints

### Health Check
- `GET /api/health` - Service health status

### WhatsApp
- `GET /api/whatsapp/webhook` - Webhook verification
- `POST /api/whatsapp/webhook` - Receive messages
- `POST /api/whatsapp/send-message` - Send message
- `POST /api/whatsapp/send-template` - Send template

### Meta (Facebook/Instagram)
- `POST /api/meta/facebook/post` - Create Facebook post
- `POST /api/meta/facebook/ad` - Create Facebook ad
- `POST /api/meta/instagram/post` - Create Instagram post
- `POST /api/meta/instagram/reel` - Create Instagram reel

### Google Ads
- `POST /api/google/ads/campaign` - Create campaign
- `POST /api/google/ads/search` - Create search ad
- `GET /api/google/ads/campaigns` - List campaigns

### Automation Orchestration
- `POST /api/automation/execute` - Execute automation task
- `GET /api/automation/status` - Get service status

## Integration with Main Backend

The main backend should call this service when automation tasks need to be executed:

```javascript
const axios = require('axios');
const AUTOMATION_SERVICE_URL = process.env.AUTOMATION_SERVICE_URL || 'http://localhost:5001';

// Execute automation
const response = await axios.post(`${AUTOMATION_SERVICE_URL}/api/automation/execute`, {
  platform: 'whatsapp',
  type: 'post',
  content: 'Hello World',
  // ... other fields
});
```

## Notes

- Full Google Ads API implementation requires `google-ads-api` npm package
- WhatsApp webhook requires public URL (use ngrok for development)
- Meta API requires proper OAuth2 setup and app approval
- All API credentials should be stored securely

