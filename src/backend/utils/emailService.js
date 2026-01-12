const nodemailer = require('nodemailer');
const TenantSettings = require('../models/TenantSettings');

// Cache transporter per tenant to avoid recreating it on every email
const transporterCache = {}; // { tenantId: { transporter, lastConfig } }

/**
 * Initialize email transporter with SMTP settings from database or environment variables
 * @param {string} tenantId - Tenant ID to get settings for (optional - will use env vars if not provided)
 */
const initializeTransporter = async (tenantId) => {
  const cacheKey = tenantId || 'default';
  let smtp = {};
  let fromEmail = '';
  let fromName = '';

  try {
    // Try to get SMTP settings from tenant database first
    if (tenantId) {
      try {
        const { getTenantConnection } = require('../config/tenantDatabase');
        const { createSettingsModel } = require('../models/tenantModels');
        const tenantConnection = await getTenantConnection(tenantId);
        const Settings = createSettingsModel(tenantConnection);
        const settings = await Settings.findOne();
        
        if (settings && settings.smtp) {
          smtp = settings.smtp;
          fromEmail = settings.smtp.fromEmail || settings.email || '';
          fromName = settings.companyName || 'Shilpani';
        }
      } catch (error) {
        console.warn(`[Email] Could not load tenant settings from tenant DB: ${error.message}`);
      }
    }

    // Fallback to main database TenantSettings if tenant DB doesn't have it
    if (!smtp.enabled && tenantId) {
      try {
        const settings = await TenantSettings.findOne({ tenantId });
        if (settings && settings.smtp) {
          smtp = settings.smtp;
          fromEmail = settings.smtp.fromEmail || settings.email || '';
          fromName = settings.companyName || 'Shilpani';
        }
      } catch (error) {
        console.warn(`[Email] Could not load TenantSettings from main DB: ${error.message}`);
      }
    }

    // Fallback to environment variables if tenant settings not configured
    if (!smtp.enabled || !smtp.user || !smtp.password) {
      const envUser = process.env.EMAIL_USER;
      const envPass = process.env.EMAIL_PASS || process.env.EMAIL_PASSWORD;
      
      if (envUser && envPass) {
        console.log('[Email] ✅ Using environment variables for SMTP configuration');
        smtp = {
          enabled: true,
          host: process.env.EMAIL_HOST || 'smtp.gmail.com',
          port: parseInt(process.env.EMAIL_PORT) || 587,
          secure: (parseInt(process.env.EMAIL_PORT) === 465),
          user: envUser,
          password: envPass,
          fromEmail: envUser,
          fromName: process.env.EMAIL_FROM_NAME || 'Shilpani'
        };
        fromEmail = smtp.fromEmail;
        fromName = smtp.fromName;
      } else {
        console.warn('[Email] ⚠️ No SMTP configuration found in tenant settings or environment variables');
        return null;
      }
    }

    // Check if SMTP is enabled
    if (!smtp.enabled) {
      return null;
    }

    // Check if configuration is complete
    if (!smtp.host || !smtp.user || !smtp.password || !fromEmail) {
      console.warn('[Email] SMTP configuration incomplete. Email sending disabled.');
      return null;
    }

    // Create config object for comparison
    const currentConfig = {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      user: smtp.user,
      password: smtp.password
    };

    // Check cache for this tenant
    const cached = transporterCache[cacheKey];

    // Only recreate transporter if config changed or doesn't exist
    if (!cached || !cached.transporter || JSON.stringify(currentConfig) !== JSON.stringify(cached.lastConfig)) {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure, // true for 465, false for other ports
        auth: {
          user: smtp.user,
          pass: smtp.password
        }
      });

      // Verify connection
      try {
        await transporter.verify();
        console.log(`✅ [Email] SMTP server connection verified${tenantId ? ` for tenant: ${tenantId}` : ' (using environment variables)'}`);
        console.log(`[Email] SMTP Config:`, {
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          user: smtp.user ? `${smtp.user.substring(0, 3)}***` : 'not set',
          fromEmail: fromEmail ? `${fromEmail.substring(0, 3)}***` : 'not set',
          fromName: fromName
        });
      } catch (error) {
        console.error(`❌ [Email] SMTP connection failed${tenantId ? ` for tenant ${tenantId}` : ''}:`, error.message);
        console.error(`[Email] SMTP Config (failed):`, {
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          hasUser: !!smtp.user,
          hasPassword: !!smtp.password,
          error: error.code || error.message
        });
        delete transporterCache[cacheKey];
        return null;
      }

      // Cache transporter
      transporterCache[cacheKey] = {
        transporter,
        lastConfig: currentConfig,
        fromEmail,
        fromName
      };
    }

    // Store fromEmail and fromName in cache for later use
    if (!transporterCache[cacheKey].fromEmail) {
      transporterCache[cacheKey].fromEmail = fromEmail;
      transporterCache[cacheKey].fromName = fromName;
    }

    return transporterCache[cacheKey].transporter;
  } catch (error) {
    console.error('Error initializing email transporter:', error);
    return null;
  }
};

