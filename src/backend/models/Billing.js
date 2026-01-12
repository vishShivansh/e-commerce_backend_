const mongoose = require('mongoose');

const billingSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  invoiceNumber: {
    type: String,
    unique: true,
    required: true
  },
  plan: {
    type: String,
    enum: ['free', 'basic', 'pro', 'enterprise'],
    required: true
  },
  billingCycle: {
    type: String,
    enum: ['monthly', 'yearly'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    default: 'INR',
    enum: ['INR', 'USD', 'EUR']
  },
  status: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded', 'cancelled'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['razorpay', 'stripe', 'manual', 'free'],
    default: 'razorpay'
  },
  // Razorpay payment details
  razorpayOrderId: {
    type: String
  },
  razorpayPaymentId: {
    type: String
  },
  razorpaySignature: {
    type: String
  },
  // Stripe payment details
  stripePaymentIntentId: {
    type: String
  },
  stripeSubscriptionId: {
    type: String
  },
  // Subscription period
  periodStart: {
    type: Date,
    required: true
  },
  periodEnd: {
    type: Date,
    required: true
  },
  // Payment dates
  paidAt: {
    type: Date
  },
  dueDate: {
    type: Date,
    required: true
  },
  // Invoice details
  items: [{
    description: String,
    quantity: Number,
    unitPrice: Number,
    total: Number
  }],
  subtotal: {
    type: Number,
    required: true
  },
  tax: {
    type: Number,
    default: 0
  },
  discount: {
    type: Number,
    default: 0
  },
  total: {
    type: Number,
    required: true
  },
  // Metadata
  notes: {
    type: String
  },
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// Generate invoice number
billingSchema.statics.generateInvoiceNumber = async function() {
  const prefix = 'INV';
  const year = new Date().getFullYear();
  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  
  // Find the last invoice for this month
  const lastInvoice = await this.findOne({
    invoiceNumber: new RegExp(`^${prefix}-${year}${month}-`)
  }).sort({ invoiceNumber: -1 });
  
  let sequence = 1;
  if (lastInvoice) {
    const lastSeq = parseInt(lastInvoice.invoiceNumber.split('-')[2]) || 0;
    sequence = lastSeq + 1;
  }
  
  return `${prefix}-${year}${month}-${String(sequence).padStart(4, '0')}`;
};

// Indexes
billingSchema.index({ tenantId: 1, createdAt: -1 });
billingSchema.index({ status: 1 });
billingSchema.index({ invoiceNumber: 1 });
billingSchema.index({ razorpayOrderId: 1 });
billingSchema.index({ razorpayPaymentId: 1 });

module.exports = mongoose.model('Billing', billingSchema);

