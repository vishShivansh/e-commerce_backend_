/**
 * Workflow Utility Functions
 * Provides data transformation, expression evaluation, variable management, and more
 */

/**
 * Expression Evaluator - Evaluates expressions like {{variable.field}} or {{$json.data}}
 */
class ExpressionEvaluator {
  constructor(context = {}) {
    this.context = context;
    this.variables = context.variables || {};
  }

  /**
   * Evaluate an expression string
   * Supports: {{variable}}, {{$json.field}}, {{$node["NodeName"].json.field}}, {{Math.max(1,2)}}
   */
  evaluate(expression, additionalContext = {}) {
    if (typeof expression !== 'string') {
      return expression;
    }

    // Merge additional context
    const fullContext = { ...this.context, ...additionalContext };

    try {
      // Replace {{...}} patterns
      return expression.replace(/\{\{([^}]+)\}\}/g, (match, expr) => {
        const trimmed = expr.trim();
        
        // Handle $json references
        if (trimmed.startsWith('$json.')) {
          const path = trimmed.substring(6);
          return this.getNestedValue(fullContext.json || fullContext, path);
        }

        // Handle $node references
        if (trimmed.startsWith('$node[')) {
          const nodeMatch = trimmed.match(/\$node\["([^"]+)"\]\.json\.(.+)/);
          if (nodeMatch) {
            const nodeName = nodeMatch[1];
            const path = nodeMatch[2];
            const nodeData = fullContext[`${nodeName}_output`] || fullContext[`node_${nodeName}`];
            return this.getNestedValue(nodeData?.json || nodeData, path);
          }
        }

        // Handle $variables references
        if (trimmed.startsWith('$variables.')) {
          const varName = trimmed.substring(11);
          return this.variables[varName] || '';
        }

        // Handle $env references
        if (trimmed.startsWith('$env.')) {
          const envName = trimmed.substring(5);
          return process.env[envName] || '';
        }

        // Handle function calls (e.g., Math.max, Date.now)
        if (trimmed.includes('(')) {
          return this.evaluateFunction(trimmed, fullContext);
        }

        // Direct variable access
        if (this.variables[trimmed] !== undefined) {
          return this.variables[trimmed];
        }

        // Try to get from context
        return this.getNestedValue(fullContext, trimmed);
      });
    } catch (error) {
      console.error('[EXPRESSION] Error evaluating expression:', error);
      return expression; // Return original if evaluation fails
    }
  }

  /**
   * Get nested value from object using dot notation
   */
  getNestedValue(obj, path) {
    if (!obj || !path) return '';
    return path.split('.').reduce((current, prop) => current?.[prop], obj) || '';
  }

  /**
   * Evaluate function calls in expressions
   */
  evaluateFunction(expression, context) {
    try {
      // Extract function name and arguments
      const match = expression.match(/(\w+)\((.*)\)/);
      if (!match) return expression;

      const funcName = match[1];
      const argsStr = match[2];
      
      // Parse arguments (supports strings, numbers, and expressions)
      const args = argsStr.split(',').map(arg => {
        const trimmed = arg.trim();
        // If it's a quoted string, return as string
        if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || 
            (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
          return trimmed.slice(1, -1);
        }
        // If it's a number
        if (!isNaN(trimmed)) {
          return Number(trimmed);
        }
        // Otherwise evaluate as expression
        return this.evaluate(trimmed, context);
      });

      // Execute function (only allow safe functions)
      const safeFunctions = {
        Math: Math,
        Date: Date,
        String: String,
        Number: Number,
        parseInt: parseInt,
        parseFloat: parseFloat,
        JSON: JSON,
        Array: Array
      };

      if (funcName.includes('.')) {
        const [objName, method] = funcName.split('.');
        if (safeFunctions[objName] && safeFunctions[objName][method]) {
          return safeFunctions[objName][method](...args);
        }
      } else if (safeFunctions[funcName]) {
        return safeFunctions[funcName](...args);
      }

      return expression;
    } catch (error) {
      console.error('[EXPRESSION] Error evaluating function:', error);
      return expression;
    }
  }

  /**
   * Set a variable
   */
  setVariable(name, value) {
    this.variables[name] = value;
    this.context.variables = this.variables;
  }

  /**
   * Get a variable
   */
  getVariable(name) {
    return this.variables[name];
  }

  /**
   * Get all variables
   */
  getVariables() {
    return { ...this.variables };
  }
}

