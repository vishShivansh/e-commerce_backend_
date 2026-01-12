# Subscription Management System

This document explains how subscription plans, billing cycles, and suspension work in the SaaS platform.

## Overview

The subscription system manages:
- **Plans**: free, basic, pro, enterprise
- **Billing Cycles**: monthly, yearly
- **Status**: active, suspended, trial, expired
- **Auto-renewal**: Automatic subscription renewal
- **Payment tracking**: Payment status and methods

## Tenant Model Updates

### Subscription Fields

```javascript
subscription: {
  startDate: Date,           // When subscription started
  endDate: Date,             // When subscription expires
  billingCycle: String,     // 'monthly' or 'yearly'
  autoRenew: Boolean,        // Auto-renew on expiration
  lastBillingDate: Date,    // Last successful billing
  nextBillingDate: Date,    // Next billing date
  paymentStatus: String,    // 'paid', 'pending', 'failed', 'refunded'
  paymentMethod: String,    // 'razorpay', 'stripe', 'manual', 'free'
  paymentId: String         // Payment gateway transaction ID
}
```

## Subscription Service

### Key Methods

#### 1. `activateSubscription(tenantId, plan, billingCycle, startDate)`
Activates a subscription for a tenant.

```javascript
// Example: Activate monthly basic plan
await subscriptionService.activateSubscription(
  tenantId,
  'basic',
  'monthly',
  new Date() // Optional, defaults to now
);
```

#### 2. `renewSubscription(tenantId)`
Renews subscription if auto-renew is enabled.

```javascript
// Automatically renews based on billing cycle
await subscriptionService.renewSubscription(tenantId);
```

#### 3. `suspendSubscription(tenantId, reason)`
Suspends a tenant's subscription.

```javascript
await subscriptionService.suspendSubscription(tenantId, 'Payment failed');
```

#### 4. `reactivateSubscription(tenantId)`
Reactivates a suspended subscription.

```javascript
await subscriptionService.reactivateSubscription(tenantId);
```

#### 5. `checkExpiredSubscriptions()`
Checks and updates expired subscriptions (for scheduled jobs).

```javascript
const results = await subscriptionService.checkExpiredSubscriptions();
// Returns: { expired: [], renewed: [], errors: [] }
```

#### 6. `getSubscriptionStatus(tenantId)`
Gets detailed subscription status.

```javascript
const status = await subscriptionService.getSubscriptionStatus(tenantId);
// Returns: plan, status, billingCycle, daysRemaining, isExpired, etc.
```

## API Routes

### Get Subscription Status
```
GET /api/subscriptions/status/:tenantId
```
Returns subscription status for a tenant.

**Response:**
```json
{
  "success": true,
  "subscription": {
    "plan": "basic",
    "status": "active",
    "billingCycle": "monthly",
    "startDate": "2024-01-01T00:00:00.000Z",
    "endDate": "2024-02-01T00:00:00.000Z",
    "nextBillingDate": "2024-02-01T00:00:00.000Z",
    "autoRenew": true,
    "paymentStatus": "paid",
    "isExpired": false,
    "daysRemaining": 15,
    "isActive": true
  }
}
```

### Activate Subscription
```
POST /api/subscriptions/activate
Body: { tenantId, plan, billingCycle, startDate }
```
Activates a subscription (Superadmin only).

### Suspend Subscription
```
POST /api/subscriptions/suspend
Body: { tenantId, reason }
```
Suspends a tenant (Superadmin only).

### Reactivate Subscription
```
POST /api/subscriptions/reactivate
Body: { tenantId }
```
Reactivates a suspended tenant (Superadmin only).

### Renew Subscription
```
POST /api/subscriptions/renew
Body: { tenantId }
```
Manually renews a subscription (Superadmin only).

### Update Plan
```
PUT /api/subscriptions/plan
Body: { tenantId, plan, billingCycle }
```
Updates tenant's plan (Superadmin only).

## Middleware

### `checkSubscriptionStatus`
Middleware to block access for suspended/expired tenants.

```javascript
const { checkSubscriptionStatus } = require('../middleware/subscription');

router.use(checkSubscriptionStatus);
```

**Blocks access if:**
- Status is `suspended`
- Status is `expired` or subscription endDate has passed

**Allows access if:**
- Status is `active`
- Status is `trial` (with potential limits)

### `checkPlanAccess(requiredPlan)`
Middleware to check if tenant's plan supports a feature.

```javascript
const { checkPlanAccess } = require('../middleware/subscription');

router.get('/premium-feature', checkPlanAccess('pro'), (req, res) => {
  // Only pro/enterprise plans can access
});
```

## How Suspended Plans Work

### Suspension Process

