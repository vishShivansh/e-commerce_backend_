const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { setTenantContext, switchToTenantDatabase } = require('../middleware/tenant');
const { checkSubscriptionStatus } = require('../middleware/subscription');
const { generateInvoicePDF, sendInvoiceEmail } = require('../services/invoiceService');
const router = express.Router();

// Apply middleware to all routes
router.use(protect);
router.use(setTenantContext);
router.use(switchToTenantDatabase); // Switch to tenant database and attach models
router.use(checkSubscriptionStatus);

/**
 * @route   GET /api/invoices/:orderId/download
 * @desc    Download invoice PDF for an order
 * @access  Private (Admin, Tenant Admin, User)
 */
router.get('/:orderId/download', async (req, res) => {
  try {
    const { orderId } = req.params;
    const Order = req.models.Order;

    // Build query - for regular users, check if order belongs to them
    let query = { _id: orderId };
    if (req.user.role === 'user') {
      const userEmail = req.user.email || req.user.profile?.email;
      const userPhone = req.user.phone;
      query.$or = [
        { 'customer.email': userEmail },
        { 'customer.phone': userPhone }
      ];
    }

    const order = await Order.findOne(query)
      .populate('items.product', 'name images price currency');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Ensure orderNumber exists - generate if missing
    if (!order.orderNumber) {
      console.warn(`[Invoice] Order ${order._id} missing orderNumber, generating...`);
      const mongoose = require('mongoose');
      const count = await Order.countDocuments();
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const timestamp = Date.now().toString().slice(-6);
      order.orderNumber = `ORD-${year}${month}${day}-${String(count + 1).padStart(5, '0')}-${timestamp}`;
      await order.save();
    }

    // Generate PDF
    const pdfBuffer = await generateInvoicePDF(order, req.tenantId);

    // Set response headers
    const fileName = `Invoice-${order.orderNumber || order._id}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    // Send PDF
    res.send(pdfBuffer);
  } catch (error) {
    console.error('[Invoice] Error generating invoice:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate invoice',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/invoices/:orderId/email
 * @desc    Email invoice to customer
 * @access  Private (Admin, Tenant Admin)
 */
router.post('/:orderId/email', authorize('admin', 'tenant_admin'), async (req, res) => {
  try {
    const { orderId } = req.params;
    const Order = req.models.Order;

    const order = await Order.findById(orderId)
      .populate('items.product', 'name images price currency');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Ensure orderNumber exists - generate if missing
    if (!order.orderNumber) {
      console.warn(`[Invoice] Order ${order._id} missing orderNumber, generating...`);
      const mongoose = require('mongoose');
      const count = await Order.countDocuments();
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const timestamp = Date.now().toString().slice(-6);
      order.orderNumber = `ORD-${year}${month}${day}-${String(count + 1).padStart(5, '0')}-${timestamp}`;
      await order.save();
    }

    if (!order.customer?.email) {
      return res.status(400).json({
        success: false,
        message: 'Customer email not found for this order'
      });
    }

    console.log(`[Invoice] Generating PDF for order ${order.orderNumber || order._id}`);
    
    // Generate PDF
    let pdfBuffer;
    try {
      pdfBuffer = await generateInvoicePDF(order, req.tenantId);
      console.log(`[Invoice] ✅ PDF generated successfully (${pdfBuffer.length} bytes)`);
    } catch (pdfError) {
      console.error('[Invoice] ❌ Error generating PDF:', pdfError);
      return res.status(500).json({
        success: false,
        message: 'Failed to generate invoice PDF',
        error: pdfError.message
      });
    }

    console.log(`[Invoice] Sending email to ${order.customer.email} for order ${order.orderNumber || order._id}`);
    
    // Send email with invoice
    const emailResult = await sendInvoiceEmail(order, pdfBuffer, req.tenantId);

    if (!emailResult.success) {
      console.error('[Invoice] ❌ Email sending failed:', emailResult.message);
      return res.status(500).json({
        success: false,
        message: emailResult.message || 'Failed to send invoice email',
        details: emailResult.details || null
      });
    }

    console.log(`[Invoice] ✅ Invoice email sent successfully to ${order.customer.email}`);
    
    res.json({
      success: true,
      message: 'Invoice sent successfully to customer email',
      data: {
        email: order.customer.email,
        orderNumber: order.orderNumber || order._id,
        messageId: emailResult.messageId
      }
    });
  } catch (error) {
    console.error('[Invoice] ❌ Error sending invoice email:', error);
    console.error('[Invoice] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Failed to send invoice email',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

module.exports = router;
