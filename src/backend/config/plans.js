/**
 * Plan Pricing Configuration
 * Defines pricing for each plan and billing cycle
 */
const PLANS = {
  free: {
    name: 'Free',
    description: 'Basic features for small businesses',
    monthly: 0,
    yearly: 0,
    currency: 'INR',
    features: [
      'Up to 50 products',
      'Basic support',
      'Standard templates'
    ]
  },
  basic: {
    name: 'Basic',
    description: 'Perfect for growing businesses',
    monthly: 999, // ₹999/month
    yearly: 9999, // ₹9999/year (2 months free)
    currency: 'INR',
    features: [
      'Up to 500 products',
      'Blog module',
      'Reviews module',
      'Email support',
      'Custom domain'
    ]
  },
  pro: {
    name: 'Pro',
    description: 'Advanced features for established businesses',
    monthly: 2999, // ₹2999/month
    yearly: 29999, // ₹29999/year (2 months free)
    currency: 'INR',
    features: [
      'Unlimited products',
      'All modules',
      'Workshops module',
      'SEO tools',
      'Automation',
      'Priority support',
      'Custom domain'
    ]
  },
  enterprise: {
    name: 'Enterprise',
    description: 'Custom solutions for large organizations',
    monthly: 9999, // ₹9999/month
    yearly: 99999, // ₹99999/year (2 months free)
    currency: 'INR',
    features: [
      'Unlimited everything',
      'All modules',
      'AI Chatbot',
      'Dedicated support',
      'Custom integrations',
      'SLA guarantee',
      'Custom domain'
    ]
  }
};

/**
 * Get plan price
 * @param {String} plan - Plan name
 * @param {String} billingCycle - 'monthly' or 'yearly'
 * @returns {Number} Price in base currency
 */
const getPlanPrice = (plan, billingCycle = 'monthly') => {
  const planConfig = PLANS[plan];
  if (!planConfig) {
    return 0;
  }
  return billingCycle === 'yearly' ? planConfig.yearly : planConfig.monthly;
};

/**
 * Calculate prorated amount for plan change
 * @param {String} currentPlan - Current plan
 * @param {String} newPlan - New plan
 * @param {String} billingCycle - Billing cycle
 * @param {Date} subscriptionStart - Subscription start date
 * @param {Date} subscriptionEnd - Subscription end date
 * @returns {Number} Prorated amount
 */
const calculateProratedAmount = (currentPlan, newPlan, billingCycle, subscriptionStart, subscriptionEnd) => {
  const now = new Date();
  const totalDays = Math.ceil((subscriptionEnd - subscriptionStart) / (1000 * 60 * 60 * 24));
  const remainingDays = Math.ceil((subscriptionEnd - now) / (1000 * 60 * 60 * 24));
  
  if (remainingDays <= 0) {
    return 0;
  }
  
  const currentPrice = getPlanPrice(currentPlan, billingCycle);
  const newPrice = getPlanPrice(newPlan, billingCycle);
  
  // Calculate unused credit from current plan
  const unusedCredit = (currentPrice / totalDays) * remainingDays;
  
  // Calculate cost for new plan for remaining period
  const newPlanCost = (newPrice / totalDays) * remainingDays;
  
  // If upgrading, charge the difference
  // If downgrading, credit will be applied to next billing cycle
  return Math.max(0, newPlanCost - unusedCredit);
};

module.exports = {
  PLANS,
  getPlanPrice,
  calculateProratedAmount
};

