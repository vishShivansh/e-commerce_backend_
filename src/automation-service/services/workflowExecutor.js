const axios = require('axios');
const Workflow = require('../models/Workflow');
const { getOpenRouterConfig } = require('./configService');
const {
  ExpressionEvaluator,
  DataTransformer,
  HTTPClient,
  ErrorHandler,
  LoopHandler,
  ScheduleHandler,
  ExecutionHistory
} = require('./workflowUtils');

// Helper function to log messages to conversations
async function logMessageToConversation(workflowId, platform, contactId, contactName, phoneNumber, message, role, metadata = {}) {
  try {
    const backendPort = process.env.PORT || 5000;
    const BACKEND_URL = process.env.BACKEND_URL || `http://localhost:${backendPort}`;
    
    await axios.post(`${BACKEND_URL}/api/conversations`, {
      workflowId,
      platform,
      contactId,
      contactName,
      phoneNumber,
      message,
      role,
      metadata
    });
  } catch (error) {
    console.error('[WORKFLOW] Error logging message to conversation:', error.message);
    // Don't throw - conversation logging is non-critical
  }
}

class WorkflowExecutor {
  constructor() {
    this.executingWorkflows = new Map();
    this.executionHistory = new ExecutionHistory();
    this.httpClient = new HTTPClient();
    this.errorHandler = new ErrorHandler();
    this.loopHandler = new LoopHandler();
    this.scheduleHandler = new ScheduleHandler();
    this.dataTransformer = new DataTransformer();
  }

  /**
   * Execute a workflow
   * @param {Object} workflow - Workflow document
   * @param {Object} triggerData - Data from trigger (e.g., incoming message)
   */
  async execute(workflow, triggerData = {}) {
    if (!workflow.isActive) {
      console.log(`[WORKFLOW] Workflow ${workflow._id} is not active`);
      return { success: false, message: 'Workflow is not active' };
    }

    if (this.executingWorkflows.has(workflow._id)) {
      console.log(`[WORKFLOW] Workflow ${workflow._id} is already executing`);
      return { success: false, message: 'Workflow is already executing' };
    }

    this.executingWorkflows.set(workflow._id, true);

    try {
      const executionResult = {
        success: true,
        steps: [],
        finalResult: null
      };

      // Find trigger node
      const triggerNode = workflow.nodes.find(n => n.type === 'trigger');
      if (!triggerNode) {
        throw new Error('No trigger node found in workflow');
      }

      // Build execution graph
      const executionOrder = this.buildExecutionOrder(workflow.nodes, workflow.edges, triggerNode.id);

      // Execute nodes in order, following condition paths
      let context = { 
        ...triggerData, 
        workflowId: workflow._id,
        // Extract message from trigger data
        message: triggerData.message || triggerData.text || triggerData.body || '',
        // Extract user/recipient info
        from: triggerData.from || triggerData.senderId || triggerData.userId,
        recipientId: triggerData.recipientId || triggerData.from || triggerData.senderId || triggerData.userId,
        phoneNumber: triggerData.phoneNumber || triggerData.to
      };

      // Log incoming message to conversation
      const platform = workflow.triggerType || 'manual';
      const contactId = context.from || context.recipientId || context.phoneNumber || 'unknown';
      const contactName = triggerData.contactName || triggerData.name || '';
      const phoneNumber = context.phoneNumber || context.to || '';
      
      if (context.message) {
        await logMessageToConversation(
          workflow._id,
          platform,
          contactId,
          contactName,
          phoneNumber,
          context.message,
          'user',
          { triggerData }
        );
      }

      const executedNodes = new Set();
      const edgesMap = new Map();
      workflow.edges.forEach(edge => {
        if (!edgesMap.has(edge.source)) {
          edgesMap.set(edge.source, []);
        }
        edgesMap.get(edge.source).push(edge);
      });

      // Execute nodes following the graph, respecting condition paths
      const executeFromNode = async (nodeId) => {
        if (executedNodes.has(nodeId)) return;
        
        const node = workflow.nodes.find(n => n.id === nodeId);
        if (!node) return;

        executedNodes.add(nodeId);

        const stepResult = await this.executeNode(node, context, workflow);
        executionResult.steps.push({
          nodeId: node.id,
          nodeType: node.type,
          result: stepResult
        });

        // Update context with node output
        context = { ...context, [`${node.id}_output`]: stepResult };
        
        // If LLM node, add response to context for action nodes
        if (node.type === 'llm' && stepResult.success && stepResult.response) {
          context.response = stepResult.response;
          context.aiResponse = stepResult.response;
          context.message = stepResult.response; // Also update message for next nodes
          
          // Log AI response to conversation
          const platform = workflow.triggerType || 'manual';
          const contactId = context.from || context.recipientId || context.phoneNumber || 'unknown';
          const contactName = context.contactName || '';
          const phoneNumber = context.phoneNumber || context.to || '';
          
          await logMessageToConversation(
            workflow._id,
            platform,
            contactId,
            contactName,
            phoneNumber,
            stepResult.response,
            'ai',
            { nodeId: node.id, provider: stepResult.provider || 'openrouter' }
          );
        }
        
        // If condition node, add condition result and follow appropriate path
        if (node.type === 'condition') {
          const conditionPassed = stepResult.result === true;
          context.conditionResult = conditionPassed;
          context.conditionPassed = conditionPassed;
          
          // Follow edges based on condition result
          const outgoingEdges = edgesMap.get(nodeId) || [];
          for (const edge of outgoingEdges) {
            // Follow true path if condition passed, false path if failed
            const shouldFollow = (edge.sourceHandle === 'true' && conditionPassed) ||
                                (edge.sourceHandle === 'false' && !conditionPassed) ||
                                !edge.sourceHandle; // No handle means always follow
            
            if (shouldFollow) {
              await executeFromNode(edge.target);
            }
          }
        } else {
          // For non-condition nodes, follow all outgoing edges
          const outgoingEdges = edgesMap.get(nodeId) || [];
          for (const edge of outgoingEdges) {
            await executeFromNode(edge.target);
          }
        }
      };

      // Start execution from trigger
      await executeFromNode(triggerNode.id);

      executionResult.finalResult = context;

      // Update workflow execution stats
      workflow.executionCount += 1;
      workflow.lastExecuted = new Date();
      await workflow.save();

      return executionResult;
    } catch (error) {
      console.error(`[WORKFLOW] Error executing workflow ${workflow._id}:`, error);
      return {
        success: false,
        error: error.message,
        steps: executionResult?.steps || []
      };
    } finally {
      this.executingWorkflows.delete(workflow._id);
    }
  }

