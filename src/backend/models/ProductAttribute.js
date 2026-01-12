const mongoose = require('mongoose');

const attributeValueSchema = new mongoose.Schema({
  value: {
    type: String,
    required: true,
    trim: true
  },
  priceModifier: {
    type: Number,
    default: 0,
    // Positive = add to base price, Negative = subtract from base price
  },
  stock: {
    type: Number,
    default: 0,
    min: 0
  },
  sku: {
    type: String,
    trim: true
  },
  image: {
    type: String
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { _id: true });

const productAttributeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Attribute name is required'],
    trim: true
  },
  type: {
    type: String,
    enum: ['text', 'select', 'color', 'size', 'number'],
    default: 'select'
  },
  values: [attributeValueSchema],
  isRequired: {
    type: Boolean,
    default: false
  },
  displayOrder: {
    type: Number,
    default: 0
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

// Index for tenant queries
productAttributeSchema.index({ tenantId: 1, name: 1 });

module.exports = mongoose.model('ProductAttribute', productAttributeSchema);
