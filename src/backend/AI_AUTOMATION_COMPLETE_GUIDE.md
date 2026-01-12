# 🤖 AI Automation Complete Setup & Workflow Guide

## 📋 Table of Contents
1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Step-by-Step Setup Process](#step-by-step-setup-process)
4. [How AI Automation Works](#how-ai-automation-works)
5. [How Workflows Work](#how-workflows-work)
6. [How Meta Ads Work](#how-meta-ads-work)
7. [Testing & Troubleshooting](#testing--troubleshooting)
8. [Best Practices](#best-practices)

---

## 🎯 Overview

This system provides complete AI-powered automation for:
- **WhatsApp** - Automated messaging and responses
- **Meta (Facebook & Instagram)** - Post scheduling, messaging, and ad campaigns
- **Google Ads** - Campaign management
- **Workflow Orchestrator** - Drag-and-drop automation builder with AI responses

All automation is powered by **OpenRouter** (LLM) for intelligent responses.

---

## ✅ Prerequisites

Before starting, ensure you have:

1. **Admin Access** to the admin panel
2. **API Credentials** for each platform you want to use:
   - WhatsApp Business API credentials
   - Meta (Facebook) Developer Account
   - Google Ads Account (if using Google Ads)
   - OpenRouter API Key (for AI responses)
3. **Active Internet Connection**
4. **MongoDB Database** running and connected

---

## 🔧 Step-by-Step Setup Process

### **STEP 1: Configure OpenRouter (AI/LLM) - REQUIRED FIRST**

**Why First?** All workflows need AI responses, so OpenRouter must be configured before workflows can work.

#### 1.1 Get OpenRouter API Key
1. Go to [https://openrouter.ai](https://openrouter.ai)
2. Sign up or log in
3. Navigate to **Keys** section
4. Click **"Create Key"**
5. Copy your API key (starts with `sk-or-...`)

#### 1.2 Configure in Admin Panel
1. Open **Admin Panel** → **AI Configuration**
2. Click on **"OpenRouter (LLM)"** tab
3. Enter your **API Key**
4. Select **Default Model** (e.g., `openai/gpt-3.5-turbo` or `openai/gpt-4`)
5. (Optional) Add **Additional Models** from the dropdown
6. Click **"Save Configuration"**
7. Verify: You should see ✅ **"API Key Status: Configured"**

**✅ Checkpoint:** OpenRouter is now ready. All workflows can use AI responses.

---

### **STEP 2: Configure WhatsApp (Optional - Only if using WhatsApp)**

#### 2.1 Get WhatsApp Business API Credentials
1. Go to [Meta for Developers](https://developers.facebook.com/)
2. Create a new app or select existing app
3. Add **"WhatsApp"** product to your app
4. Go to **WhatsApp** → **API Setup**
5. You'll need:
   - **Phone Number ID** (e.g., `123456789012345`)
   - **WhatsApp Business Account ID**
   - **Access Token** (temporary or permanent)
   - **Verify Token** (create your own, e.g., `my_verify_token_123`)

#### 2.2 Configure Webhook (For Receiving Messages)
1. In WhatsApp API Setup, find **"Webhook"** section
2. Set **Callback URL**: `https://your-domain.com/api/whatsapp/webhook`
   - Replace `your-domain.com` with your actual domain
   - For local testing: Use ngrok or similar tool
3. Set **Verify Token**: Use the same token you created above
4. Subscribe to **messages** event

#### 2.3 Configure in Admin Panel
1. Go to **Admin Panel** → **AI Configuration** → **WhatsApp** tab
2. Enter:
   - **WhatsApp API URL**: `https://graph.facebook.com/v18.0`
   - **Phone Number ID**: Your phone number ID
   - **Access Token**: Your access token
   - **Verify Token**: Your verify token
3. Click **"Save Configuration"**
4. Verify: Status should show ✅ **"Configured"**

**✅ Checkpoint:** WhatsApp is ready. You can now:
- Send messages via workflows
- Receive messages and trigger workflows automatically

---

### **STEP 3: Configure Meta (Facebook & Instagram) - REQUIRED for Meta Ads**

#### 3.1 Create Meta App and Get Credentials
1. Go to [Meta for Developers](https://developers.facebook.com/)
2. Create a new app with **"Business"** type
3. Add these products:
   - **Facebook Login** (for OAuth)
   - **Marketing API** (for ads)
   - **Instagram Basic Display** (for Instagram)
   - **Instagram Graph API** (for Instagram messaging)

#### 3.2 Get OAuth Credentials
1. Go to **Settings** → **Basic**
2. Note your **App ID** and **App Secret**
3. Add **Valid OAuth Redirect URIs**:
   - `http://localhost:5000/api/ai-config/meta/oauth-callback` (for local)
   - `https://your-domain.com/api/ai-config/meta/oauth-callback` (for production)

#### 3.3 Configure via OAuth (Easiest Method)
1. Go to **Admin Panel** → **AI Configuration** → **Meta** tab
2. Enter:
   - **App ID**: Your Meta App ID
   - **App Secret**: Your Meta App Secret
   - **API Version**: `v24.0` (latest)
3. Click **"Get OAuth Authorization URL"**
4. A popup will open - **Authorize** the app
5. You'll be redirected back - tokens are saved automatically
6. Verify: Status should show ✅ **"Configured"**

#### 3.4 Get Facebook Page ID and Instagram Business Account ID
1. **Facebook Page ID**:
   - Go to your Facebook Page
   - Click **"About"** → Find **"Page ID"**
   - Or use [Graph API Explorer](https://developers.facebook.com/tools/explorer/)
2. **Instagram Business Account ID**:
   - Connect Instagram account to your Facebook Page
   - Use Graph API: `GET /{page-id}?fields=instagram_business_account`
   - Copy the Instagram Business Account ID

#### 3.5 Complete Meta Configuration
1. In **AI Configuration** → **Meta** tab
2. Enter:
   - **Facebook Page ID**: Your page ID
   - **Instagram Business Account ID**: Your Instagram account ID
3. Click **"Save Configuration"**

**✅ Checkpoint:** Meta is ready. You can now:
- Post to Facebook and Instagram
- Send messages via Facebook/Instagram
- Create Meta ads campaigns

---

### **STEP 4: Configure Google Ads (Optional - Only if using Google Ads)**

#### 4.1 Create Google Cloud Project
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable **Google Ads API**

#### 4.2 Create OAuth 2.0 Credentials
1. Go to **APIs & Services** → **Credentials**
2. Click **"Create Credentials"** → **OAuth 2.0 Client ID**
3. Application type: **Web application**
4. Add **Authorized redirect URIs**:
   - `http://localhost:5000/api/ai-config/google/oauth-callback` (for local)
   - `https://your-domain.com/api/ai-config/google/oauth-callback` (for production)
5. Copy **Client ID** and **Client Secret**

#### 4.3 Get Developer Token
1. Go to [Google Ads](https://ads.google.com/)
2. Navigate to **Tools & Settings** → **API Center**
3. Apply for **Developer Token** (may take 24-48 hours for approval)
4. Once approved, copy your **Developer Token**

#### 4.4 Get Customer ID
1. In Google Ads, go to **Tools & Settings** → **Setup** → **Account Details**
2. Copy your **Customer ID** (format: `123-456-7890`)

#### 4.5 Configure via OAuth
1. Go to **Admin Panel** → **AI Configuration** → **Google** tab
2. Enter:
   - **Client ID**: Your OAuth Client ID
   - **Client Secret**: Your OAuth Client Secret
   - **Developer Token**: Your Google Ads Developer Token
   - **Customer ID**: Your Google Ads Customer ID
3. Click **"Get OAuth Authorization URL"**
4. Authorize in popup
5. Tokens are saved automatically
6. Click **"Save Configuration"**

**✅ Checkpoint:** Google Ads is ready. You can now create and manage Google Ads campaigns.

---

## 🔄 How AI Automation Works

### **Automation Flow Overview**

```
User Message → Platform (WhatsApp/Instagram/Facebook) → Webhook → Workflow Trigger → 
AI Processing → Response Generation → Action Node → Send Response → Platform → User
```

### **Detailed Process:**

#### **1. Message Reception**
- User sends a message via WhatsApp/Instagram/Facebook
- Platform receives the message
- Platform sends webhook to your server
- Server receives webhook at `/api/whatsapp/webhook` or `/api/meta/webhook`

#### **2. Workflow Trigger**
- System checks if any **active workflow** has a trigger matching the platform
- If match found, workflow execution starts
- Trigger node extracts:
  - Message content
  - Sender ID/Phone Number
  - Contact name (if available)
  - Platform information

#### **3. Message Logging**
- Incoming message is automatically logged to **Conversations** database
- Creates or updates conversation record
- Message stored with role: **"user"**

#### **4. Workflow Execution**
- System follows the workflow graph (nodes connected by edges)
- Executes nodes in order:
  - **Trigger Node**: Already executed (message received)
  - **Condition Node** (if present): Checks message content
    - If condition passes → Follow "true" path
    - If condition fails → Follow "false" path
  - **LLM Node**: Sends message to OpenRouter AI
    - AI generates intelligent response
    - Response logged to conversation with role: **"ai"**
  - **Action Node**: Sends response back to user
    - WhatsApp: Sends via WhatsApp API
    - Instagram: Sends via Instagram Graph API
    - Facebook: Sends via Facebook Graph API
    - Sent message logged to conversation

#### **5. Response Delivery**
- Action node sends message to platform API
- Platform delivers message to user
- User receives AI-generated response
- Conversation is complete (or continues if user responds again)

### **Key Features:**
- ✅ **Automatic**: No manual intervention needed
- ✅ **Intelligent**: AI understands context and responds appropriately
- ✅ **Multi-platform**: Works across WhatsApp, Instagram, Facebook
- ✅ **Conversation History**: All messages stored and viewable in admin panel
- ✅ **Conditional Logic**: Different responses based on message content

---

## 🎨 How Workflows Work

### **Workflow Builder Overview**

The Workflow Orchestrator is a **drag-and-drop visual builder** similar to n8n or Make.com.

### **Step-by-Step: Creating a Workflow**

#### **STEP 1: Create New Workflow**
1. Go to **Admin Panel** → **Workflow Orchestrator**
2. Click **"New"** button
3. Enter **Workflow Name** (e.g., "Customer Support Bot")
4. Enter **Description** (optional)

#### **STEP 2: Add Trigger Node**
1. From **Node Palette** (left side), drag **"Trigger"** node to canvas
2. Click on the trigger node to configure
3. Select **Platform**:
   - **WhatsApp**: For WhatsApp messages
   - **Instagram**: For Instagram DMs
   - **Facebook**: For Facebook messages
   - **Manual**: For testing
4. Select **Trigger Type**: Usually "message_received"
5. Click **"Save"**

**✅ Checkpoint:** Trigger node is configured. This is where workflows start.

#### **STEP 3: Add Condition Node (Optional)**
1. Drag **"Condition"** node to canvas
2. Connect trigger node to condition node (drag from trigger's right handle)
3. Configure condition:
   - **Condition Name**: e.g., "Is Greeting"
   - **Condition Logic**: 
     - "Contains greeting" - Checks if message has "hi", "hello", etc.
     - "Contains product" - Checks if message mentions products
     - Custom keyword matching
4. Set **Active/Inactive** toggle (active = condition is checked)
5. Click **"Save"**

**Note:** Condition nodes have two output paths:
- **"true" handle** (top): Follow if condition passes
- **"false" handle** (bottom): Follow if condition fails

#### **STEP 4: Add LLM (AI Response) Node**
1. Drag **"AI Response"** node to canvas
2. Connect from condition node (true path) or trigger node
3. Configure LLM node:
   - **System Prompt**: Instructions for AI (e.g., "You are a helpful customer service assistant")
   - **Model Override** (optional): Leave empty to use default model
   - **Temperature**: 0.7 (controls creativity, 0-2)
   - **Max Tokens**: 500 (response length limit)
4. Click **"Save"**

**How it works:**
- When workflow reaches this node, it sends user's message to OpenRouter
- OpenRouter generates intelligent response using configured model
- Response is stored in workflow context for next nodes

#### **STEP 5: Add Action Node (Send Response)**
1. Drag **"Action"** node to canvas
2. Connect from LLM node
3. Configure action:
   - **Action Type**: 
     - `send_message` or `send_whatsapp` - For WhatsApp
     - `send_instagram_message` - For Instagram DMs
     - `send_facebook_message` - For Facebook messages
   - **Platform**: Select platform (WhatsApp/Instagram/Facebook)
   - **Message**: Leave empty (will use AI response from LLM node)
4. Click **"Save"**

**How it works:**
- Action node takes the AI response from LLM node
- Sends it to the selected platform
- Message is delivered to the user

#### **STEP 6: Connect Nodes**
- **Drag from output handle** (right side of node) **to input handle** (left side of target node)
- Connections show the flow direction
- You can have multiple paths (e.g., condition true/false paths)

#### **STEP 7: Configure LLM Settings (Global)**
1. Click **"LLM Config"** button in toolbar
2. Configure:
   - **Provider**: OpenRouter (only option)
   - **System Prompt**: Default prompt for all LLM nodes
   - **Temperature**: Default creativity level
   - **Max Tokens**: Default response length
   - **Additional Models**: Add more models to use
3. Click **"Save"**

#### **STEP 8: Save Workflow**
1. Click **"Save Workflow"** button
2. Workflow is saved to database
3. You can now activate it

#### **STEP 9: Activate Workflow**
1. Toggle **"Active"** switch (if available) or set `isActive: true` in workflow settings
2. Active workflows automatically respond to incoming messages

#### **STEP 10: Test Workflow**
1. Click **"Execute & Test"** button
2. System validates workflow:
   - Checks all nodes have required data
   - Verifies API configurations are set
   - Ensures workflow is complete (trigger → output)
3. If valid, workflow executes with test data
4. View results in **"Execution Result"** panel

### **Workflow Node Types:**

1. **Trigger Node** 🟠
   - Starts workflow execution
   - Receives messages from platforms
   - Must be first node

2. **LLM Node** 🟣
   - Generates AI responses
   - Uses OpenRouter API
   - Requires OpenRouter configuration

3. **Action Node** 🔵
   - Sends messages/posts
   - Connects to platform APIs
   - Requires platform configuration

4. **Condition Node** 🟢
   - Checks message content
   - Routes to different paths (true/false)
   - Optional but useful for complex flows

5. **Delay Node** ⏱️
   - Adds delay between actions
   - Useful for rate limiting

### **Workflow Validation:**
Before execution, system checks:
- ✅ Trigger node exists
- ✅ All nodes are connected
- ✅ LLM nodes have prompts
- ✅ Action nodes have message content
- ✅ API configurations are set
- ✅ Path from trigger to action exists

---

## 📱 How Meta Ads Work

### **Meta Ads Creation Process**

Meta Ads allow you to create and manage Facebook and Instagram ad campaigns directly from the admin panel.

### **Step-by-Step: Creating Meta Ads**

#### **STEP 1: Access AI Automation**
1. Go to **Admin Panel** → **AI Automation**
2. Click on **"Meta (Facebook & Instagram)"** tab

#### **STEP 2: Select Ad Campaign Type**
1. Under **"Content Type"**, select **"Ad Campaign"**
2. Choose **Target Platform(s)**:
   - **Facebook Only**: Ad appears only on Facebook
   - **Instagram Only**: Ad appears only on Instagram
   - **Both Platforms**: Ad appears on both

#### **STEP 3: Fill Ad Details**
1. **Ad Account ID** (Required):
   - Format: `act_123456789`
   - Find in: Facebook Ads Manager → Account Settings → Ad Account ID
   - This is your advertising account identifier

2. **Campaign Name**:
   - Name your campaign (e.g., "Summer Sale 2024")
   - Used for organization in Ads Manager

3. **Ad Set Name**:
   - Name your ad set (e.g., "Women 25-45 USA")
   - Ad sets contain targeting and budget settings

4. **Ad Name**:
   - Name your individual ad (e.g., "Product Showcase Ad")
   - This is the actual ad creative

5. **Content/Caption**:
   - Ad copy/message
   - What users will see in the ad

6. **Link** (Required for traffic ads):
   - URL where users will be directed
   - Must be a valid URL

7. **Budget**:
   - **Daily Budget**: Amount to spend per day (in your currency)
   - **Lifetime Budget**: Total amount for entire campaign
   - Enter one or both

8. **Objective**:
   - **OUTCOME_TRAFFIC**: Drive traffic to website
   - **OUTCOME_ENGAGEMENT**: Get likes, comments, shares
   - **OUTCOME_LEADS**: Collect leads
   - **OUTCOME_SALES**: Drive purchases
   - Select based on your goal

9. **Call-to-Action (CTA)**:
   - **LEARN_MORE**: "Learn More" button
   - **SHOP_NOW**: "Shop Now" button
   - **SIGN_UP**: "Sign Up" button
   - **DOWNLOAD**: "Download" button

#### **STEP 4: Set Targeting**
1. **Age Range**:
   - **Min Age**: Minimum age (e.g., 18)
   - **Max Age**: Maximum age (e.g., 65)

2. **Gender**:
   - **All**: Target all genders
   - **Male**: Target males only
   - **Female**: Target females only

3. **Countries**:
   - Comma-separated country codes (e.g., `US,CA,GB`)
   - Use ISO country codes (US, IN, UK, etc.)

#### **STEP 5: Upload Image (Optional)**
1. Click **"Upload Image"**
2. Select image file
3. Image is uploaded to S3
4. Image URL is used in ad creative

#### **STEP 6: Schedule Ad (Optional)**
1. Set **Scheduled Date & Time**
2. Ad will be created but start as **PAUSED**
3. You can activate it later in Ads Manager

#### **STEP 7: Submit Ad**
1. Click **"Schedule Post"** or **"Publish Now"**
2. System creates:
   - **Campaign** in Meta Ads Manager
   - **Ad Set** with targeting
   - **Ad Creative** with image and copy
   - **Ad** linking everything together
3. Ad starts as **PAUSED** (for review)
4. Go to Facebook Ads Manager to review and activate

### **What Happens Behind the Scenes:**

1. **Campaign Creation**:
   - System calls Meta Marketing API
   - Creates campaign with your objective
   - Campaign is parent container

2. **Ad Set Creation**:
   - Creates ad set under campaign
   - Sets targeting (age, gender, location)
   - Sets budget (daily or lifetime)
   - Sets bid strategy

3. **Ad Creative Creation**:
   - Uploads image (if provided)
   - Creates creative with:
     - Image
     - Message/caption
     - Link
     - Call-to-action button

4. **Ad Creation**:
   - Links ad set and creative
   - Creates the actual ad
   - Sets status to PAUSED (for safety)

### **Important Notes:**
- ⚠️ Ads are created as **PAUSED** by default
- ✅ You must activate them in Facebook Ads Manager
- ✅ Review ad before activating
- ✅ Ensure Meta configuration is complete
- ✅ Ad Account ID must be valid and have permissions
- ✅ Budget must be sufficient (Meta minimums apply)

---

## 🧪 Testing & Troubleshooting

### **Testing Checklist:**

#### **1. Test OpenRouter Configuration**
- ✅ Go to AI Configuration → OpenRouter
- ✅ Verify API Key Status shows "Configured"
- ✅ Test by creating a simple workflow with LLM node
- ✅ Execute workflow and check if AI response is generated

#### **2. Test WhatsApp Configuration**
- ✅ Verify all credentials are entered
- ✅ Send a test message to your WhatsApp number
- ✅ Check if webhook receives the message
- ✅ Verify workflow triggers correctly

#### **3. Test Meta Configuration**
- ✅ Verify OAuth tokens are saved
- ✅ Check Facebook Page ID is correct
- ✅ Check Instagram Business Account ID is correct
- ✅ Test by creating a post (not ad) first
- ✅ Verify post appears on Facebook/Instagram

#### **4. Test Workflow**
- ✅ Create simple workflow: Trigger → LLM → Action
- ✅ Use "Manual" trigger for testing
- ✅ Click "Execute & Test"
- ✅ Check validation passes
- ✅ Verify execution completes
- ✅ Check conversation is created in chat

#### **5. Test Meta Ads**
- ✅ Start with small budget ($5-10)
- ✅ Create simple traffic ad
- ✅ Verify ad appears in Ads Manager
- ✅ Activate ad manually in Ads Manager
- ✅ Monitor ad performance

### **Common Issues & Solutions:**

#### **Issue: "OpenRouter API key not configured"**
- **Solution**: Go to AI Configuration → OpenRouter → Enter API key → Save

#### **Issue: "WhatsApp webhook not receiving messages"**
- **Solution**: 
  - Check webhook URL is correct
  - Verify verify token matches
  - Check server is accessible (use ngrok for local)
  - Ensure webhook is subscribed to "messages" event

#### **Issue: "Meta OAuth failed"**
- **Solution**:
  - Check App ID and App Secret are correct
  - Verify redirect URI matches in Meta app settings
  - Ensure app has required permissions
  - Try clearing browser cache and retrying

#### **Issue: "Workflow validation fails"**
- **Solution**:
  - Check all nodes have required data
  - Verify trigger node is configured
  - Ensure LLM node has prompt
  - Check action node has platform selected
  - Verify all nodes are connected

#### **Issue: "Ad creation fails"**
- **Solution**:
  - Verify Ad Account ID format: `act_123456789`
  - Check Meta access token has `ads_management` permission
  - Ensure budget is above Meta minimums
  - Verify Facebook Page ID is correct
  - Check ad account has sufficient permissions

#### **Issue: "Messages not being sent"**
- **Solution**:
  - Verify platform configuration (WhatsApp/Meta) is complete
  - Check access tokens are valid (not expired)
  - Ensure phone number/recipient ID is correct
  - Verify workflow action node is configured correctly

---

## 💡 Best Practices

### **1. Start Simple**
- Begin with basic workflows (Trigger → LLM → Action)
- Test each component individually
- Gradually add complexity (conditions, delays)

### **2. Use Conditions Wisely**
- Conditions help route messages appropriately
- Test condition logic thoroughly
- Use clear condition names

### **3. Monitor Conversations**
- Regularly check Workflow Chat
- Review AI responses for quality
- Adjust system prompts based on performance

### **4. Test Before Activating**
- Always use "Execute & Test" before activating
- Test with manual trigger first
- Verify responses are appropriate

### **5. Budget Management (Ads)**
- Start with small budgets
- Monitor ad performance
- Adjust targeting based on results
- Pause underperforming ads

### **6. Security**
- Keep API keys secure
- Don't share credentials
- Regularly rotate access tokens
- Use environment variables for sensitive data

### **7. Documentation**
- Document your workflows
- Name workflows clearly
- Add descriptions
- Keep notes on what works

### **8. Regular Updates**
- Check for API changes
- Update Meta API version when needed
- Monitor OpenRouter for new models
- Keep system updated

---

## 📊 Monitoring & Analytics

### **Workflow Monitoring:**
- **Conversations**: View all conversations in Workflow Chat
- **Execution Count**: See how many times workflow ran
- **Last Executed**: Check when workflow last ran
- **Error Logs**: Check server logs for errors

### **Ad Performance:**
- Monitor in Facebook Ads Manager
- Check impressions, clicks, conversions
- Adjust targeting and budget based on performance
- A/B test different ad creatives

---

## 🎓 Summary

### **Complete Setup Order:**
1. ✅ Configure OpenRouter (REQUIRED for all workflows)
2. ✅ Configure WhatsApp (if using WhatsApp)
3. ✅ Configure Meta (if using Facebook/Instagram/Ads)
4. ✅ Configure Google Ads (if using Google Ads)
5. ✅ Create and test workflows
6. ✅ Activate workflows
7. ✅ Monitor conversations and performance

### **Key Points:**
- **OpenRouter is mandatory** - All workflows need AI responses
- **Platform configurations are independent** - Configure only what you need
- **Workflows are visual** - Drag and drop to build
- **Test before activating** - Always validate workflows
- **Monitor regularly** - Check conversations and ad performance

### **Support:**
- Check AI Configuration Manager for setup guides
- Use "Execute & Test" to validate workflows
- Review Workflow Chat for message history
- Check server logs for detailed error messages

---

**🎉 You're all set! Start with OpenRouter configuration, then build your first workflow!**

