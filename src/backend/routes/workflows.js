const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { checkModuleAccess } = require('../middleware/moduleAccess');
const router = express.Router();

// All routes require authentication, tenant context, database switching, subscription check, and module access
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
router.use(checkModuleAccess('WORKFLOWS')); // Check if WORKFLOWS module is enabled
router.use(authorize('admin', 'tenant_admin'));

// @route   GET /api/workflows
// @desc    Get all workflows
// @access  Private/Admin
router.get('/', async (req, res) => {
  try {
    const Workflow = req.models.Workflow;
    const workflows = await Workflow.find({ createdBy: req.user.id }).sort({ createdAt: -1 });
    res.json({
      success: true,
      count: workflows.length,
      data: workflows
    });
  } catch (error) {
    console.error('Error fetching workflows:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/workflows/:id
// @desc    Get single workflow
// @access  Private/Admin
router.get('/:id', async (req, res) => {
  try {
    const Workflow = req.models.Workflow;
    const workflow = await Workflow.findOne({
      _id: req.params.id,
      createdBy: req.user.id
    });

    if (!workflow) {
      return res.status(404).json({
        success: false,
        message: 'Workflow not found'
      });
    }

    res.json({
      success: true,
      data: workflow
    });
  } catch (error) {
    console.error('Error fetching workflow:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/workflows
// @desc    Create new workflow
// @access  Private/Admin
router.post('/', async (req, res) => {
  try {
    const Workflow = req.models.Workflow;
    const { name, description, nodes, edges, triggerType, triggerConfig, llmConfig, responseTemplates } = req.body;

    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;

    const workflow = await Workflow.create({
      name,
      description,
      nodes: nodes || [],
      edges: edges || [],
      triggerType: triggerType || 'manual',
      triggerConfig: triggerConfig || {},
      llmConfig: llmConfig || {},
      responseTemplates: responseTemplates || [],
      createdBy: req.user.id
      // NO tenantId - data isolated by database
    });

    res.status(201).json({
      success: true,
      message: 'Workflow created successfully',
      data: workflow
    });
  } catch (error) {
    console.error('Error creating workflow:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/workflows/:id
// @desc    Update workflow
// @access  Private/Admin
router.put('/:id', async (req, res) => {
  try {
    const Workflow = req.models.Workflow;
    // Remove tenantId from body (not needed in tenant database)
    delete req.body.tenantId;
    
    const workflow = await Workflow.findOne({
      _id: req.params.id,
      createdBy: req.user.id
    });

    if (!workflow) {
      return res.status(404).json({
        success: false,
        message: 'Workflow not found'
      });
    }

    const { name, description, nodes, edges, isActive, triggerType, triggerConfig, llmConfig, responseTemplates } = req.body;

    if (name) workflow.name = name;
    if (description !== undefined) workflow.description = description;
    if (nodes) workflow.nodes = nodes;
    if (edges) workflow.edges = edges;
    if (isActive !== undefined) workflow.isActive = isActive;
    if (triggerType) workflow.triggerType = triggerType;
    if (triggerConfig) workflow.triggerConfig = triggerConfig;
    if (llmConfig) workflow.llmConfig = llmConfig;
    if (responseTemplates) workflow.responseTemplates = responseTemplates;

    await workflow.save();

    res.json({
      success: true,
      message: 'Workflow updated successfully',
      data: workflow
    });
  } catch (error) {
    console.error('Error updating workflow:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   DELETE /api/workflows/:id
// @desc    Delete workflow
// @access  Private/Admin
router.delete('/:id', async (req, res) => {
  try {
    const Workflow = req.models.Workflow;
    const workflow = await Workflow.findOne({
      _id: req.params.id,
      createdBy: req.user.id
    });

    if (!workflow) {
      return res.status(404).json({
        success: false,
        message: 'Workflow not found'
      });
    }

    await workflow.deleteOne();

    res.json({
      success: true,
      message: 'Workflow deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting workflow:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   POST /api/workflows/:id/execute
// @desc    Manually execute workflow
// @access  Private/Admin
router.post('/:id/execute', async (req, res) => {
  try {
    const Workflow = req.models.Workflow;
    const workflow = await Workflow.findOne({
      _id: req.params.id,
      createdBy: req.user.id
    });

    if (!workflow) {
      return res.status(404).json({
        success: false,
        message: 'Workflow not found'
      });
    }

    // Execute workflow (this will be handled by the workflow execution service)
    // For now, just increment execution count
    workflow.executionCount += 1;
    workflow.lastExecuted = new Date();
    await workflow.save();

    res.json({
      success: true,
      message: 'Workflow execution initiated',
      data: {
        executionCount: workflow.executionCount,
        lastExecuted: workflow.lastExecuted
      }
    });
  } catch (error) {
    console.error('Error executing workflow:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

module.exports = router;

