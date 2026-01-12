// Re-export the Workflow model from main backend
// In production, you might want to share the model or use a shared database
const mongoose = require('mongoose');

const workflowNodeSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: { type: String, required: true, enum: ['trigger', 'action', 'llm', 'condition', 'delay', 'webhook'] },
  position: {
    x: { type: Number, required: true },
    y: { type: Number, required: true }
  },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  label: { type: String, default: '' }
}, { _id: false });

const workflowEdgeSchema = new mongoose.Schema({
  id: { type: String, required: true },
  source: { type: String, required: true },
  target: { type: String, required: true },
  sourceHandle: { type: String, default: null },
  targetHandle: { type: String, default: null },
  label: { type: String, default: '' }
}, { _id: false });

const workflowSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  nodes: { type: [workflowNodeSchema], default: [] },
  edges: { type: [workflowEdgeSchema], default: [] },
  isActive: { type: Boolean, default: false },
  triggerType: {
    type: String,
    enum: ['whatsapp', 'instagram', 'facebook', 'webhook', 'schedule', 'manual'],
    default: 'manual'
  },
  triggerConfig: { type: mongoose.Schema.Types.Mixed, default: {} },
  llmConfig: {
    provider: { type: String, enum: ['openai', 'anthropic', 'google', 'custom'], default: 'openai' },
    model: { type: String, default: 'gpt-3.5-turbo' },
    apiKey: { type: String, default: '' },
    temperature: { type: Number, default: 0.7, min: 0, max: 2 },
    maxTokens: { type: Number, default: 500 },
    systemPrompt: { type: String, default: 'You are a helpful customer service assistant.' }
  },
  responseTemplates: [{
    keyword: { type: String, required: true },
    response: { type: String, required: true },
    useLLM: { type: Boolean, default: false },
    llmPrompt: { type: String, default: '' }
  }],
  executionCount: { type: Number, default: 0 },
  lastExecuted: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

workflowSchema.index({ isActive: 1, triggerType: 1 });
workflowSchema.index({ createdBy: 1 });

module.exports = mongoose.models.Workflow || mongoose.model('Workflow', workflowSchema);

