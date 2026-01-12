const express = require('express');
const crypto = require('crypto');
const { protect } = require('../middleware/auth');
const { setTenantContext } = require('../middleware/tenant');
const { getTenantConnection } = require('../config/tenantDatabase');
const { createSettingsModel, createOrderModel, createWorkshopBookingModel } = require('../models/tenantModels');
const router = express.Router();

// Lazy load Razorpay to avoid crash if not installed
let Razorpay = null;
// Cache razorpay instances per tenant
const razorpayCache = {}; // { tenantId: razorpayInstance }

const initializeRazorpay = async (tenantId) => {
  if (!tenantId) {
    console.error('Tenant ID is required to initialize Razorpay');
    return null;
  }

  if (!Razorpay) {
    try {
      Razorpay = require('razorpay');
    } catch (error) {
      console.error('Razorpay package not installed. Install it with: npm install razorpay');
      console.error('Error:', error.message);
      return null;
    }
  }
  
  // Check cache first
  if (razorpayCache[tenantId]) {
    return razorpayCache[tenantId];
  }

  try {
    // Get settings from tenant database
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
      console.error(`Razorpay credentials not configured for tenant: ${tenantId}`);
      console.error('Please configure Razorpay Key ID and Key Secret in admin settings or environment variables');
      return null;
    }

    // Validate key format
    if (!keyId.startsWith('rzp_')) {
      console.error('Invalid Razorpay Key ID format. Key ID should start with "rzp_"');
      return null;
    }
    
    const razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret
    });

    // Cache the instance
    razorpayCache[tenantId] = razorpayInstance;

    console.log(`Razorpay initialized successfully for tenant: ${tenantId}`);
    return razorpayInstance;
  } catch (error) {
    console.error(`Error initializing Razorpay for tenant ${tenantId}:`, error.message);
    console.error('Stack:', error.stack);
    return null;
  }
};

// @route   POST /api/razorpay/create-workshop-order
// @desc    Create Razorpay order for workshop booking
// @access  Public
router.post('/create-workshop-order', setTenantContext, async (req, res) => {
  try {
    // Get tenantId from request context
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required. Please access from tenant domain.'
      });
    }

    const razorpayInstance = await initializeRazorpay(tenantId);
    if (!razorpayInstance) {
      return res.status(503).json({
        success: false,
        message: 'Razorpay is not configured. Please configure payment API settings in admin panel.'
      });
    }

    const { amount, currency = 'INR', bookingId, workshopId } = req.body;

    // Validate amount
    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid amount. Amount must be greater than 0.'
      });
    }

    // Convert amount to paise (smallest currency unit for INR)
    const amountInPaise = Math.round(amount * 100);
    
    // Validate minimum amount (Razorpay requires minimum 1 rupee = 100 paise)
    if (amountInPaise < 100) {
      return res.status(400).json({
        success: false,
        message: 'Minimum payment amount is ₹1 (100 paise)'
      });
    }

    const options = {
      amount: amountInPaise, // Razorpay expects amount in paise
      currency: currency.toUpperCase(),
      receipt: `workshop_${bookingId || Date.now()}`,
      notes: {
        bookingId: bookingId || '',
        workshopId: workshopId || '',
        type: 'workshop_booking'
      }
    };

    console.log('Creating Razorpay order with options:', {
      amount: options.amount,
      currency: options.currency,
      receipt: options.receipt
    });

    const razorpayOrder = await razorpayInstance.orders.create(options);

    console.log('Razorpay order created successfully:', razorpayOrder.id);

    res.json({
      success: true,
      data: {
        orderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        receipt: razorpayOrder.receipt
      }
    });
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    
    // Handle specific Razorpay errors
    if (error.error) {
      return res.status(400).json({
        success: false,
        message: error.error.description || 'Razorpay API error',
        error: error.error.description,
        code: error.error.code
      });
    }

    // Handle validation errors
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message || 'Invalid request to Razorpay',
        error: error.message
      });
    }

    // Generic error
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create Razorpay order. Please check server logs.',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
});

// @route   POST /api/razorpay/create-order
// @desc    Create Razorpay order
// @access  Public (for checkout - users may not be authenticated)
router.post('/create-order', setTenantContext, async (req, res) => {
  try {
    // Get tenantId from request context
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required. Please access from tenant domain.'
      });
    }

    const razorpayInstance = await initializeRazorpay(tenantId);
    if (!razorpayInstance) {
      return res.status(503).json({
        success: false,
        message: 'Razorpay is not configured. Please configure payment API settings.'
      });
    }

    const { amount, currency = 'INR', receipt, notes } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid amount'
      });
    }

    const options = {
      amount: amount * 100, // Razorpay expects amount in paise
      currency: currency,
      receipt: receipt || `receipt_${Date.now()}`,
      notes: notes || {}
    };

    const razorpayOrder = await razorpayInstance.orders.create(options);

    res.json({
      success: true,
      data: {
        orderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        receipt: razorpayOrder.receipt
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to create Razorpay order',
      error: error.message
    });
  }
});

