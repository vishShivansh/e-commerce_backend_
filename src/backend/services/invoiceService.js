const PDFDocument = require('pdfkit');
const { sendEmail } = require('../utils/emailService');

/**
 * Generate PDF invoice for an order
 * @param {Object} order - Order object with populated items
 * @param {string} tenantId - Tenant ID to get settings from
 * @param {Object} settings - Tenant settings (optional, will fetch if not provided)
 * @returns {Promise<Buffer>} - PDF buffer
 */
const generateInvoicePDF = async (order, tenantId = null, settings = null) => {
  return new Promise(async (resolve, reject) => {
    try {
      const orderTenantId = tenantId || order.tenantId;
      
      // Get tenant settings for branding if not provided
      if (!settings && orderTenantId) {
        try {
          // Try tenant database first
          const { getTenantConnection } = require('../config/tenantDatabase');
          const { createSettingsModel } = require('../models/tenantModels');
          const tenantConnection = await getTenantConnection(orderTenantId);
          const Settings = createSettingsModel(tenantConnection);
          settings = await Settings.findOne();
        } catch (error) {
          console.warn('[Invoice] Could not load settings from tenant DB:', error.message);
        }
        
        // Fallback to main database
        if (!settings) {
          try {
            const TenantSettings = require('../models/TenantSettings');
            settings = await TenantSettings.findOne({ tenantId: orderTenantId });
          } catch (error) {
            console.warn('[Invoice] Could not load TenantSettings from main DB:', error.message);
          }
        }
      }
      
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers = [];
      
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(buffers);
        resolve(pdfBuffer);
      });
      doc.on('error', reject);

      // Header with background
      doc.rect(50, 50, 500, 80)
         .fill('#4a5568');
      
      doc.fontSize(28)
         .fillColor('#ffffff')
         .font('Helvetica-Bold')
         .text(settings?.companyName || 'INVOICE', 60, 70, { align: 'left' });
      
      doc.fontSize(16)
         .fillColor('#e2e8f0')
         .font('Helvetica')
         .text('TAX INVOICE', 490, 70, { align: 'right' });
      
      doc.fontSize(10)
         .fillColor('#cbd5e0')
         .text(`Invoice #: ${order.orderNumber || order._id}`, 490, 95, { align: 'right' });
      
      doc.fontSize(10)
         .fillColor('#cbd5e0')
         .text(`Date: ${new Date(order.createdAt).toLocaleDateString('en-IN', { 
           year: 'numeric', 
           month: 'short', 
           day: 'numeric' 
         })}`, 490, 110, { align: 'right' });

      // Company Info (below header)
      let yPos = 150;
      if (settings) {
        doc.fontSize(11)
           .fillColor('#2d3748')
           .font('Helvetica-Bold')
           .text('From:', 50, yPos);
        
        yPos += 20;
        doc.fontSize(10)
           .fillColor('#4a5568')
           .font('Helvetica')
           .text(settings.companyName || 'Company Name', 50, yPos);
        
        if (settings.address?.street) {
          yPos += 15;
          doc.text(`${settings.address.street}`, 50, yPos);
        }
        if (settings.address?.city) {
          yPos += 15;
          doc.text(`${settings.address.city}, ${settings.address.state} ${settings.address.zipCode || ''}`, 50, yPos);
        }
        if (settings.address?.country) {
          yPos += 15;
          doc.text(`${settings.address.country}`, 50, yPos);
        }
        if (settings.email) {
          yPos += 15;
          doc.text(`Email: ${settings.email}`, 50, yPos);
        }
        if (settings.whatsappNumber) {
          yPos += 15;
          doc.text(`Phone: ${settings.whatsappNumber}`, 50, yPos);
        }
      }

      // Bill To section
      const currencySymbol = order.currency === 'USD' ? '$' : order.currency === 'EUR' ? '€' : '₹';
      
      let billToY = 150;
      doc.fontSize(11)
         .fillColor('#2d3748')
         .font('Helvetica-Bold')
         .text('Bill To:', 350, billToY);
      
      billToY += 20;
      doc.fontSize(10)
         .fillColor('#4a5568')
         .font('Helvetica')
         .text(order.customer.name, 350, billToY);
      
      if (order.customer.address?.street) {
        billToY += 15;
        doc.text(order.customer.address.street, 350, billToY);
      }
      if (order.customer.address?.city) {
        billToY += 15;
        doc.text(`${order.customer.address.city}, ${order.customer.address.state} ${order.customer.address.zipCode || ''}`, 350, billToY);
      }
      if (order.customer.address?.country) {
        billToY += 15;
        doc.text(order.customer.address.country, 350, billToY);
      }
      if (order.customer.email) {
        billToY += 15;
        doc.text(`Email: ${order.customer.email}`, 350, billToY);
      }
      if (order.customer.phone) {
        billToY += 15;
        doc.text(`Phone: ${order.customer.phone}`, 350, billToY);
      }

      // Line separator
      const tableStartY = Math.max(yPos, billToY) + 30;
      doc.moveTo(50, tableStartY - 10)
         .lineTo(550, tableStartY - 10)
         .strokeColor('#cbd5e0')
         .lineWidth(1)
         .stroke();

      // Table Header
      yPos = tableStartY;
      doc.fontSize(10)
         .fillColor('#ffffff')
         .font('Helvetica-Bold')
         .rect(50, yPos, 500, 30)
         .fill('#4a5568');
      
      doc.text('Item Description', 60, yPos + 10)
         .text('Qty', 320, yPos + 10)
         .text('Unit Price', 380, yPos + 10)
         .text('Amount', 480, yPos + 10);

      // Table Rows
      yPos += 40;
      doc.fillColor('#2d3748')
         .font('Helvetica');
      
      order.items.forEach((item, index) => {
        const itemName = item.name || item.product?.name || 'Product';
        const itemPrice = item.discountedPrice || item.price || 0;
        const itemTotal = itemPrice * (item.quantity || 1);
        
        // Alternate row background
        if (index % 2 === 0) {
          doc.rect(50, yPos - 5, 500, 25)
             .fill('#f7fafc');
        }

        // Truncate long item names
        const displayName = itemName.length > 35 ? itemName.substring(0, 32) + '...' : itemName;
        
        doc.fillColor('#2d3748')
           .text(displayName, 60, yPos)
           .text((item.quantity || 1).toString(), 320, yPos)
           .text(`${currencySymbol}${itemPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 380, yPos)
           .text(`${currencySymbol}${itemTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);

        yPos += 30;
        
        // Add page break if needed
        if (yPos > 700) {
          doc.addPage();
          yPos = 50;
        }
      });

      // Totals
      yPos += 20;
      doc.moveTo(50, yPos)
         .lineTo(550, yPos)
         .strokeColor('#cbd5e0')
         .lineWidth(1)
         .stroke();

      yPos += 10;
      doc.moveTo(50, yPos)
         .lineTo(550, yPos)
         .strokeColor('#cbd5e0')
         .lineWidth(1)
         .stroke();

      yPos += 20;
      doc.fontSize(10)
         .fillColor('#4a5568')
         .font('Helvetica')
         .text('Subtotal:', 380, yPos)
         .text(`${currencySymbol}${(order.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);

      if (order.shipping > 0) {
        yPos += 20;
        doc.text('Shipping Charges:', 380, yPos)
           .text(`${currencySymbol}${order.shipping.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);
      }

      if (order.tax > 0) {
        yPos += 20;
        doc.text('Tax (GST):', 380, yPos)
           .text(`${currencySymbol}${order.tax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);
      }

      if (order.discount > 0) {
        yPos += 20;
        doc.text('Discount:', 380, yPos)
           .text(`-${currencySymbol}${order.discount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);
      }

      if (order.couponDiscount > 0) {
        yPos += 20;
        doc.text(`Coupon Discount (${order.couponCode || 'N/A'}):`, 380, yPos)
           .text(`-${currencySymbol}${order.couponDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);
      }

      yPos += 20;
      doc.moveTo(50, yPos)
         .lineTo(550, yPos)
         .strokeColor('#2d3748')
         .lineWidth(2)
         .stroke();

      yPos += 20;
      doc.fontSize(16)
         .fillColor('#2d3748')
         .font('Helvetica-Bold')
         .text('Total Amount:', 380, yPos)
         .text(`${currencySymbol}${(order.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 480, yPos);

      // Payment Info
      yPos += 40;
      doc.fontSize(10)
         .fillColor('#4a5568')
         .font('Helvetica')
         .text('Payment Method:', 50, yPos)
         .text(order.payment.method === 'cod' ? 'Cash on Delivery' : order.payment.method.toUpperCase(), 180, yPos)
         .text('Payment Status:', 350, yPos)
         .text(order.payment.status.toUpperCase(), 480, yPos);

      // Footer
      const pageHeight = doc.page.height;
      doc.fontSize(8)
         .fillColor('#718096')
         .text(`Thank you for your business!`, 50, pageHeight - 50, { align: 'center' });
      
      if (settings?.supportEmail || settings?.email) {
        doc.text(`For inquiries, contact us at ${settings.supportEmail || settings.email}`, 50, pageHeight - 35, { align: 'center' });
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Send invoice via email
 * @param {Object} order - Order object
 * @param {Buffer} pdfBuffer - PDF buffer
 * @param {string} tenantId - Tenant ID to get settings from
 * @returns {Promise<Object>} - Result object
 */
const sendInvoiceEmail = async (order, pdfBuffer, tenantId = null) => {
  try {
    const orderTenantId = tenantId || order.tenantId;
    
    // Get tenant settings
    let settings = null;
    if (orderTenantId) {
      try {
        // Try tenant database first
        const { getTenantConnection } = require('../config/tenantDatabase');
        const { createSettingsModel } = require('../models/tenantModels');
        const tenantConnection = await getTenantConnection(orderTenantId);
        const Settings = createSettingsModel(tenantConnection);
        settings = await Settings.findOne();
      } catch (error) {
        console.warn('[Invoice] Could not load settings from tenant DB:', error.message);
      }
      
      // Fallback to main database
      if (!settings) {
        try {
          const TenantSettings = require('../models/TenantSettings');
          settings = await TenantSettings.findOne({ tenantId: orderTenantId });
        } catch (error) {
          console.warn('[Invoice] Could not load TenantSettings from main DB:', error.message);
        }
      }
    }
    
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #4a5568; color: white; padding: 20px; text-align: center; }
          .content { background: #f7fafc; padding: 20px; }
          .footer { text-align: center; padding: 20px; color: #718096; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>${settings?.companyName || 'Invoice'}</h1>
            <p>Your Invoice</p>
          </div>
          <div class="content">
            <h2>Hello ${order.customer.name}!</h2>
            <p>Please find your invoice attached for order <strong>${order.orderNumber || order._id}</strong>.</p>
            <p>If you have any questions, please contact us at ${settings?.supportEmail || settings?.email || 'support'}.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ${settings?.companyName || 'Shilpani'}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    // Send email with PDF attachment
    return await sendEmail({
      tenantId: orderTenantId,
      to: order.customer.email,
      subject: `Invoice - ${order.orderNumber || order._id}`,
      html,
      attachments: [
        {
          filename: `Invoice-${order.orderNumber || order._id}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf'
        }
      ]
    });
  } catch (error) {
    console.error('Error sending invoice email:', error);
    return {
      success: false,
      message: error.message
    };
  }
};

module.exports = {
  generateInvoicePDF,
  sendInvoiceEmail
};
