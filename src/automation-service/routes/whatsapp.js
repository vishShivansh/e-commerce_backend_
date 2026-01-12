const express = require('express');
const axios = require('axios');
const { getWhatsAppConfig } = require('../services/configService');
const router = express.Router();

// WhatsApp Business API Service
// Uses Graph API - https://developers.facebook.com/docs/graph-api/

// @route   GET /api/whatsapp/webhook
// @desc    Webhook verification for WhatsApp
// @access  Public
// @docs    https://developers.facebook.com/docs/graph-api/webhooks/getting-started
router.get('/webhook', async (req, res) => {
  try {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    // Get verify token from database (falls back to env var)
    const whatsappConfig = await getWhatsAppConfig();
    const verifyToken = whatsappConfig.verifyToken || process.env.WHATSAPP_VERIFY_TOKEN || '';

    if (mode === 'subscribe' && token === verifyToken) {
      console.log('[WHATSAPP] Webhook verified');
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  } catch (error) {
    console.error('[WHATSAPP] Webhook verification error:', error);
    res.sendStatus(500);
  }
});

// @route   POST /api/whatsapp/webhook
// @desc    Receive WhatsApp messages and trigger workflows
// @access  Public
router.post('/webhook', async (req, res) => {
  const body = req.body;

  if (body.object === 'whatsapp_business_account') {
    body.entry?.forEach(async (entry) => {
      const webhookEvent = entry.changes[0].value;
      const phoneNumberId = webhookEvent.metadata?.phone_number_id;
      const message = webhookEvent.messages?.[0];

      if (message) {
        console.log('[WHATSAPP] Received message:', message);
        
        // Trigger workflows for WhatsApp messages
        try {
          const workflowExecutor = require('../services/workflowExecutor');
          const triggerData = {
            platform: 'whatsapp',
            phoneNumber: message.from,
            message: message.text?.body || '',
            messageId: message.id,
            timestamp: new Date()
          };
          
          await workflowExecutor.handleTrigger('whatsapp', triggerData);
        } catch (error) {
          console.error('[WHATSAPP] Workflow trigger error:', error);
        }
      }
    });

    res.status(200).send('EVENT_RECEIVED');
  } else {
    res.sendStatus(404);
  }
});

// @route   POST /api/whatsapp/send-message
// @desc    Send WhatsApp message using Graph API
// @access  Private (should be protected in production)
// @docs    https://developers.facebook.com/docs/whatsapp/cloud-api/
router.post('/send-message', async (req, res) => {
  try {
    const { to, message, mediaUrl, mediaType } = req.body;

    if (!to || !message) {
      return res.status(400).json({
        success: false,
        message: 'Please provide recipient number (to) and message'
      });
    }

    // Get credentials from database (falls back to env vars)
    const whatsappConfig = await getWhatsAppConfig();
    const { apiUrl, phoneNumberId, accessToken } = whatsappConfig;

    if (!apiUrl || !phoneNumberId || !accessToken) {
      return res.status(500).json({
        success: false,
        message: 'WhatsApp API not configured. Please configure credentials in AI Configuration Manager or set environment variables'
      });
    }

    let payload;

    if (mediaUrl && mediaType) {
      // Send media message
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: mediaType, // image, video, document, audio
        [mediaType]: {
          link: mediaUrl
        }
      };
    } else {
      // Send text message
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: 'text',
        text: {
          preview_url: false,
          body: message
        }
      };
    }

    const response = await axios.post(
      `${apiUrl}/${phoneNumberId}/messages`,
      payload,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    res.json({
      success: true,
      message: 'WhatsApp message sent successfully',
      data: response.data
    });
  } catch (error) {
    console.error('[WHATSAPP] Error sending message:', error.response?.data || error.message);
    
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to send WhatsApp message',
      error: errorData,
      code: errorData.code,
      type: errorData.type
    });
  }
});

// @route   POST /api/whatsapp/send-template
// @desc    Send WhatsApp template message using Graph API
// @access  Private
// @docs    https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages#template-messages
router.post('/send-template', async (req, res) => {
  try {
    const { to, templateName, languageCode, parameters } = req.body;

    if (!to || !templateName) {
      return res.status(400).json({
        success: false,
        message: 'Please provide recipient number (to) and template name'
      });
    }

    // Get credentials from database (falls back to env vars)
    const whatsappConfig = await getWhatsAppConfig();
    const { apiUrl, phoneNumberId, accessToken } = whatsappConfig;

    if (!apiUrl || !phoneNumberId || !accessToken) {
      return res.status(500).json({
        success: false,
        message: 'WhatsApp API not configured. Please configure credentials in AI Configuration Manager'
      });
    }

    const payload = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'template',
      template: {
        name: templateName,
        language: {
          code: languageCode || 'en'
        },
        components: parameters ? [
          {
            type: 'body',
            parameters: parameters.map(param => ({
              type: 'text',
              text: param
            }))
          }
        ] : []
      }
    };

    const response = await axios.post(
      `${apiUrl}/${phoneNumberId}/messages`,
      payload,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    res.json({
      success: true,
      message: 'WhatsApp template sent successfully',
      data: response.data
    });
  } catch (error) {
    console.error('[WHATSAPP] Error sending template:', error.response?.data || error.message);
    
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to send WhatsApp template',
      error: errorData,
      code: errorData.code,
      type: errorData.type
    });
  }
});

module.exports = router;