/**
 * Send email using configured SMTP settings
 * @param {Object} options - Email options
 * @param {string} options.tenantId - Tenant ID to get SMTP settings from
 * @param {string} options.to - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.html - HTML email body
 * @param {string} options.text - Plain text email body (optional)
 * @param {Array} options.attachments - Email attachments (optional) - [{ filename, content, contentType }]
 * @returns {Promise<Object>} - Result object with success status
 */
const sendEmail = async ({ tenantId, to, subject, html, text, attachments }) => {
  try {
    const transporter = await initializeTransporter(tenantId);

    if (!transporter) {
      console.error('[Email] ❌ Transporter not available - Email service not configured or disabled');
      console.error('[Email] Check if:');
      console.error('  1. Tenant SMTP settings are enabled and configured');
      console.error('  2. Environment variables EMAIL_USER and EMAIL_PASS are set');
      console.error('  3. SMTP credentials are correct');
      return {
        success: false,
        message: 'Email service not configured or disabled. Please check SMTP settings or environment variables.'
      };
    }

    // Get fromEmail and fromName from cache or settings
    const cacheKey = tenantId || 'default';
    let fromEmail = '';
    let fromName = 'Shilpani';

    if (transporterCache[cacheKey]) {
      fromEmail = transporterCache[cacheKey].fromEmail;
      fromName = transporterCache[cacheKey].fromName || 'Shilpani';
    } else {
      // Fallback: try to get from tenant settings
      if (tenantId) {
        try {
          const { getTenantConnection } = require('../config/tenantDatabase');
          const { createSettingsModel } = require('../models/tenantModels');
          const tenantConnection = await getTenantConnection(tenantId);
          const Settings = createSettingsModel(tenantConnection);
          const settings = await Settings.findOne();
          
          if (settings) {
            fromEmail = settings.smtp?.fromEmail || settings.email || process.env.EMAIL_USER || '';
            fromName = settings.companyName || 'Shilpani';
          }
        } catch (error) {
          // Use environment variable as fallback
          fromEmail = process.env.EMAIL_USER || '';
          fromName = process.env.EMAIL_FROM_NAME || 'Shilpani';
        }
      } else {
        fromEmail = process.env.EMAIL_USER || '';
        fromName = process.env.EMAIL_FROM_NAME || 'Shilpani';
      }
    }

    if (!fromEmail) {
      console.error('[Email] ❌ From email address not configured');
      console.error('[Email] Tenant ID:', tenantId);
      console.error('[Email] Available from cache:', !!transporterCache[cacheKey]);
      return {
        success: false,
        message: 'From email address not configured. Please set EMAIL_USER environment variable or configure SMTP settings.'
      };
    }
    
    console.log(`[Email] 📧 Preparing to send email:`, {
      from: `${fromName} <${fromEmail}>`,
      to: to,
      subject: subject,
      hasAttachments: !!(attachments && attachments.length > 0),
      attachmentCount: attachments ? attachments.length : 0
    });

    const mailOptions = {
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ''), // Strip HTML tags for plain text
      attachments: attachments || [] // Add attachments if provided
    };

    const info = await transporter.sendMail(mailOptions);
    
    console.log('✅ Email sent successfully:', info.messageId);
    
    return {
      success: true,
      messageId: info.messageId,
      message: 'Email sent successfully'
    };
  } catch (error) {
    console.error('❌ Error sending email:', error);
    console.error('[Email] Error details:', {
      message: error.message,
      code: error.code,
      command: error.command,
      response: error.response,
      responseCode: error.responseCode,
      stack: error.stack
    });
    return {
      success: false,
      message: error.message || 'Failed to send email',
      details: process.env.NODE_ENV === 'development' ? {
        code: error.code,
        command: error.command,
        response: error.response,
        responseCode: error.responseCode
      } : undefined
    };
  }
};