1. **Manual Suspension** (Superadmin):
   ```javascript
   POST /api/subscriptions/suspend
   { tenantId: "...", reason: "Payment failed" }
   ```
   - Sets tenant status to `suspended`
   - Keeps subscription dates intact
   - Blocks all API access

2. **Automatic Suspension** (via scheduled job):
   - When subscription expires and auto-renew is disabled
   - Status changes to `expired`
   - Blocks all API access

### What Happens When Suspended

- **API Access**: Blocked (403 Forbidden)
- **Frontend Access**: Can show suspension message
- **Data**: Preserved (not deleted)
- **Subscription Info**: Retained for reactivation

### Reactivation

1. **Manual Reactivation**:
   ```javascript
   POST /api/subscriptions/reactivate
   { tenantId: "..." }
   ```
   - Checks if subscription is still valid
   - If expired, requires renewal first
   - Sets status back to `active`

2. **Auto-renewal**:
   - If `autoRenew: true` and subscription expires
   - Automatically renews and extends endDate
   - Keeps status as `active`

## Billing Cycles

### Monthly Billing
- **Duration**: 30 days from start date
- **Example**: Start Jan 1 → End Feb 1
- **Next Billing**: Feb 1

### Yearly Billing
- **Duration**: 365 days from start date
- **Example**: Start Jan 1, 2024 → End Jan 1, 2025
- **Next Billing**: Jan 1, 2025

### Calculation
```javascript
// Monthly: Add 1 month
endDate = startDate + 1 month

// Yearly: Add 1 year
endDate = startDate + 1 year
```

## Scheduled Jobs

### Check Expired Subscriptions

Run this script periodically to check and update expired subscriptions:

```bash
# Manual run
node src/backend/scripts/checkExpiredSubscriptions.js

# Or via cron (daily at 2 AM)
0 2 * * * cd /path/to/project && node src/backend/scripts/checkExpiredSubscriptions.js
```

**What it does:**
1. Finds tenants with expired subscriptions
2. If `autoRenew: false` → Sets status to `expired`
3. If `autoRenew: true` → Automatically renews subscription
4. Updates `endDate` and `nextBillingDate`

### Setup Cron Job (Linux/Mac)

```bash
# Edit crontab
crontab -e

# Add this line (runs daily at 2 AM)
0 2 * * * cd /path/to/your/project && node src/backend/scripts/checkExpiredSubscriptions.js >> /var/log/subscription-check.log 2>&1
```

### Setup Scheduled Task (Windows)

1. Open Task Scheduler
2. Create Basic Task
3. Set trigger: Daily at 2 AM
4. Action: Start a program
5. Program: `node`
6. Arguments: `src/backend/scripts/checkExpiredSubscriptions.js`
7. Start in: Project directory

## Usage Examples

### Activate Basic Plan (Monthly)
```javascript
POST /api/subscriptions/activate
{
  "tenantId": "507f1f77bcf86cd799439011",
  "plan": "basic",
  "billingCycle": "monthly"
}
```

### Activate Pro Plan (Yearly)
```javascript
POST /api/subscriptions/activate
{
  "tenantId": "507f1f77bcf86cd799439011",
  "plan": "pro",
  "billingCycle": "yearly"
}
```

### Suspend Tenant
```javascript
POST /api/subscriptions/suspend
{
  "tenantId": "507f1f77bcf86cd799439011",
  "reason": "Payment failed - card declined"
}
```

### Check Status
```javascript
GET /api/subscriptions/status/507f1f77bcf86cd799439011
```

## Integration with Routes

### Protect Routes with Subscription Check

```javascript
const { checkSubscriptionStatus } = require('../middleware/subscription');

// Apply to all routes
router.use(checkSubscriptionStatus);

// Or to specific routes
router.get('/products', checkSubscriptionStatus, async (req, res) => {
  // Only active tenants can access
});
```

### Protect Features by Plan

```javascript
const { checkPlanAccess } = require('../middleware/subscription');

// Only pro/enterprise plans
router.get('/analytics', checkPlanAccess('pro'), async (req, res) => {
  // Analytics feature
});
```

## Status Flow

```
trial → active → suspended → active (reactivated)
  ↓
expired (if not renewed)
  ↓
active (if auto-renewed)
```

## Best Practices

1. **Run scheduled job daily** to check expired subscriptions
2. **Check subscription status** before critical operations
3. **Show clear messages** to users when suspended/expired
4. **Preserve data** when suspending (don't delete)
5. **Log all subscription changes** for audit trail
6. **Send notifications** before expiration (7 days, 1 day)

## Next Steps

- [ ] Add email notifications for expiration warnings
- [ ] Integrate with payment gateway (Razorpay/Stripe)
- [ ] Add subscription history/audit log
- [ ] Add grace period for expired subscriptions
- [ ] Add subscription upgrade/downgrade logic
- [ ] Add prorated billing for plan changes

