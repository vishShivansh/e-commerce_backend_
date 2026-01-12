const express = require('express');
const axios = require('axios');
const FormData = require('form-data');
const { getMetaConfig } = require('../services/configService');
const router = express.Router();

// Meta (Facebook/Instagram) API Configuration
// Using Facebook Graph API - https://developers.facebook.com/docs/graph-api/
// Latest version: v24.0 (as per https://developers.facebook.com/docs/graph-api/)

// @route   POST /api/meta/facebook/post
// @desc    Create Facebook post using Graph API
// @access  Private
// @docs    https://developers.facebook.com/docs/graph-api/reference/page/photos/
router.post('/facebook/post', async (req, res) => {
  try {
    const { message, imageUrl, link } = req.body;

    // Get credentials from database (falls back to env vars)
    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, facebookPageId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken || !facebookPageId) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured. Please configure credentials in AI Configuration Manager or set META_ACCESS_TOKEN and FACEBOOK_PAGE_ID'
      });
    }

    let response;

    // If image is provided, use photos endpoint
    if (imageUrl) {
      const payload = {
        url: imageUrl,
        message: message || '',
        access_token: accessToken
      };

      response = await axios.post(
        `${META_API_BASE}/${facebookPageId}/photos`,
        payload
      );
    } 
    // If link is provided, use feed endpoint
    else if (link) {
      const payload = {
        message: message || '',
        link: link,
        access_token: accessToken
      };

      response = await axios.post(
        `${META_API_BASE}/${facebookPageId}/feed`,
        payload
      );
    }
    // Text-only post
    else {
      const payload = {
        message: message || '',
        access_token: accessToken
      };

      response = await axios.post(
        `${META_API_BASE}/${facebookPageId}/feed`,
        payload
      );
    }

    res.json({
      success: true,
      message: 'Facebook post created successfully',
      data: response.data
    });
  } catch (error) {
    console.error('[META] Error creating Facebook post:', error.response?.data || error.message);
    
    // Better error handling per Graph API error structure
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to create Facebook post',
      error: errorData,
      code: errorData.code,
      type: errorData.type
    });
  }
});

// @route   POST /api/meta/instagram/post
// @desc    Create Instagram post using Graph API
// @access  Private
// @docs    https://developers.facebook.com/docs/instagram-api/guides/content-publishing/
router.post('/instagram/post', async (req, res) => {
  try {
    const { imageUrl, caption } = req.body;

    // Get credentials from database (falls back to env vars)
    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, instagramAccountId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken || !instagramAccountId) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured. Please configure credentials in AI Configuration Manager or set META_ACCESS_TOKEN and INSTAGRAM_BUSINESS_ACCOUNT_ID'
      });
    }

    if (!imageUrl) {
      return res.status(400).json({
        success: false,
        message: 'Image URL is required for Instagram posts'
      });
    }

    // Step 1: Create media container (as per Instagram Graph API)
    const containerResponse = await axios.post(
      `${META_API_BASE}/${instagramAccountId}/media`,
      {
        image_url: imageUrl,
        caption: caption || '',
        access_token: accessToken
      }
    );

    const creationId = containerResponse.data.id;

    if (!creationId) {
      return res.status(500).json({
        success: false,
        message: 'Failed to create media container',
        error: containerResponse.data
      });
    }

    // Step 2: Publish the media (as per Instagram Graph API)
    const publishResponse = await axios.post(
      `${META_API_BASE}/${instagramAccountId}/media_publish`,
      {
        creation_id: creationId,
        access_token: accessToken
      }
    );

    res.json({
      success: true,
      message: 'Instagram post created successfully',
      data: {
        containerId: creationId,
        mediaId: publishResponse.data.id,
        ...publishResponse.data
      }
    });
  } catch (error) {
    console.error('[META] Error creating Instagram post:', error.response?.data || error.message);
    
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to create Instagram post',
      error: errorData,
      code: errorData.code,
      type: errorData.type
    });
  }
});