/**
 * Send order confirmation email
 * @param {Object} order - Order object
 * @param {string} tenantId - Tenant ID (required if order doesn't have tenantId)
 * @returns {Promise<Object>} - Result object
 */
const sendOrderConfirmationEmail = async (order, tenantId = null) => {
  const orderTenantId = tenantId || order.tenantId;
  
  if (!orderTenantId) {
    return {
      success: false,
      message: 'Tenant ID is required to send confirmation email'
    };
  }

  try {
    // Try to get settings from tenant database first
    let settings = null;
    try {
      const { getTenantConnection } = require('../config/tenantDatabase');
      const { createSettingsModel } = require('../models/tenantModels');
      const tenantConnection = await getTenantConnection(orderTenantId);
      const Settings = createSettingsModel(tenantConnection);
      settings = await Settings.findOne();
    } catch (error) {
      console.warn(`[Email] Could not load settings from tenant DB: ${error.message}`);
    }

    // Fallback to main database TenantSettings
    if (!settings) {
      try {
        settings = await TenantSettings.findOne({ tenantId: orderTenantId });
      } catch (error) {
        console.warn(`[Email] Could not load TenantSettings from main DB: ${error.message}`);
      }
    }

    // Use defaults if settings not found
    if (!settings) {
      settings = {
        companyName: process.env.EMAIL_FROM_NAME || 'Shilpani',
        email: process.env.EMAIL_USER || '',
        supportEmail: process.env.EMAIL_USER || ''
      };
    }
    const currencySymbol = order.currency === 'USD' ? '$' : order.currency === 'EUR' ? '€' : '₹';

    // Build order items HTML
    const itemsHtml = order.items.map(item => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #eee;">${item.name}</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity}</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">${currencySymbol}${(item.discountedPrice || item.price).toLocaleString()}</td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">${currencySymbol}${((item.discountedPrice || item.price) * item.quantity).toLocaleString()}</td>
      </tr>
    `).join('');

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
          .order-details { background: white; padding: 20px; margin: 20px 0; border-radius: 5px; }
          table { width: 100%; border-collapse: collapse; }
          th { background: #edf2f7; padding: 10px; text-align: left; }
          .total { font-size: 18px; font-weight: bold; color: #2d3748; }
          .footer { text-align: center; padding: 20px; color: #718096; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>${settings.companyName || 'Shilpani'}</h1>
            <p>Order Confirmation</p>
          </div>
          <div class="content">
            <h2>Thank you for your order, ${order.customer.name}!</h2>
            <p>Your order has been received and is being processed.</p>
            
            <div class="order-details">
              <h3>Order Details</h3>
              <p><strong>Order Number:</strong> ${order.orderNumber}</p>
              <p><strong>Order Date:</strong> ${new Date(order.createdAt).toLocaleDateString()}</p>
              
              <h4>Shipping Address:</h4>
              <p>
                ${order.customer.address.street}<br>
                ${order.customer.address.city}, ${order.customer.address.state} ${order.customer.address.zipCode}<br>
                ${order.customer.address.country}
              </p>
              
              <h4>Order Items:</h4>
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th style="text-align: center;">Quantity</th>
                    <th style="text-align: right;">Price</th>
                    <th style="text-align: right;">Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsHtml}
                </tbody>
              </table>
              
              <div style="margin-top: 20px; text-align: right;">
                <p>Subtotal: ${currencySymbol}${order.subtotal.toLocaleString()}</p>
                ${order.shipping > 0 ? `<p>Shipping: ${currencySymbol}${order.shipping.toLocaleString()}</p>` : ''}
                ${order.tax > 0 ? `<p>Tax: ${currencySymbol}${order.tax.toLocaleString()}</p>` : ''}
                ${order.discount > 0 ? `<p>Discount: -${currencySymbol}${order.discount.toLocaleString()}</p>` : ''}
                <p class="total">Total: ${currencySymbol}${order.total.toLocaleString()}</p>
              </div>
              
              <p><strong>Payment Method:</strong> ${order.payment.method === 'cod' ? 'Cash on Delivery' : order.payment.method}</p>
              <p><strong>Payment Status:</strong> ${order.payment.status}</p>
            </div>
            
            <p>We'll send you another email when your order ships.</p>
            <p>If you have any questions, please contact us at ${settings.supportEmail || settings.email}.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ${settings.companyName || 'Shilpani'}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return await sendEmail({
      tenantId: orderTenantId,
      to: order.customer.email,
      subject: `Order Confirmation - ${order.orderNumber || order._id}`,
      html
    });
  } catch (error) {
    console.error('Error sending order confirmation email:', error);
    return {
      success: false,
      message: error.message
    };
  }
};

/**
 * Send account creation email with auto-generated password
 * @param {Object} options - User options
 * @param {string} options.tenantId - Tenant ID to get SMTP settings from (optional - will use env vars if not provided)
 * @param {string} options.email - User email
 * @param {string} options.password - Auto-generated password
 * @param {string} options.name - User name
 * @returns {Promise<Object>} - Result object
 */
const sendAccountCreationEmail = async ({ tenantId, email, password, name }) => {
  try {
    // Try to get settings from tenant database first
    let settings = null;
    if (tenantId) {
      try {
        const { getTenantConnection } = require('../config/tenantDatabase');
        const { createSettingsModel } = require('../models/tenantModels');
        const tenantConnection = await getTenantConnection(tenantId);
        const Settings = createSettingsModel(tenantConnection);
        settings = await Settings.findOne();
      } catch (error) {
        console.warn(`[Email] Could not load settings from tenant DB: ${error.message}`);
      }

      // Fallback to main database TenantSettings
      if (!settings) {
        try {
          settings = await TenantSettings.findOne({ tenantId });
        } catch (error) {
          console.warn(`[Email] Could not load TenantSettings from main DB: ${error.message}`);
        }
      }
    }

    // Use defaults if settings not found
    if (!settings) {
      settings = {
        companyName: process.env.EMAIL_FROM_NAME || 'Shilpani',
        email: process.env.EMAIL_USER || '',
        supportEmail: process.env.EMAIL_USER || ''
      };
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
          .credentials { background: #edf2f7; padding: 15px; margin: 20px 0; border-radius: 5px; border-left: 4px solid #4299e1; }
          .password { font-size: 24px; font-weight: bold; color: #2d3748; font-family: monospace; letter-spacing: 2px; }
          .footer { text-align: center; padding: 20px; color: #718096; font-size: 12px; }
          .warning { background: #fff5f5; border-left: 4px solid #fc8181; padding: 15px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>${settings.companyName || 'Shilpani'}</h1>
            <p>Welcome! Your Account Has Been Created</p>
          </div>
          <div class="content">
            <h2>Hello ${name || 'there'}!</h2>
            <p>Your account has been successfully created. Here are your login credentials:</p>
            
            <div class="credentials">
              <p><strong>Email:</strong> ${email}</p>
              <p><strong>Password:</strong></p>
              <p class="password">${password}</p>
            </div>
            
            <div class="warning">
              <p><strong>⚠️ Important:</strong> Please save this password securely. For security reasons, we recommend changing your password after your first login.</p>
            </div>
            
            <p><strong>You can now log in to your account using these credentials to:</strong></p>
            <ul style="margin: 15px 0; padding-left: 20px;">
              <li>Track your order status</li>
              <li>View your order history</li>
              <li>Download invoices</li>
              <li>Update your profile and address</li>
              <li>Change your password</li>
            </ul>
            <p><strong>Login URL:</strong> <a href="${process.env.USER_FRONTEND_URL || process.env.FRONTEND_BASE_URL || 'http://localhost:3000'}" style="color: #4299e1;">${process.env.USER_FRONTEND_URL || process.env.FRONTEND_BASE_URL || 'http://localhost:3000'}</a></p>
            <p>If you have any questions, please contact us at ${settings.supportEmail || settings.email}.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ${settings.companyName || 'Shilpani'}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return await sendEmail({
      tenantId,
      to: email,
      subject: `Welcome to ${settings.companyName || 'Shilpani'} - Your Account Details`,
      html
    });
  } catch (error) {
    console.error('Error sending account creation email:', error);
    return {
      success: false,
      message: error.message
    };
  }
};

module.exports = {
  sendEmail,
  sendOrderConfirmationEmail,
  sendAccountCreationEmail,
  initializeTransporter
};