/**
 * Data Transformation Utilities
 */
class DataTransformer {
  /**
   * Transform data using mapping rules
   * @param {Object} data - Input data
   * @param {Object} mapping - Field mapping { outputField: "inputField" or expression }
   * @param {ExpressionEvaluator} evaluator - Expression evaluator
   */
  transform(data, mapping, evaluator) {
    const result = {};
    
    for (const [outputField, inputExpression] of Object.entries(mapping)) {
      result[outputField] = evaluator.evaluate(inputExpression, { json: data });
    }
    
    return result;
  }

  /**
   * Filter array based on condition
   */
  filterArray(array, condition, evaluator) {
    if (!Array.isArray(array)) return [];
    
    return array.filter(item => {
      const result = evaluator.evaluate(condition, { json: item });
      return result === true || result === 'true' || result === 1;
    });
  }

  /**
   * Map array to new structure
   */
  mapArray(array, mapping, evaluator) {
    if (!Array.isArray(array)) return [];
    
    return array.map(item => {
      return this.transform(item, mapping, evaluator);
    });
  }

  /**
   * Sort array
   */
  sortArray(array, sortBy, order = 'asc') {
    if (!Array.isArray(array)) return [];
    
    const sorted = [...array].sort((a, b) => {
      const aVal = this.getNestedValue(a, sortBy);
      const bVal = this.getNestedValue(b, sortBy);
      
      if (aVal < bVal) return order === 'asc' ? -1 : 1;
      if (aVal > bVal) return order === 'asc' ? 1 : -1;
      return 0;
    });
    
    return sorted;
  }

  /**
   * Get nested value
   */
  getNestedValue(obj, path) {
    if (!obj || !path) return null;
    return path.split('.').reduce((current, prop) => current?.[prop], obj);
  }

  /**
   * Set nested value
   */
  setNestedValue(obj, path, value) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    const target = keys.reduce((current, key) => {
      if (!current[key]) current[key] = {};
      return current[key];
    }, obj);
    target[lastKey] = value;
    return obj;
  }

  /**
   * Merge objects
   */
  merge(...objects) {
    return Object.assign({}, ...objects);
  }

  /**
   * Flatten nested object
   */
  flatten(obj, prefix = '', result = {}) {
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
          this.flatten(obj[key], newKey, result);
        } else {
          result[newKey] = obj[key];
        }
      }
    }
    return result;
  }
}

/**
 * HTTP Request Utilities
 */
class HTTPClient {
  /**
   * Make HTTP request
   */
  async request(config) {
    const axios = require('axios');
    
    const {
      method = 'GET',
      url,
      headers = {},
      body,
      params,
      timeout = 30000,
      auth,
      responseType = 'json'
    } = config;

    try {
      const response = await axios({
        method: method.toUpperCase(),
        url,
        headers,
        data: body,
        params,
        timeout,
        auth,
        responseType
      });

      return {
        success: true,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        data: response.data,
        json: response.data // Alias for compatibility
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        json: error.response?.data
      };
    }
  }

  /**
   * GET request
   */
  async get(url, config = {}) {
    return this.request({ ...config, method: 'GET', url });
  }

  /**
   * POST request
   */
  async post(url, body, config = {}) {
    return this.request({ ...config, method: 'POST', url, body });
  }

  /**
   * PUT request
   */
  async put(url, body, config = {}) {
    return this.request({ ...config, method: 'PUT', url, body });
  }

  /**
   * DELETE request
   */
  async delete(url, config = {}) {
    return this.request({ ...config, method: 'DELETE', url });
  }
}

/**
 * Error Handler Utilities
 */