// @route   POST /api/meta/instagram/reel
// @desc    Create Instagram reel using Graph API
// @access  Private
// @docs    https://developers.facebook.com/docs/instagram-api/guides/content-publishing/#publish-reels
router.post('/instagram/reel', async (req, res) => {
  try {
    const { videoUrl, caption, coverUrl } = req.body;

    // Get credentials from database (falls back to env vars)
    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, instagramAccountId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken || !instagramAccountId) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured. Please configure credentials in AI Configuration Manager or set META_ACCESS_TOKEN and INSTAGRAM_BUSINESS_ACCOUNT_ID'
      });
    }

    if (!videoUrl) {
      return res.status(400).json({
        success: false,
        message: 'Video URL is required for Instagram reels'
      });
    }

    // Step 1: Create reel container (as per Instagram Graph API for Reels)
    const containerPayload = {
      media_type: 'REELS',
      video_url: videoUrl,
      caption: caption || '',
      access_token: accessToken
    };

    if (coverUrl) {
      containerPayload.cover_url = coverUrl;
    }

    const containerResponse = await axios.post(
      `${META_API_BASE}/${instagramAccountId}/media`,
      containerPayload
    );

    const creationId = containerResponse.data.id;

    if (!creationId) {
      return res.status(500).json({
        success: false,
        message: 'Failed to create reel container',
        error: containerResponse.data
      });
    }

    // Step 2: Publish the reel (as per Instagram Graph API)
    const publishResponse = await axios.post(
      `${META_API_BASE}/${instagramAccountId}/media_publish`,
      {
        creation_id: creationId,
        access_token: accessToken
      }
    );

    res.json({
      success: true,
      message: 'Instagram reel created successfully',
      data: {
        containerId: creationId,
        reelId: publishResponse.data.id,
        ...publishResponse.data
      }
    });
  } catch (error) {
    console.error('[META] Error creating Instagram reel:', error.response?.data || error.message);
    
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to create Instagram reel',
      error: errorData,
      code: errorData.code,
      type: errorData.type
    });
  }
});

// @route   POST /api/meta/instagram/message
// @desc    Send direct message to Instagram user using Graph API
// @access  Private
// @docs    https://developers.facebook.com/docs/instagram-api/guides/messaging/
router.post('/instagram/message', async (req, res) => {
  try {
    const { recipientId, message } = req.body;

    // Get credentials from database (falls back to env vars)
    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, instagramAccountId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken || !instagramAccountId) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured. Please configure credentials in AI Configuration Manager or set META_ACCESS_TOKEN and INSTAGRAM_BUSINESS_ACCOUNT_ID'
      });
    }

    if (!recipientId || !message) {
      return res.status(400).json({
        success: false,
        message: 'Recipient ID and message are required'
      });
    }

    // Send direct message via Instagram Graph API
    // Note: This requires Instagram Business Account with messaging permissions
    const response = await axios.post(
      `${META_API_BASE}/${instagramAccountId}/messages`,
      {
        recipient: { id: recipientId },
        message: { text: message },
        access_token: accessToken
      }
    );

    res.json({
      success: true,
      message: 'Instagram message sent successfully',
      data: response.data
    });
  } catch (error) {
    console.error('[META] Error sending Instagram message:', error.response?.data || error.message);
    
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to send Instagram message',
      error: errorData,
      code: errorData.code,
      type: errorData.type,
      note: 'Make sure your Instagram Business Account has messaging permissions enabled'
    });
  }
});

// @route   POST /api/meta/facebook/message
// @desc    Send direct message to Facebook user using Graph API
// @access  Private
// @docs    https://developers.facebook.com/docs/graph-api/reference/page/conversations/
router.post('/facebook/message', async (req, res) => {
  try {
    const { recipientId, message } = req.body;

    // Get credentials from database (falls back to env vars)
    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, facebookPageId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken || !facebookPageId) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured. Please configure credentials in AI Configuration Manager or set META_ACCESS_TOKEN and FACEBOOK_PAGE_ID'
      });
    }

    if (!recipientId || !message) {
      return res.status(400).json({
        success: false,
        message: 'Recipient ID and message are required'
      });
    }

    // Send direct message via Facebook Graph API
    // Note: This requires Page access token with messaging permissions
    const response = await axios.post(
      `${META_API_BASE}/${facebookPageId}/messages`,
      {
        recipient: { id: recipientId },
        message: { text: message },
        access_token: accessToken
      }
    );

    res.json({
      success: true,
      message: 'Facebook message sent successfully',
      data: response.data
    });
  } catch (error) {
    console.error('[META] Error sending Facebook message:', error.response?.data || error.message);
    
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to send Facebook message',
      error: errorData,
      code: errorData.code,
      type: errorData.type,
      note: 'Make sure your Facebook Page has messaging permissions enabled'
    });
  }
});