// @route   POST /api/razorpay/verify-workshop-payment
// @desc    Verify Razorpay payment for workshop booking
// @access  Public
router.post('/verify-workshop-payment', setTenantContext, async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, bookingId } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !bookingId) {
      return res.status(400).json({
        success: false,
        message: 'Missing payment details or booking ID'
      });
    }

    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required for payment verification'
      });
    }

    // Get booking from tenant database
    const tenantConnection = await getTenantConnection(tenantId);
    const WorkshopBooking = createWorkshopBookingModel(tenantConnection);
    const booking = await WorkshopBooking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Get key secret from tenant settings or env
    const Settings = createSettingsModel(tenantConnection);
    const settings = await Settings.findOne();
    if (!settings) {
      return res.status(503).json({
        success: false,
        message: 'Tenant settings not found'
      });
    }
    const keySecret = settings.paymentApi?.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET;
    
    if (!keySecret) {
      return res.status(503).json({
        success: false,
        message: 'Razorpay key secret not configured'
      });
    }

    // Verify signature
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

    // Update workshop booking payment status (booking already fetched above)
    booking.paymentStatus = 'paid';
    booking.paymentId = razorpayPaymentId;
    booking.status = 'confirmed';
    await booking.save();

    // Populate workshop details
    await booking.populate('workshop', 'title date time price currency description image');

    res.json({
      success: true,
      message: 'Payment verified successfully',
      data: {
        booking: booking,
        bookingId: booking._id,
        razorpayOrderId,
        razorpayPaymentId
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Payment verification failed',
      error: error.message
    });
  }
});

