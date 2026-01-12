const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const Tenant = require('../models/Tenant');
const subscriptionService = require('../services/subscriptionService');
const { getPlanPrice, calculateProratedAmount } = require('../config/plans');
const router = express.Router();

// Initialize Razorpay (reuse from razorpay route)
let Razorpay = null;
let razorpay = null;

const initializeRazorpay = async (tenantId) => {
  if (!tenantId) {
    console.error('Tenant ID is required to initialize Razorpay');
    return null;
  }

  if (!Razorpay) {
    try {
      Razorpay = require('razorpay');
    } catch (error) {
      return null;
    }
  }
  
  // Get settings from tenant database
  try {
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createSettingsModel } = require('../models/tenantModels');
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    const settings = await Settings.findOne();
    
    if (!settings) {
      console.error(`Settings not found in tenant database for tenant: ${tenantId}`);
      return null;
    }
    
    const keyId = settings.paymentApi?.razorpayKeyId || process.env.RAZORPAY_KEY_ID;
    const keySecret = settings.paymentApi?.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET;
    
    if (!keyId || !keySecret) {
      return null;
    }
    
    razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret
    });
    
    return razorpay;
  } catch (error) {
    console.error(`Error initializing Razorpay for tenant ${tenantId}:`, error);
    return null;
  }
};

/**
 * @route   GET /api/billing/invoices
 * @desc    Get billing invoices for tenant
 * @access  Private (Tenant Admin or Superadmin)
 */