  /**
   * Build execution order based on workflow graph
   */
  buildExecutionOrder(nodes, edges, startNodeId) {
    const order = [];
    const visited = new Set();
    const adjacencyList = new Map();

    // Build adjacency list
    edges.forEach(edge => {
      if (!adjacencyList.has(edge.source)) {
        adjacencyList.set(edge.source, []);
      }
      adjacencyList.get(edge.source).push(edge.target);
    });

    // DFS to get execution order
    const dfs = (nodeId) => {
      if (visited.has(nodeId)) return;
      visited.add(nodeId);

      const neighbors = adjacencyList.get(nodeId) || [];
      neighbors.forEach(neighbor => {
        dfs(neighbor);
      });

      order.push(nodeId);
    };

    dfs(startNodeId);
    return order;
  }

  /**
   * Execute a single node
   */
  async executeNode(node, context, workflow) {
    // Initialize expression evaluator with context
    const evaluator = new ExpressionEvaluator(context);
    
    try {
      switch (node.type) {
        case 'trigger':
          return this.executeTrigger(node, context);
        case 'llm':
          return await this.executeLLM(node, context, workflow, evaluator);
        case 'action':
          return await this.executeAction(node, context, evaluator);
        case 'condition':
          return this.executeCondition(node, context, evaluator);
        case 'delay':
          return await this.executeDelay(node);
        case 'http':
          return await this.executeHTTP(node, context, evaluator);
        case 'loop':
          return await this.executeLoop(node, context, evaluator);
        case 'transform':
          return await this.executeTransform(node, context, evaluator);
        case 'variable':
          return await this.executeVariable(node, context, evaluator);
        case 'error':
          return await this.executeError(node, context, evaluator);
        default:
          return { success: false, message: `Unknown node type: ${node.type}` };
      }
    } catch (error) {
      // Record error in execution history
      this.executionHistory.record(
        workflow._id,
        context.executionId || 'unknown',
        { nodeId: node.id, error: this.errorHandler.formatError(error) }
      );
      
      // If error node exists, handle error
      if (node.data.onError === 'continue') {
        return { success: false, error: error.message, continue: true };
      }
      
      throw error;
    }
  }

