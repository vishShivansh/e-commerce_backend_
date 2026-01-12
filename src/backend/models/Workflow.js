const mongoose = require('mongoose');

const workflowNodeSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: ['trigger', 'action', 'llm', 'condition', 'delay', 'webhook', 'http', 'loop', 'schedule', 'error', 'transform', 'variable']
  },
  position: {
    x: { type: Number, required: true },
    y: { type: Number, required: true }
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  label: {
    type: String,
    default: ''
  }
}, { _id: false });

const workflowEdgeSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  source: {
    type: String,
    required: true
  },
  target: {
    type: String,
    required: true
  },
  sourceHandle: {
    type: String,
    default: null
  },
  targetHandle: {
    type: String,
    default: null
  },
  label: {
    type: String,
    default: ''
  }
}, { _id: false });

const workflowSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a workflow name'],
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  nodes: {
    type: [workflowNodeSchema],
    default: []
  },
  edges: {
    type: [workflowEdgeSchema],
    default: []
  },
  isActive: {
    type: Boolean,
    default: false
  },
  triggerType: {
    type: String,
    enum: ['whatsapp', 'instagram', 'facebook', 'webhook', 'schedule', 'manual', 'cron', 'interval'],
    default: 'manual'
  },
  triggerConfig: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // LLM Configuration for automated replies
  llmConfig: {
    provider: {
      type: String,
      enum: ['openrouter', 'openai', 'anthropic', 'google', 'custom'],
      default: 'openrouter'
    },
    models: {
      type: [String],
      default: []
    },
    model: {
      type: String,
      default: ''
    },
    apiKey: {
      type: String,
      default: ''
    },
    temperature: {
      type: Number,
      default: 0.7,
      min: 0,
      max: 2
    },
    maxTokens: {
      type: Number,
      default: 500
    },
    systemPrompt: {
      type: String,
      default: 'You are a helpful customer service assistant. Respond professionally and helpfully to customer inquiries.'
    },
    useGlobalConfig: {
      type: Boolean,
      default: true
    }
  },
  // Response templates for specific user messages
  responseTemplates: [{
    keyword: {
      type: String,
      required: true
    },
    response: {
      type: String,
      required: true
    },
    useLLM: {
      type: Boolean,
      default: false
    },
    llmPrompt: {
      type: String,
      default: ''
    }
  }],
  executionCount: {
    type: Number,
    default: 0
  },
  lastExecuted: {
    type: Date,
    default: null
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  }
}, {
  timestamps: true
});

// Compound indexes for tenant queries
workflowSchema.index({ tenantId: 1, isActive: 1, triggerType: 1 });
workflowSchema.index({ tenantId: 1, createdBy: 1 });

module.exports = mongoose.model('Workflow', workflowSchema);