router.get('/invoices', protect, setTenantContext, switchToTenantDatabase, async (req, res) => {
  try {
    let Billing = req.models.Billing;
    
    // For superadmin, they need to specify tenantId in query to view specific tenant's invoices
    // For tenant_admin, they can only view their own tenant's invoices
    if (req.user.role === 'superadmin' && req.query.tenantId) {
      // Superadmin viewing specific tenant - need to switch to that tenant's DB
      const { getTenantConnection } = require('../config/tenantDatabase');
      const { createBillingModel } = require('../models/tenantModels');
      const tenantConnection = await getTenantConnection(req.query.tenantId);
      Billing = createBillingModel(tenantConnection);
    } else if (req.user.role !== 'superadmin' && !req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view invoices'
      });
    }

    const { page = 1, limit = 20, status } = req.query;
    const query = {};
    
    if (status) {
      query.status = status;
    }

    const invoices = await Billing.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Billing.countDocuments(query);

    res.json({
      success: true,
      data: invoices,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/billing/invoices/:invoiceId
 * @desc    Get single invoice
 * @access  Private (Tenant Admin or Superadmin)
 */
router.get('/invoices/:invoiceId', protect, setTenantContext, switchToTenantDatabase, async (req, res) => {
  try {
    let Billing = req.models.Billing;
    
    // For superadmin, they need tenantId in query to view specific tenant's invoice
    if (req.user.role === 'superadmin' && req.query.tenantId) {
      const { getTenantConnection } = require('../config/tenantDatabase');
      const { createBillingModel } = require('../models/tenantModels');
      const tenantConnection = await getTenantConnection(req.query.tenantId);
      Billing = createBillingModel(tenantConnection);
    } else if (req.user.role !== 'superadmin' && !req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view invoice'
      });
    }

    const invoice = await Billing.findById(req.params.invoiceId);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    res.json({
      success: true,
      data: invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching invoice',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/billing/create-invoice
 * @desc    Create invoice for subscription
 * @access  Private (Superadmin or Tenant Admin)
 */
router.post('/create-invoice', protect, setTenantContext, async (req, res) => {
  try {
    const { tenantId, plan, billingCycle, periodStart, periodEnd } = req.body;
    
    // Authorization check
    const isSuperAdmin = req.user.role === 'superadmin';
    const isTenantAdmin = req.user.role === 'tenant_admin' && req.user.tenantId?.toString() === tenantId;
    
    if (!isSuperAdmin && !isTenantAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to create invoice'
      });
    }

    const targetTenantId = tenantId || req.tenantId || req.user.tenantId;
    if (!targetTenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const tenant = await Tenant.findById(targetTenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    // Get tenant database connection
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createBillingModel } = require('../models/tenantModels');
    const tenantConnection = await getTenantConnection(targetTenantId);
    const Billing = createBillingModel(tenantConnection);

    const amount = getPlanPrice(plan, billingCycle);
    
    // Generate invoice number
    const invoiceNumber = await Billing.generateInvoiceNumber();
    
    // Create invoice - NO tenantId needed in tenant DB
    const invoice = await Billing.create({
      invoiceNumber,
      plan,
      billingCycle,
      amount,
      currency: 'INR',
      status: amount === 0 ? 'paid' : 'pending',
      paymentMethod: amount === 0 ? 'free' : 'razorpay',
      periodStart: periodStart ? new Date(periodStart) : new Date(),
      periodEnd: periodEnd ? new Date(periodEnd) : (() => {
        const start = periodStart ? new Date(periodStart) : new Date();
        const end = new Date(start);
        if (billingCycle === 'monthly') {
          end.setMonth(end.getMonth() + 1);
        } else if (billingCycle === 'yearly') {
          end.setFullYear(end.getFullYear() + 1);
        }
        return end;
      })(),
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      items: [{
        description: `${plan.charAt(0).toUpperCase() + plan.slice(1)} Plan - ${billingCycle}`,
        quantity: 1,
        unitPrice: amount,
        total: amount
      }],
      subtotal: amount,
      tax: 0,
      discount: 0,
      total: amount
    });

    res.status(201).json({
      success: true,
      message: 'Invoice created successfully',
      data: invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error creating invoice',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/billing/create-payment
 * @desc    Create Razorpay order for subscription payment
 * @access  Private (Tenant Admin)
 */
router.post('/create-payment', protect, authorize('tenant_admin'), setTenantContext, switchToTenantDatabase, async (req, res) => {
  try {
    const Billing = req.models.Billing;
    const { invoiceId, plan, billingCycle } = req.body;
    
    const tenantId = req.tenantId || req.user.tenantId;
    if (!tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Tenant context required'
      });
    }

    const invoice = await Billing.findOne({
      _id: invoiceId,
      status: 'pending'
      // NO tenantId - data isolated by database
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found or already paid'
      });
    }

    const razorpayInstance = await initializeRazorpay(tenantId);
    if (!razorpayInstance) {
      return res.status(500).json({
        success: false,
        message: 'Payment gateway not configured'
      });
    }

    const amountInPaise = Math.round(invoice.total * 100); // Convert to paise
    
    if (amountInPaise < 100) {
      return res.status(400).json({
        success: false,
        message: 'Minimum payment amount is ₹1'
      });
    }

    const options = {
      amount: amountInPaise,
      currency: invoice.currency || 'INR',
      receipt: invoice.invoiceNumber,
      notes: {
        invoiceId: invoice._id.toString(),
        tenantId: req.tenantId.toString(),
        plan: plan || invoice.plan,
        billingCycle: billingCycle || invoice.billingCycle
      }
    };

    const razorpayOrder = await razorpayInstance.orders.create(options);

    // Update invoice with Razorpay order ID
    invoice.razorpayOrderId = razorpayOrder.id;
    await invoice.save();

    res.json({
      success: true,
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID || (await require('../models/Settings').getSettings()).paymentApi?.razorpayKeyId
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error creating payment order',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/billing/verify-payment
 * @desc    Verify Razorpay payment and activate subscription
 * @access  Private (Tenant Admin)
 */
router.post('/verify-payment', protect, authorize('tenant_admin'), setTenantContext, switchToTenantDatabase, async (req, res) => {
  try {
    const Billing = req.models.Billing;
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, invoiceId } = req.body;
    
    const tenantId = req.tenantId || req.user.tenantId;
    if (!tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Tenant context required'
      });
    }

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: 'Missing payment details'
      });
    }

    // Verify signature - get settings from tenant DB
    const { getTenantConnection } = require('../config/tenantDatabase');
    const { createSettingsModel } = require('../models/tenantModels');
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    const settings = await Settings.findOne();
    const keySecret = settings?.paymentApi?.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET;
    
    if (!keySecret) {
      return res.status(500).json({
        success: false,
        message: 'Payment gateway not configured'
      });
    }

    const crypto = require('crypto');
    const text = `${razorpayOrderId}|${razorpayPaymentId}`;
    const generatedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(text)
      .digest('hex');

    if (generatedSignature !== razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment signature'
      });
    }

    // Find and update invoice
    const invoiceQuery = {
      razorpayOrderId
    };
    
    if (invoiceId) {
      invoiceQuery._id = invoiceId;
    }
    
    // NO tenantId - data isolated by database
    const invoice = await Billing.findOne(invoiceQuery);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    // Update invoice
    invoice.status = 'paid';
    invoice.razorpayPaymentId = razorpayPaymentId;
    invoice.razorpaySignature = razorpaySignature;
    invoice.paidAt = new Date();
    await invoice.save();

    // Activate or renew subscription
    const tenantIdForUpdate = req.tenantId || req.user.tenantId || invoice.tenantId;
    const tenant = await Tenant.findById(tenantIdForUpdate);
    if (tenant) {
      await subscriptionService.activateSubscription(
        tenantIdForUpdate,
        invoice.plan,
        invoice.billingCycle,
        invoice.periodStart
      );
      
      // Update tenant payment info
      tenant.subscription.paymentId = razorpayPaymentId;
      tenant.subscription.paymentStatus = 'paid';
      tenant.subscription.paymentMethod = 'razorpay';
      await tenant.save();
    }

    res.json({
      success: true,
      message: 'Payment verified and subscription activated',
      invoice: {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error verifying payment',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/billing/upgrade-plan
 * @desc    Upgrade tenant plan (with prorating)
 * @access  Private (Tenant Admin)
 */
router.post('/upgrade-plan', protect, authorize('tenant_admin'), setTenantContext, switchToTenantDatabase, async (req, res) => {
  try {
    const Billing = req.models.Billing;
    const { newPlan, billingCycle } = req.body;
    
    if (!req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Tenant context required'
      });
    }

    const tenant = await Tenant.findById(req.tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    if (!tenant.subscription?.startDate || !tenant.subscription?.endDate) {
      return res.status(400).json({
        success: false,
        message: 'No active subscription found'
      });
    }

    // Calculate prorated amount
    const proratedAmount = calculateProratedAmount(
      tenant.plan,
      newPlan,
      billingCycle || tenant.subscription.billingCycle,
      tenant.subscription.startDate,
      tenant.subscription.endDate
    );

    // Create invoice for upgrade - NO tenantId needed in tenant DB
    const invoiceNumber = await Billing.generateInvoiceNumber();
    const invoice = await Billing.create({
      invoiceNumber,
      plan: newPlan,
      billingCycle: billingCycle || tenant.subscription.billingCycle,
      amount: proratedAmount,
      currency: 'INR',
      status: proratedAmount === 0 ? 'paid' : 'pending',
      paymentMethod: proratedAmount === 0 ? 'free' : 'razorpay',
      periodStart: new Date(),
      periodEnd: tenant.subscription.endDate,
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      items: [{
        description: `Plan upgrade from ${tenant.plan} to ${newPlan} (Prorated)`,
        quantity: 1,
        unitPrice: proratedAmount,
        total: proratedAmount
      }],
      subtotal: proratedAmount,
      tax: 0,
      discount: 0,
      total: proratedAmount,
      metadata: {
        upgradeFrom: tenant.plan,
        upgradeTo: newPlan,
        isUpgrade: true
      }
    });

    // If free upgrade, update plan immediately
    if (proratedAmount === 0) {
      await subscriptionService.updatePlan(req.tenantId, newPlan, billingCycle);
    }

    res.json({
      success: true,
      message: proratedAmount === 0 ? 'Plan upgraded successfully' : 'Invoice created for plan upgrade',
      invoice,
      proratedAmount
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error upgrading plan',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/billing/payment-history
 * @desc    Get payment history for tenant
 * @access  Private (Tenant Admin)
 */
router.get('/payment-history', protect, authorize('tenant_admin'), setTenantContext, switchToTenantDatabase, async (req, res) => {
  try {
    const Billing = req.models.Billing;
    const tenantId = req.tenantId || req.user.tenantId;
    if (!tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Tenant context required'
      });
    }

    const { page = 1, limit = 20 } = req.query;

    const invoices = await Billing.find({
      status: { $in: ['paid', 'refunded'] }
      // NO tenantId - data isolated by database
    })
      .sort({ paidAt: -1, createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Billing.countDocuments({
      status: { $in: ['paid', 'refunded'] }
      // NO tenantId - data isolated by database
    });

    res.json({
      success: true,
      data: invoices,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching payment history',
      error: error.message
    });
  }
});

module.exports = router;