  /**
   * Execute trigger node
   */
  executeTrigger(node, context) {
    return {
      success: true,
      triggerType: node.data.triggerType || 'manual',
      data: context
    };
  }

  /**
   * Execute LLM node - Generate AI response
   */
  async executeLLM(node, context, workflow) {
    try {
      const llmConfig = workflow.llmConfig || {};
      // Evaluate expressions in user message and system prompt
      const userMessage = evaluator ? evaluator.evaluate(context.message || context.text || '', context) : (context.message || context.text || '');
      const systemPrompt = evaluator ? evaluator.evaluate(node.data.prompt || llmConfig.systemPrompt || 'You are a helpful customer service assistant.', context) : (node.data.prompt || llmConfig.systemPrompt || 'You are a helpful customer service assistant.');

      // Check if there's a matching response template
      const template = workflow.responseTemplates?.find(t => 
        userMessage.toLowerCase().includes(t.keyword.toLowerCase())
      );

      if (template && !template.useLLM) {
        return {
          success: true,
          response: template.response,
          source: 'template'
        };
      }

      // Use LLM to generate response
      let response;
      
      // OpenRouter support - Always uses global config from AI Configuration Manager
      if (llmConfig.provider === 'openrouter') {
        const openRouterConfig = await getOpenRouterConfig();
        
        if (!openRouterConfig.apiKey) {
          throw new Error('OpenRouter API key not configured in AI Configuration Manager. Please configure it in Admin Panel → AI Configuration → OpenRouter (LLM)');
        }

        response = await this.callOpenRouter({
          apiKey: openRouterConfig.apiKey,
          baseUrl: openRouterConfig.baseUrl,
          model: openRouterConfig.defaultModel,
          organizationId: openRouterConfig.organizationId,
          systemPrompt: systemPrompt,
          temperature: llmConfig.temperature || 0.7,
          maxTokens: llmConfig.maxTokens || 500
        }, userMessage, context);
        
        return {
          success: true,
          response: response,
          source: 'llm',
          provider: 'openrouter'
        };
      }
      // OpenAI direct support
      else if (llmConfig.provider === 'openai' && llmConfig.apiKey) {
        response = await this.callOpenAI(llmConfig, userMessage, context);
        return {
          success: true,
          response: response,
          source: 'llm',
          provider: 'openai'
        };
      }

      // Fallback to template or default
      if (template) {
        return {
          success: true,
          response: template.response,
          source: 'template'
        };
      }

      return {
        success: false,
        message: 'LLM not configured or no matching template'
      };
    } catch (error) {
      console.error('[WORKFLOW] LLM execution error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Call OpenRouter API - Always uses global config from AI Configuration Manager
   */
  async callOpenRouter(config, userMessage, context) {
    const messages = [
      { role: 'system', content: config.systemPrompt },
      { role: 'user', content: userMessage }
    ];

    const headers = {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_HTTP_REFERER || 'https://shilpani.com',
      'X-Title': 'Shilpani Workflow Automation'
    };

    if (config.organizationId) {
      headers['X-Organization-Id'] = config.organizationId;
    }

    try {
      const response = await axios.post(
        `${config.baseUrl}/chat/completions`,
        {
          model: config.model || 'openai/gpt-3.5-turbo',
          messages: messages,
          temperature: config.temperature || 0.7,
          max_tokens: config.maxTokens || 500
        },
        { headers }
      );

      return response.data.choices[0]?.message?.content || 'No response generated';
    } catch (error) {
      console.error('[WORKFLOW] OpenRouter API error:', error.response?.data || error.message);
      throw new Error(`OpenRouter API error: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Call OpenAI API
   */
  async callOpenAI(config, userMessage, context) {
    const systemPrompt = config.systemPrompt || 'You are a helpful customer service assistant.';
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ];

    try {
      const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: config.model || 'gpt-3.5-turbo',
          messages: messages,
          temperature: config.temperature || 0.7,
          max_tokens: config.maxTokens || 500
        },
        {
          headers: {
            'Authorization': `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data.choices[0]?.message?.content || 'No response generated';
    } catch (error) {
      console.error('[WORKFLOW] OpenAI API error:', error.response?.data || error.message);
      throw new Error(`OpenAI API error: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Execute action node (e.g., send message)
   */
  async executeAction(node, context) {
    const actionType = node.data.actionType || 'send_message';
    const platform = node.data.platform || 'whatsapp';

    try {
      const automationServicePort = process.env.AUTOMATION_SERVICE_PORT || 5001;
      const AUTOMATION_SERVICE_URL = `http://localhost:${automationServicePort}`;

      // Get message content - prioritize LLM response, then node message, then context message
      // Evaluate expressions in message content
      const rawMessage = context.response || context.aiResponse || node.data.message || node.data.postContent || context.message || '';
      const messageContent = evaluator ? evaluator.evaluate(rawMessage, context) : rawMessage;

      switch (actionType) {
        case 'send_message':
        case 'send_whatsapp':
          if (platform === 'whatsapp') {
            const response = await axios.post(
              `${AUTOMATION_SERVICE_URL}/api/whatsapp/send-message`,
              {
                to: context.phoneNumber || context.to || context.from,
                message: messageContent
              }
            );
            
            // Log sent message to conversation
            const whatsappPlatform = 'whatsapp';
            const whatsappContactId = context.from || context.recipientId || context.phoneNumber || 'unknown';
            const whatsappContactName = context.contactName || '';
            const whatsappPhoneNumber = context.phoneNumber || context.to || context.from || '';
            
            await logMessageToConversation(
              context.workflowId,
              whatsappPlatform,
              whatsappContactId,
              whatsappContactName,
              whatsappPhoneNumber,
              messageContent,
              'ai',
              { actionType, nodeId: node.id }
            );
            
            return { success: true, result: response.data, message: 'Message sent via WhatsApp' };
          }
          break;

        case 'send_facebook_post':
          const fbResponse = await axios.post(
            `${AUTOMATION_SERVICE_URL}/api/meta/facebook/post`,
            {
              message: messageContent,
              imageUrl: node.data.imageUrl
            }
          );
          return { success: true, result: fbResponse.data, message: 'Post published on Facebook' };

        case 'send_instagram_post':
          const igResponse = await axios.post(
            `${AUTOMATION_SERVICE_URL}/api/meta/instagram/post`,
            {
              imageUrl: node.data.imageUrl,
              caption: messageContent
            }
          );
          return { success: true, result: igResponse.data, message: 'Post published on Instagram' };
        
        // Send direct message to Instagram
        case 'send_instagram_message':
          const igMessageResponse = await axios.post(
            `${AUTOMATION_SERVICE_URL}/api/meta/instagram/message`,
            {
              recipientId: context.recipientId || context.from || context.userId,
              message: messageContent
            }
          );
          
          // Log sent message to conversation
          const instagramPlatform = 'instagram';
          const instagramContactId = context.recipientId || context.from || context.userId || 'unknown';
          const instagramContactName = context.contactName || '';
          
          await logMessageToConversation(
            context.workflowId,
            instagramPlatform,
            instagramContactId,
            instagramContactName,
            '',
            messageContent,
            'ai',
            { actionType, nodeId: node.id }
          );
          
          return { success: true, result: igMessageResponse.data, message: 'Message sent via Instagram' };
        
        // Send direct message to Facebook
        case 'send_facebook_message':
          const fbMessageResponse = await axios.post(
            `${AUTOMATION_SERVICE_URL}/api/meta/facebook/message`,
            {
              recipientId: context.recipientId || context.from || context.userId,
              message: messageContent
            }
          );
          
          // Log sent message to conversation
          const facebookPlatform = 'facebook';
          const facebookContactId = context.recipientId || context.from || context.userId || 'unknown';
          const facebookContactName = context.contactName || '';
          
          await logMessageToConversation(
            context.workflowId,
            facebookPlatform,
            facebookContactId,
            facebookContactName,
            '',
            messageContent,
            'ai',
            { actionType, nodeId: node.id }
          );
          
          return { success: true, result: fbMessageResponse.data, message: 'Message sent via Facebook' };

        default:
          return { success: false, message: `Unknown action type: ${actionType}` };
      }
      
      // If platform is specified but action type doesn't match, try to send message based on platform
      if (platform === 'instagram' && !messageContent) {
        return { success: false, message: 'No message content available to send' };
      }
      if (platform === 'facebook' && !messageContent) {
        return { success: false, message: 'No message content available to send' };
      }
      
      return { success: false, message: `Action type ${actionType} not fully implemented for platform ${platform}` };
    } catch (error) {
      console.error('[WORKFLOW] Action execution error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Execute condition node
   */
  executeCondition(node, context) {
    const condition = node.data.condition || 'if/else';
    const conditionName = node.data.conditionName || 'Condition';
    const isActive = node.data.isActive !== false;
    
    if (!isActive) {
      return {
        success: true,
        condition: condition,
        result: false,
        message: 'Condition node is inactive, defaulting to false path'
      };
    }
    
    // Evaluate condition - use expression evaluator if available
    let result;
    if (conditionExpression && evaluator) {
      try {
        const evaluated = evaluator.evaluate(conditionExpression, context);
        result = evaluated === true || evaluated === 'true' || evaluated === 1 || evaluated === '1';
      } catch (error) {
        console.error('[WORKFLOW] Error evaluating condition expression:', error);
        result = this.evaluateCondition(condition, conditionName, context);
      }
    } else {
      result = this.evaluateCondition(condition, conditionName, context);
    }
    
    return {
      success: true,
      condition: condition,
      conditionName: conditionName,
      result: result,
      message: result ? 'Condition passed' : 'Condition failed'
    };
  }

  /**
   * Evaluate condition - Enhanced with greeting, product questions, etc.
   */
  evaluateCondition(condition, conditionName, context) {
    const message = (context.message || context.text || '').toLowerCase().trim();
    
    // If condition name contains keywords, use intelligent matching
    if (conditionName.toLowerCase().includes('greeting')) {
      const greetingKeywords = ['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening', 'namaste', 'namaskar'];
      return greetingKeywords.some(keyword => message.includes(keyword));
    }
    
    if (conditionName.toLowerCase().includes('product') || conditionName.toLowerCase().includes('question')) {
      const productKeywords = ['product', 'item', 'price', 'cost', 'buy', 'purchase', 'order', 'available', 'stock', 'what is', 'tell me about', 'show me', 'details'];
      return productKeywords.some(keyword => message.includes(keyword));
    }
    
    // Default condition evaluation
    if (condition.includes('contains')) {
      const keyword = condition.split('contains')[1]?.trim();
      return message.includes(keyword.toLowerCase());
    }
    
    if (condition.includes('starts with')) {
      const keyword = condition.split('starts with')[1]?.trim();
      return message.startsWith(keyword.toLowerCase());
    }
    
    if (condition.includes('equals')) {
      const keyword = condition.split('equals')[1]?.trim();
      return message === keyword.toLowerCase();
    }
    
    // If/else condition - default to true (pass through)
    if (condition === 'if/else' || condition === 'if') {
      // Check if message is not empty
      return message.length > 0;
    }
    
    // Default: return true to allow flow to continue
    return true;
  }

  /**
   * Execute delay node
   */
  async executeDelay(node) {
    const delaySeconds = parseInt(node.data.delay) || 0;
    await new Promise(resolve => setTimeout(resolve, delaySeconds * 1000));
    return {
      success: true,
      delay: delaySeconds
    };
  }

  /**
   * Handle incoming webhook/trigger
   */
  async handleTrigger(triggerType, triggerData) {
    try {
      const workflows = await Workflow.find({
        isActive: true,
        triggerType: triggerType
      });

      const results = [];
      for (const workflow of workflows) {
        const result = await this.execute(workflow, triggerData);
        results.push({
          workflowId: workflow._id,
          workflowName: workflow.name,
          result
        });
      }

      return results;
    } catch (error) {
      console.error('[WORKFLOW] Trigger handling error:', error);
      throw error;
    }
  }
}

module.exports = new WorkflowExecutor();