// @route   POST /api/meta/facebook/ad
// @desc    Create Facebook ad campaign using Marketing API v24.0
// @access  Private
// @docs    https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-group
//          https://developers.facebook.com/docs/marketing-api/get-started
router.post('/facebook/ad', async (req, res) => {
  try {
    const { 
      campaignName, 
      adSetName, 
      adName, 
      message, 
      imageUrl, 
      link, 
      budget, 
      dailyBudget,
      targetAudience,
      objective = 'OUTCOME_TRAFFIC', // OUTCOME_TRAFFIC, OUTCOME_ENGAGEMENT, OUTCOME_LEADS, etc.
      billingEvent = 'IMPRESSIONS', // IMPRESSIONS, LINK_CLICKS
      optimizationGoal = 'LINK_CLICKS', // LINK_CLICKS, IMPRESSIONS, etc.
      adAccountId, // Required: Ad Account ID (act_xxxxx)
      pageId, // Facebook Page ID
      callToActionType = 'LEARN_MORE', // LEARN_MORE, SHOP_NOW, SIGN_UP, etc.
      status = 'PAUSED' // PAUSED, ACTIVE
    } = req.body;

    // Get credentials from database (falls back to env vars)
    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, facebookPageId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured. Please configure credentials in AI Configuration Manager'
      });
    }

    if (!adAccountId) {
      return res.status(400).json({
        success: false,
        message: 'Ad Account ID is required. Format: act_xxxxx. You can find this in Facebook Ads Manager → Account Settings'
      });
    }

    const results = {};

    // Step 1: Create Campaign (Ad Campaign Group)
    // https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-group
    const campaignResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/campaigns`,
      {
        name: campaignName || 'Automated Campaign',
        objective: objective,
        status: status,
        special_ad_categories: [],
        access_token: accessToken
      }
    );

    results.campaign = campaignResponse.data;
    const campaignId = campaignResponse.data.id;

    // Step 2: Create Ad Set (Ad Campaign)
    // https://developers.facebook.com/docs/marketing-api/reference/ad-campaign
    const adSetResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/adsets`,
      {
        name: adSetName || 'Automated Ad Set',
        campaign_id: campaignId,
        billing_event: billingEvent,
        optimization_goal: optimizationGoal,
        bid_amount: budget ? Math.floor(budget * 100) : 200, // Convert to cents
        daily_budget: dailyBudget ? Math.floor(dailyBudget * 100) : null,
        lifetime_budget: budget && !dailyBudget ? Math.floor(budget * 100) : null,
        targeting: targetAudience || {
          age_min: 18,
          age_max: 65,
          genders: [1, 2], // All genders
          geo_locations: {
            countries: ['US'] // Default to US, should be configurable
          }
        },
        status: status,
        promoted_object: {
          page_id: pageId || facebookPageId
        },
        access_token: accessToken
      }
    );

    results.adSet = adSetResponse.data;
    const adSetId = adSetResponse.data.id;

    // Step 3: Create Ad Creative
    // https://developers.facebook.com/docs/marketing-api/reference/ad-creative
    const creativePayload = {
      name: adName || 'Automated Ad Creative',
      object_story_spec: {
        page_id: pageId || facebookPageId,
        link_data: {
          message: message || '',
          link: link || '',
          call_to_action: {
            type: callToActionType
          }
        }
      },
      access_token: accessToken
    };

    if (imageUrl) {
      creativePayload.object_story_spec.link_data.image_url = imageUrl;
    }

    const creativeResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/adcreatives`,
      creativePayload
    );

    results.adCreative = creativeResponse.data;
    const creativeId = creativeResponse.data.id;

    // Step 4: Create Ad (Ad Group)
    // https://developers.facebook.com/docs/marketing-api/reference/adgroup
    const adResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/ads`,
      {
        name: adName || 'Automated Ad',
        adset_id: adSetId,
        creative: {
          creative_id: creativeId
        },
        status: status,
        access_token: accessToken
      }
    );

    results.ad = adResponse.data;

    res.json({
      success: true,
      message: 'Facebook ad campaign created successfully',
      data: {
        campaignId: results.campaign.id,
        adSetId: results.adSet.id,
        creativeId: results.adCreative.id,
        adId: results.ad.id,
        status: status,
        note: 'Ad is created in PAUSED status. Activate it from Facebook Ads Manager when ready.'
      }
    });
  } catch (error) {
    console.error('[META] Error creating Facebook ad:', error.response?.data || error.message);
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to create Facebook ad',
      error: errorData,
      code: errorData.code,
      type: errorData.type,
      note: 'Make sure you have Marketing API access and valid Ad Account ID (act_xxxxx). Check Facebook Ads Manager → Account Settings for your Ad Account ID.'
    });
  }
});

