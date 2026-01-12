const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');

// All routes require authentication, tenant context, and database switching
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase);
router.use(authorize('admin', 'tenant_admin'));

// Get all conversations for a workflow
router.get('/workflow/:workflowId', async (req, res) => {
  try {
    const Conversation = req.models.Conversation;
    const Workflow = req.models.Workflow;
    const { workflowId } = req.params;
    const { status, platform, limit = 50, page = 1 } = req.query;

    // Verify workflow exists and user has access
    const workflow = await Workflow.findById(workflowId);
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Workflow not found' });
    }

    // Build query
    const query = { workflowId };
    if (status) query.status = status;
    if (platform) query.platform = platform;

    // Get conversations with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const conversations = await Conversation.find(query)
      .sort({ lastMessageAt: -1 })
      .limit(parseInt(limit))
      .skip(skip)
      .populate('workflowId', 'name description');

    const total = await Conversation.countDocuments(query);

    res.json({
      success: true,
      data: conversations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('[CONVERSATIONS] Error fetching conversations:', error);
    res.status(500).json({ success: false, message: 'Error fetching conversations', error: error.message });
  }
});

// Get a specific conversation with messages
router.get('/:conversationId', async (req, res) => {
  try {
    const Conversation = req.models.Conversation;
    const conversation = await Conversation.findById(req.params.conversationId)
      .populate('workflowId', 'name description');

    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found' });
    }

    res.json({ success: true, data: conversation });
  } catch (error) {
    console.error('[CONVERSATIONS] Error fetching conversation:', error);
    res.status(500).json({ success: false, message: 'Error fetching conversation', error: error.message });
  }
});

// Get conversations by contact ID (for a specific user/contact)
router.get('/contact/:contactId', async (req, res) => {
  try {
    const Conversation = req.models.Conversation;
    const { contactId } = req.params;
    const { workflowId, platform } = req.query;

    const query = { contactId };
    if (workflowId) query.workflowId = workflowId;
    if (platform) query.platform = platform;

    const conversations = await Conversation.find(query)
      .sort({ lastMessageAt: -1 })
      .populate('workflowId', 'name description');

    res.json({ success: true, data: conversations });
  } catch (error) {
    console.error('[CONVERSATIONS] Error fetching contact conversations:', error);
    res.status(500).json({ success: false, message: 'Error fetching conversations', error: error.message });
  }
});

// Create or update conversation (used by workflow executor)
router.post('/', async (req, res) => {
  try {
    const Conversation = req.models.Conversation;
    const { workflowId, platform, contactId, contactName, phoneNumber, message, role = 'user', metadata = {} } = req.body;

    if (!workflowId || !platform || !contactId || !message) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    // Remove tenantId from body if present (not needed in tenant database)
    delete req.body.tenantId;

    // Find or create conversation
    let conversation = await Conversation.findOne({ workflowId, contactId, platform });

    if (!conversation) {
      conversation = new Conversation({
        workflowId,
        platform,
        contactId,
        contactName: contactName || '',
        phoneNumber: phoneNumber || '',
        messages: [],
        metadata
      });
    }

    // Add message
    conversation.messages.push({
      role,
      content: message,
      metadata
    });

    conversation.lastMessageAt = new Date();
    await conversation.save();

    res.json({ success: true, data: conversation });
  } catch (error) {
    console.error('[CONVERSATIONS] Error creating/updating conversation:', error);
    res.status(500).json({ success: false, message: 'Error saving conversation', error: error.message });
  }
});

// Update conversation status
router.put('/:conversationId/status', async (req, res) => {
  try {
    const Conversation = req.models.Conversation;
    const { status } = req.body;
    const conversation = await Conversation.findByIdAndUpdate(
      req.params.conversationId,
      { status },
      { new: true }
    );

    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found' });
    }

    res.json({ success: true, data: conversation });
  } catch (error) {
    console.error('[CONVERSATIONS] Error updating conversation status:', error);
    res.status(500).json({ success: false, message: 'Error updating conversation', error: error.message });
  }
});

// Delete conversation
router.delete('/:conversationId', async (req, res) => {
  try {
    const Conversation = req.models.Conversation;
    const conversation = await Conversation.findByIdAndDelete(req.params.conversationId);

    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found' });
    }

    res.json({ success: true, message: 'Conversation deleted' });
  } catch (error) {
    console.error('[CONVERSATIONS] Error deleting conversation:', error);
    res.status(500).json({ success: false, message: 'Error deleting conversation', error: error.message });
  }
});

module.exports = router;