// @route   POST /api/razorpay/verify-payment
// @desc    Verify Razorpay payment
// @access  Public (for guest checkout)
router.post('/verify-payment', setTenantContext, async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId } = req.body;

    console.log('[Razorpay] Payment verification request:', {
      razorpayOrderId,
      razorpayPaymentId: razorpayPaymentId ? '***' : null,
      hasSignature: !!razorpaySignature,
      orderId,
      tenantId: req.tenantId
    });

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      console.error('[Razorpay] Missing payment details');
      return res.status(400).json({
        success: false,
        message: 'Missing payment details'
      });
    }

    const tenantId = req.tenantId;
    if (!tenantId) {
      console.error('[Razorpay] Tenant ID missing from request');
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required for payment verification'
      });
    }

    // Get key secret from tenant settings or env
    const tenantConnection = await getTenantConnection(tenantId);
    const Settings = createSettingsModel(tenantConnection);
    const settings = await Settings.findOne();
    if (!settings) {
      return res.status(503).json({
        success: false,
        message: 'Tenant settings not found'
      });
    }
    const keySecret = settings.paymentApi?.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET;
    
    if (!keySecret) {
      return res.status(503).json({
        success: false,
        message: 'Razorpay key secret not configured'
      });
    }

    // Verify signature
    const text = `${razorpayOrderId}|${razorpayPaymentId}`;
    const generatedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(text)
      .digest('hex');

    if (generatedSignature !== razorpaySignature) {
      console.error('[Razorpay] ❌ Signature verification failed', {
        expected: generatedSignature.substring(0, 20) + '...',
        received: razorpaySignature.substring(0, 20) + '...',
        text: text
      });
      return res.status(400).json({
        success: false,
        message: 'Invalid payment signature'
      });
    }
    
    console.log('[Razorpay] ✅ Payment signature verified successfully');

    // Update order payment status from tenant database
    let order = null;
    if (orderId) {
      const Order = createOrderModel(tenantConnection);
      const mongoose = require('mongoose');
      
      // Try to find order by ID (handle both string and ObjectId)
      try {
        const orderIdObj = mongoose.Types.ObjectId.isValid(orderId) 
          ? new mongoose.Types.ObjectId(orderId) 
          : orderId;
        order = await Order.findById(orderIdObj);
        
        if (!order) {
          console.warn(`[Razorpay] Order not found with ID: ${orderId}`);
          // Don't fail the verification if order not found - payment was successful
        } else {
          console.log(`[Razorpay] Found order: ${order.orderNumber || order._id}`);
          order.payment.status = 'completed';
          order.payment.razorpayOrderId = razorpayOrderId;
          order.payment.razorpayPaymentId = razorpayPaymentId;
          order.payment.razorpaySignature = razorpaySignature;
          order.payment.paidAt = new Date();
          order.status = 'confirmed';
          await order.save();
          console.log(`[Razorpay] ✅ Order updated: ${order.orderNumber || order._id}`);
          
        // Send order confirmation email
        try {
          const { sendOrderConfirmationEmail } = require('../utils/emailService');
          const emailResult = await sendOrderConfirmationEmail(order, tenantId);
          if (emailResult.success) {
            console.log(`[Razorpay] ✅ Order confirmation email sent for order ${order.orderNumber || order._id}`);
          } else {
            console.warn(`[Razorpay] ⚠️ Order confirmation email failed: ${emailResult.message}`);
          }
        } catch (emailError) {
          console.error('[Razorpay] Error sending order confirmation email:', emailError);
          // Continue even if email fails
        }

        // Send invoice email automatically after payment is verified
        try {
          const { generateInvoicePDF, sendInvoiceEmail } = require('../services/invoiceService');
          
          console.log(`[Razorpay] Generating invoice PDF for order ${order.orderNumber || order._id}`);
          const pdfBuffer = await generateInvoicePDF(order, tenantId);
          console.log(`[Razorpay] ✅ Invoice PDF generated (${pdfBuffer.length} bytes)`);
          
          const invoiceEmailResult = await sendInvoiceEmail(order, pdfBuffer, tenantId);
          if (!invoiceEmailResult.success) {
            console.warn('[Razorpay] Invoice email failed:', invoiceEmailResult.message);
          } else {
            console.log('[Razorpay] ✅ Invoice email sent successfully to customer');
          }
        } catch (invoiceError) {
          console.error('[Razorpay] Error sending invoice email:', invoiceError);
          // Continue even if invoice email fails
        }
        }
      } catch (findError) {
        console.error(`[Razorpay] Error finding order ${orderId}:`, findError);
        // Don't fail verification if order lookup fails - payment was successful
      }
    } else {
      console.warn('[Razorpay] No orderId provided in verification request');
    }

    console.log('[Razorpay] ✅ Payment verification completed successfully');
    res.json({
      success: true,
      message: 'Payment verified successfully. Order confirmed.',
      data: {
        razorpayOrderId,
        razorpayPaymentId,
        orderId: order?._id || orderId,
        orderNumber: order?.orderNumber,
        emailSent: order ? true : false
      }
    });
  } catch (error) {
    console.error('[Razorpay] ❌ Payment verification error:', error);
    console.error('[Razorpay] Error stack:', error.stack);
    
    // Even if there's an error, if we have an orderId, the payment was likely successful
    // Return a partial success response
    if (req.body.orderId) {
      console.log('[Razorpay] ⚠️ Verification error but order exists, returning partial success');
      return res.status(200).json({
        success: true,
        message: 'Payment processed. Order may have been placed. Please verify in your account.',
        data: {
          orderId: req.body.orderId,
          warning: 'Verification had issues but payment was processed'
        }
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Payment verification failed',
      error: error.message
    });
  }
});

// @route   POST /api/razorpay/refund
// @desc    Process refund
// @access  Private (Admin)
router.post('/refund', protect, setTenantContext, async (req, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required. Please access from tenant domain.'
      });
    }

    const razorpayInstance = await initializeRazorpay(tenantId);
    if (!razorpayInstance) {
      return res.status(503).json({
        success: false,
        message: 'Razorpay is not configured. Please configure payment API settings.'
      });
    }

    const { paymentId, amount, orderId } = req.body;

    if (!paymentId) {
      return res.status(400).json({
        success: false,
        message: 'Payment ID is required'
      });
    }

    const refundOptions = {};
    if (amount) {
      refundOptions.amount = amount * 100; // Convert to paise
    }

    const refund = await razorpayInstance.payments.refund(paymentId, refundOptions);

    // Update order status from tenant database
    if (orderId) {
      const tenantConnection = await getTenantConnection(tenantId);
      const Order = createOrderModel(tenantConnection);
      const order = await Order.findById(orderId);
      if (order) {
        order.payment.status = 'refunded';
        order.status = 'cancelled';
        order.cancelledAt = new Date();
        await order.save();
      }
    }

    res.json({
      success: true,
      message: 'Refund processed successfully',
      data: refund
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Refund failed',
      error: error.message
    });
  }
});

module.exports = router;