// @route   POST /api/meta/instagram/ad
// @desc    Create Instagram ad using Marketing API v24.0
// @access  Private
// @docs    https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-group
router.post('/instagram/ad', async (req, res) => {
  try {
    const { 
      campaignName, 
      adSetName, 
      adName, 
      message, 
      imageUrl, 
      videoUrl,
      link, 
      budget, 
      dailyBudget,
      targetAudience,
      objective = 'OUTCOME_TRAFFIC',
      adAccountId,
      instagramAccountId,
      callToActionType = 'LEARN_MORE',
      status = 'PAUSED'
    } = req.body;

    const metaConfig = await getMetaConfig();
    const { accessToken, apiVersion, instagramAccountId: configInstagramId } = metaConfig;
    const META_API_BASE = `https://graph.facebook.com/${apiVersion}`;

    if (!accessToken) {
      return res.status(500).json({
        success: false,
        message: 'Meta API not configured'
      });
    }

    if (!adAccountId) {
      return res.status(400).json({
        success: false,
        message: 'Ad Account ID is required (act_xxxxx)'
      });
    }

    const igAccountId = instagramAccountId || configInstagramId;
    if (!igAccountId) {
      return res.status(400).json({
        success: false,
        message: 'Instagram Business Account ID is required'
      });
    }

    const results = {};

    // Step 1: Create Campaign
    const campaignResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/campaigns`,
      {
        name: campaignName || 'Instagram Ad Campaign',
        objective: objective,
        status: status,
        special_ad_categories: [],
        access_token: accessToken
      }
    );

    results.campaign = campaignResponse.data;
    const campaignId = campaignResponse.data.id;

    // Step 2: Create Ad Set (targeting Instagram)
    const adSetResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/adsets`,
      {
        name: adSetName || 'Instagram Ad Set',
        campaign_id: campaignId,
        billing_event: 'IMPRESSIONS',
        optimization_goal: 'LINK_CLICKS',
        bid_amount: budget ? Math.floor(budget * 100) : 200,
        daily_budget: dailyBudget ? Math.floor(dailyBudget * 100) : null,
        targeting: {
          ...(targetAudience || {}),
          publisher_platforms: ['instagram'], // Instagram only
          facebook_positions: [],
          instagram_positions: ['feed', 'stories']
        },
        status: status,
        promoted_object: {
          object_id: igAccountId
        },
        access_token: accessToken
      }
    );

    results.adSet = adSetResponse.data;
    const adSetId = adSetResponse.data.id;

    // Step 3: Create Ad Creative (Instagram format)
    const creativePayload = {
      name: adName || 'Instagram Ad Creative',
      object_story_spec: {
        instagram_actor_id: igAccountId,
        link_data: {
          message: message || '',
          link: link || '',
          call_to_action: {
            type: callToActionType
          }
        },
        access_token: accessToken
      }
    };

    if (imageUrl) {
      creativePayload.object_story_spec.link_data.image_url = imageUrl;
    } else if (videoUrl) {
      creativePayload.object_story_spec.link_data.video_id = videoUrl;
    }

    const creativeResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/adcreatives`,
      creativePayload
    );

    results.adCreative = creativeResponse.data;
    const creativeId = creativeResponse.data.id;

    // Step 4: Create Ad
    const adResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/ads`,
      {
        name: adName || 'Instagram Ad',
        adset_id: adSetId,
        creative: { creative_id: creativeId },
        status: status,
        access_token: accessToken
      }
    );

    results.ad = adResponse.data;

    res.json({
      success: true,
      message: 'Instagram ad created successfully',
      data: {
        campaignId: results.campaign.id,
        adSetId: results.adSet.id,
        creativeId: results.adCreative.id,
        adId: results.ad.id,
        status: status
      }
    });
  } catch (error) {
    console.error('[META] Error creating Instagram ad:', error.response?.data || error.message);
    const errorData = error.response?.data?.error || {};
    res.status(error.response?.status || 500).json({
      success: false,
      message: errorData.message || 'Failed to create Instagram ad',
      error: errorData,
      code: errorData.code,
      type: errorData.type
    });
  }
});

module.exports = router;

