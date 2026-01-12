const express = require('express');
const router = express.Router();
const WorkflowExecutor = require('../services/workflowExecutor');

const executor = new WorkflowExecutor();

/**
 * Execute a workflow
 */
router.post('/execute', async (req, res) => {
  try {
    const { workflowId, triggerData } = req.body;
    
    if (!workflowId) {
      return res.status(400).json({ success: false, message: 'Workflow ID is required' });
    }

    // Fetch workflow from main backend
    const axios = require('axios');
    const backendPort = process.env.PORT || 5000;
    const BACKEND_URL = process.env.BACKEND_URL || `http://localhost:${backendPort}`;
    
    const workflowResponse = await axios.get(`${BACKEND_URL}/api/workflows/${workflowId}`, {
      headers: { Authorization: req.headers.authorization }
    });

    if (!workflowResponse.data.success) {
      return res.status(404).json({ success: false, message: 'Workflow not found' });
    }

    const workflow = workflowResponse.data.data;
    const result = await executor.execute(workflow, triggerData || {});

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('[WORKFLOW] Execution error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error executing workflow',
      error: error.message 
    });
  }
});

/**
 * Get execution history for a workflow
 */
router.get('/:workflowId/history', async (req, res) => {
  try {
    const { workflowId } = req.params;
    const { limit = 50 } = req.query;
    
    const history = executor.executionHistory.getHistory(workflowId, parseInt(limit));
    
    res.json({ success: true, data: history });
  } catch (error) {
    console.error('[WORKFLOW] History fetch error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching execution history',
      error: error.message 
    });
  }
});

/**
 * Get specific execution details
 */
router.get('/:workflowId/execution/:executionId', async (req, res) => {
  try {
    const { workflowId, executionId } = req.params;
    
    const execution = executor.executionHistory.getExecution(workflowId, executionId);
    
    if (!execution) {
      return res.status(404).json({ success: false, message: 'Execution not found' });
    }
    
    res.json({ success: true, data: execution });
  } catch (error) {
    console.error('[WORKFLOW] Execution fetch error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching execution',
      error: error.message 
    });
  }
});

module.exports = router;