class ErrorHandler {
  /**
   * Handle error with retry logic
   */
  async withRetry(fn, options = {}) {
    const {
      maxRetries = 3,
      retryDelay = 1000,
      retryOn = (error) => true,
      onRetry = null
    } = options;

    let lastError;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        
        if (attempt < maxRetries && retryOn(error)) {
          if (onRetry) {
            onRetry(error, attempt + 1);
          }
          await this.delay(retryDelay * Math.pow(2, attempt)); // Exponential backoff
          continue;
        }
        
        throw error;
      }
    }
    
    throw lastError;
  }

  /**
   * Delay helper
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Format error for logging
   */
  formatError(error) {
    return {
      message: error.message,
      stack: error.stack,
      name: error.name,
      code: error.code,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Loop Utilities
 */
class LoopHandler {
  /**
   * Iterate over array
   */
  async iterateArray(array, callback, options = {}) {
    const {
      continueOnError = false,
      maxIterations = null
    } = options;

    if (!Array.isArray(array)) {
      throw new Error('Input must be an array');
    }

    const results = [];
    const limit = maxIterations ? Math.min(maxIterations, array.length) : array.length;

    for (let i = 0; i < limit; i++) {
      try {
        const result = await callback(array[i], i, array);
        results.push({ success: true, index: i, data: result });
      } catch (error) {
        if (continueOnError) {
          results.push({ success: false, index: i, error: error.message });
          continue;
        }
        throw error;
      }
    }

    return results;
  }

  /**
   * Iterate over object
   */
  async iterateObject(obj, callback, options = {}) {
    const {
      continueOnError = false
    } = options;

    if (typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Input must be an object');
    }

    const results = [];
    const keys = Object.keys(obj);

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      try {
        const result = await callback(obj[key], key, obj);
        results.push({ success: true, key, data: result });
      } catch (error) {
        if (continueOnError) {
          results.push({ success: false, key, error: error.message });
          continue;
        }
        throw error;
      }
    }

    return results;
  }

  /**
   * While loop
   */
  async whileLoop(condition, callback, options = {}) {
    const {
      maxIterations = 1000,
      delayBetweenIterations = 0
    } = options;

    let iterations = 0;
    const results = [];

    while (iterations < maxIterations) {
      const shouldContinue = typeof condition === 'function' 
        ? await condition() 
        : condition;

      if (!shouldContinue) break;

      try {
        const result = await callback(iterations);
        results.push({ success: true, iteration: iterations, data: result });
      } catch (error) {
        results.push({ success: false, iteration: iterations, error: error.message });
        break;
      }

      iterations++;

      if (delayBetweenIterations > 0) {
        await new Promise(resolve => setTimeout(resolve, delayBetweenIterations));
      }
    }

    return results;
  }
}

/**
 * Schedule Utilities
 */
class ScheduleHandler {
  /**
   * Parse cron expression
   */
  parseCron(cronExpression) {
    // Basic validation
    const parts = cronExpression.split(' ');
    if (parts.length !== 5) {
      throw new Error('Invalid cron expression. Must have 5 parts: minute hour day month weekday');
    }
    return cronExpression;
  }

  /**
   * Calculate next execution time from cron
   */
  getNextExecution(cronExpression) {
    // This is a simplified version - in production, use a proper cron parser
    // For now, return a Date object
    return new Date(Date.now() + 60000); // Default to 1 minute from now
  }

  /**
   * Check if cron should execute now
   */
  shouldExecute(cronExpression, lastExecution) {
    // Simplified check - in production, use proper cron evaluation
    // This would need a proper cron parser library
    return true; // Placeholder
  }
}

/**
 * Execution History Manager
 */
class ExecutionHistory {
  constructor() {
    this.history = new Map();
    this.maxHistorySize = 1000;
  }

  /**
   * Record execution
   */
  record(workflowId, executionId, data) {
    if (!this.history.has(workflowId)) {
      this.history.set(workflowId, []);
    }

    const workflowHistory = this.history.get(workflowId);
    workflowHistory.push({
      executionId,
      timestamp: new Date().toISOString(),
      ...data
    });

    // Limit history size
    if (workflowHistory.length > this.maxHistorySize) {
      workflowHistory.shift();
    }
  }

  /**
   * Get execution history
   */
  getHistory(workflowId, limit = 50) {
    const workflowHistory = this.history.get(workflowId) || [];
    return workflowHistory.slice(-limit);
  }

  /**
   * Get specific execution
   */
  getExecution(workflowId, executionId) {
    const workflowHistory = this.history.get(workflowId) || [];
    return workflowHistory.find(exec => exec.executionId === executionId);
  }

  /**
   * Clear history
   */
  clearHistory(workflowId) {
    if (workflowId) {
      this.history.delete(workflowId);
    } else {
      this.history.clear();
    }
  }
}

module.exports = {
  ExpressionEvaluator,
  DataTransformer,
  HTTPClient,
  ErrorHandler,
  LoopHandler,
  ScheduleHandler,
  ExecutionHistory
};

