const Tenant = require('../models/Tenant');

/**
 * Subscription Service
 * Handles subscription billing cycles, renewals, and status management
 */
class SubscriptionService {
  /**
   * Activate subscription for a tenant
   * @param {String} tenantId - Tenant ID
   * @param {String} plan - Plan name (free, basic, pro, enterprise)
   * @param {String} billingCycle - 'monthly' or 'yearly'
   * @param {Date} startDate - Subscription start date (optional, defaults to now)
   * @returns {Object} Updated tenant
   */
  async activateSubscription(tenantId, plan, billingCycle = 'monthly', startDate = null) {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      const now = startDate || new Date();
      const endDate = this.calculateEndDate(now, billingCycle);

      tenant.plan = plan;
      tenant.status = 'active';
      tenant.subscription = {
        ...tenant.subscription,
        startDate: now,
        endDate: endDate,
        billingCycle: billingCycle,
        lastBillingDate: now,
        nextBillingDate: endDate,
        autoRenew: tenant.subscription?.autoRenew !== false,
        paymentStatus: 'paid'
      };

      await tenant.save();
      return tenant;
    } catch (error) {
      console.error('Error activating subscription:', error);
      throw error;
    }
  }

  /**
   * Calculate subscription end date based on billing cycle
   * @param {Date} startDate - Start date
   * @param {String} billingCycle - 'monthly' or 'yearly'
   * @returns {Date} End date
   */
  calculateEndDate(startDate, billingCycle) {
    const date = new Date(startDate);
    
    if (billingCycle === 'monthly') {
      date.setMonth(date.getMonth() + 1);
    } else if (billingCycle === 'yearly') {
      date.setFullYear(date.getFullYear() + 1);
    }
    
    return date;
  }

  /**
   * Renew subscription (for auto-renewal)
   * @param {String} tenantId - Tenant ID
   * @returns {Object} Updated tenant or null if not renewed
   */
  async renewSubscription(tenantId) {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      // Only renew if autoRenew is enabled and subscription is active
      if (!tenant.subscription?.autoRenew || tenant.status !== 'active') {
        return null;
      }

      const now = new Date();
      const billingCycle = tenant.subscription?.billingCycle || 'monthly';
      const newEndDate = this.calculateEndDate(now, billingCycle);

      tenant.subscription.endDate = newEndDate;
      tenant.subscription.lastBillingDate = now;
      tenant.subscription.nextBillingDate = newEndDate;
      tenant.subscription.paymentStatus = 'paid';
      tenant.status = 'active';

      await tenant.save();
      return tenant;
    } catch (error) {
      console.error('Error renewing subscription:', error);
      throw error;
    }
  }

  /**
   * Suspend tenant subscription
   * @param {String} tenantId - Tenant ID
   * @param {String} reason - Suspension reason (optional)
   * @returns {Object} Updated tenant
   */
  async suspendSubscription(tenantId, reason = '') {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      tenant.status = 'suspended';
      // Keep subscription dates but mark as suspended
      // This allows reactivation without losing subscription info

      await tenant.save();
      return tenant;
    } catch (error) {
      console.error('Error suspending subscription:', error);
      throw error;
    }
  }

  /**
   * Reactivate suspended subscription
   * @param {String} tenantId - Tenant ID
   * @returns {Object} Updated tenant
   */
  async reactivateSubscription(tenantId) {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      // Check if subscription is still valid
      const now = new Date();
      if (tenant.subscription?.endDate && tenant.subscription.endDate < now) {
        // Subscription expired, need to renew
        throw new Error('Subscription has expired. Please renew to reactivate.');
      }

      tenant.status = 'active';
      await tenant.save();
      return tenant;
    } catch (error) {
      console.error('Error reactivating subscription:', error);
      throw error;
    }
  }

  /**
   * Check and update expired subscriptions
   * This should be called by a scheduled job
   * @returns {Object} Summary of updates
   */
  async checkExpiredSubscriptions() {
    try {
      const now = new Date();
      
      // Find tenants with expired subscriptions
      const expiredTenants = await Tenant.find({
        status: 'active',
        'subscription.endDate': { $lt: now },
        'subscription.autoRenew': false
      });

      // Find tenants that need renewal (auto-renew enabled but expired)
      const renewalNeeded = await Tenant.find({
        status: 'active',
        'subscription.endDate': { $lt: now },
        'subscription.autoRenew': true
      });

      const results = {
        expired: [],
        renewed: [],
        errors: []
      };

      // Mark expired tenants as expired
      for (const tenant of expiredTenants) {
        try {
          tenant.status = 'expired';
          await tenant.save();
          results.expired.push(tenant._id.toString());
        } catch (error) {
          results.errors.push({ tenantId: tenant._id.toString(), error: error.message });
        }
      }

      // Auto-renew tenants with autoRenew enabled
      for (const tenant of renewalNeeded) {
        try {
          await this.renewSubscription(tenant._id);
          results.renewed.push(tenant._id.toString());
        } catch (error) {
          // If renewal fails, mark as expired
          tenant.status = 'expired';
          await tenant.save();
          results.errors.push({ tenantId: tenant._id.toString(), error: error.message });
        }
      }

      return results;
    } catch (error) {
      console.error('Error checking expired subscriptions:', error);
      throw error;
    }
  }

  /**
   * Get subscription status for a tenant
   * @param {String} tenantId - Tenant ID
   * @returns {Object} Subscription status info
   */
  async getSubscriptionStatus(tenantId) {
    try {
      const tenant = await Tenant.findById(tenantId).select('plan status subscription');
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      const now = new Date();
      const isExpired = tenant.subscription?.endDate && tenant.subscription.endDate < now;
      const daysRemaining = tenant.subscription?.endDate 
        ? Math.ceil((tenant.subscription.endDate - now) / (1000 * 60 * 60 * 24))
        : null;

      return {
        plan: tenant.plan,
        status: tenant.status,
        billingCycle: tenant.subscription?.billingCycle || 'monthly',
        startDate: tenant.subscription?.startDate,
        endDate: tenant.subscription?.endDate,
        nextBillingDate: tenant.subscription?.nextBillingDate,
        autoRenew: tenant.subscription?.autoRenew || false,
        paymentStatus: tenant.subscription?.paymentStatus || 'pending',
        isExpired,
        daysRemaining: daysRemaining !== null ? Math.max(0, daysRemaining) : null,
        isActive: tenant.status === 'active' && !isExpired
      };
    } catch (error) {
      console.error('Error getting subscription status:', error);
      throw error;
    }
  }

  /**
   * Update subscription plan
   * @param {String} tenantId - Tenant ID
   * @param {String} newPlan - New plan name
   * @param {String} billingCycle - New billing cycle (optional)
   * @returns {Object} Updated tenant
   */
  async updatePlan(tenantId, newPlan, billingCycle = null) {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      const oldPlan = tenant.plan;
      tenant.plan = newPlan;

      // If billing cycle is provided, update it
      if (billingCycle) {
        tenant.subscription = tenant.subscription || {};
        tenant.subscription.billingCycle = billingCycle;
        
        // Recalculate end date if subscription is active
        if (tenant.status === 'active' && tenant.subscription.startDate) {
          const now = new Date();
          tenant.subscription.endDate = this.calculateEndDate(now, billingCycle);
          tenant.subscription.nextBillingDate = tenant.subscription.endDate;
        }
      }

      await tenant.save();

      // Update modules based on new plan
      const moduleService = require('./moduleService');
      await moduleService.updateModulesForPlan(tenantId, newPlan);

      return tenant;
    } catch (error) {
      console.error('Error updating plan:', error);
      throw error;
    }
  }
}

module.exports = new SubscriptionService();

