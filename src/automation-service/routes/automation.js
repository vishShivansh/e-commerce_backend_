const express = require('express');
const axios = require('axios');
const router = express.Router();

// This route handles automation orchestration
// It receives requests from the main backend and routes them to appropriate services

// @route   POST /api/automation/execute
// @desc    Execute automation task
// @access  Private
router.post('/execute', async (req, res) => {
  try {
    const { platform, type, content, image, video, scheduledDateTime, targetAudience, budget, duration } = req.body;

    if (!platform || !type || !content) {
      return res.status(400).json({
        success: false,
        message: 'Please provide platform, type, and content'
      });
    }

    let result;

    const servicePort = process.env.AUTOMATION_SERVICE_PORT || 5001;
    const baseUrl = `http://localhost:${servicePort}`;

    switch (platform.toLowerCase()) {
      case 'whatsapp':
        // Route to WhatsApp service (internal call)
        result = await axios.post(`${baseUrl}/api/whatsapp/send-message`, {
          to: targetAudience, // Assuming targetAudience contains phone number
          message: content,
          mediaUrl: image || video,
          mediaType: image ? 'image' : video ? 'video' : null
        });
        break;

      case 'instagram':
        if (type === 'reel') {
          result = await axios.post(`${baseUrl}/api/meta/instagram/reel`, {
            videoUrl: video,
            caption: content,
            coverUrl: image
          });
        } else {
          result = await axios.post(`${baseUrl}/api/meta/instagram/post`, {
            imageUrl: image,
            caption: content
          });
        }
        break;

      case 'facebook':
        if (type === 'ad') {
          result = await axios.post(`${baseUrl}/api/meta/facebook/ad`, {
            campaignName: content,
            imageUrl: image,
            budget: budget,
            targetAudience: targetAudience
          });
        } else {
          result = await axios.post(`${baseUrl}/api/meta/facebook/post`, {
            message: content,
            imageUrl: image,
            link: video
          });
        }
        break;

      case 'google':
        result = await axios.post(`${baseUrl}/api/google/ads/campaign`, {
          campaignName: content,
          budget: budget,
          duration: duration,
          targetAudience: targetAudience,
          keywords: content
        });
        break;

      default:
        return res.status(400).json({
          success: false,
          message: `Unsupported platform: ${platform}`
        });
    }

    res.json({
      success: true,
      message: `Automation executed successfully for ${platform}`,
      data: result.data
    });
  } catch (error) {
    console.error('[AUTOMATION] Error executing automation:', error.response?.data || error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to execute automation',
      error: error.response?.data || error.message
    });
  }
});

// @route   GET /api/automation/status
// @desc    Get automation service status
// @access  Private
router.get('/status', async (req, res) => {
  try {
    const port = process.env.AUTOMATION_SERVICE_PORT || 5001;
    const healthResponse = await axios.get(`http://localhost:${port}/api/health`);
    
    res.json({
      success: true,
      service: 'Automation Service',
      status: healthResponse.data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Automation service unavailable',
      error: error.message
    });
  }
});

module.exports = router;

