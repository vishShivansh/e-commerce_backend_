# Suspension Data Access Control

This document explains how data-level access control works when a tenant is suspended.

## Problem

Previously, when a tenant was suspended, the tenant admin could still access and edit all modules/data because the subscription status check middleware was not applied to tenant admin routes.

## Solution

Added `checkSubscriptionStatus` middleware to all tenant admin routes to block access when tenant is suspended or expired.

## Implementation

### 1. Subscription Check Middleware

The `checkSubscriptionStatus` middleware in `src/backend/middleware/subscription.js`:
- Blocks access if tenant status is `suspended`
- Blocks access if tenant status is `expired` or subscription `endDate` has passed
- Allows access if tenant status is `active` or `trial`
- Bypasses check for `superadmin` role

### 2. Routes Updated

All tenant admin routes now include:
```javascript
router.use(protect);
router.use(setTenantContext);
router.use(checkSubscriptionStatus); // Block suspended/expired tenants
```

**Routes Updated:**
- ✅ `/api/products` - Products CRUD
- ✅ `/api/categories` - Categories CRUD
- ✅ `/api/subcategories` - Subcategories CRUD
- ✅ `/api/orders` - Orders management
- ✅ `/api/banners` - Banners CRUD
- ✅ `/api/blogs` - Blogs CRUD
- ✅ `/api/workshops` - Workshops CRUD
- ✅ `/api/seo` - SEO settings
- ✅ `/api/reviews` - Reviews management
- ✅ `/api/automation` - Automation posts
- ✅ `/api/workflows` - Workflows
- ✅ `/api/ai-config` - AI configuration

### 3. How It Works

#### When Tenant is Active:
```
1. Tenant admin logs in
2. Makes API request (e.g., GET /api/products)
3. Middleware checks:
   - ✅ User authenticated
   - ✅ Tenant context set
   - ✅ Subscription status: active
4. Request proceeds
5. Data filtered by tenantId
6. Response returned
```

#### When Tenant is Suspended:
```
1. Tenant admin logs in
2. Makes API request (e.g., GET /api/products)
3. Middleware checks:
   - ✅ User authenticated
   - ✅ Tenant context set
   - ❌ Subscription status: suspended
4. Request blocked
5. Returns 403 Forbidden:
   {
     "success": false,
     "message": "Your account has been suspended. Please contact support.",
     "status": "suspended",
     "tenantId": "..."
   }
```

## Testing

### Test Suspension Blocking

1. **Suspend a tenant:**
   ```bash
   POST /api/subscriptions/suspend
   { "tenantId": "..." }
   ```

2. **Try to access data as tenant admin:**
   ```bash
   GET /api/products
   Authorization: Bearer <tenant_admin_token>
   ```

3. **Expected Result:**
   ```json
   {
     "success": false,
     "message": "Your account has been suspended. Please contact support.",
     "status": "suspended",
     "tenantId": "..."
   }
   ```

### Test Reactivation

1. **Reactivate tenant:**
   ```bash
   POST /api/subscriptions/reactivate
   { "tenantId": "..." }
   ```

2. **Try to access data again:**
   ```bash
   GET /api/products
   ```

3. **Expected Result:**
   ```json
   {
     "success": true,
     "data": [...]
   }
   ```

## Frontend Handling

The frontend should handle suspension errors gracefully:

```javascript
// Example error handling
try {
  const response = await axios.get('/api/products');
  // Handle success
} catch (error) {
  if (error.response?.status === 403 && error.response?.data?.status === 'suspended') {
    // Show suspension message
    // Redirect to subscription page
    // Disable UI actions
  }
}
```

## Status Codes

- **403 Forbidden** - Tenant is suspended or expired
- **200 OK** - Tenant is active, request proceeds

## Error Messages

### Suspended:
```json
{
  "success": false,
  "message": "Your account has been suspended. Please contact support.",
  "status": "suspended",
  "tenantId": "..."
}
```

### Expired:
```json
{
  "success": false,
  "message": "Your subscription has expired. Please renew to continue.",
  "status": "expired",
  "tenantId": "...",
  "endDate": "2024-01-01T00:00:00.000Z"
}
```

## Bypass Rules

- **Superadmin** - Can always access (bypasses subscription check)
- **Public routes** - Not affected (e.g., `/api/public/*`)
- **SaaS admin routes** - Not affected (e.g., `/api/saas/*`)

## Data Protection

When suspended:
- ✅ **Data is preserved** - Not deleted
- ✅ **Access is blocked** - All API calls return 403
- ✅ **Frontend can show message** - Based on error response
- ✅ **Can be reactivated** - Data remains intact

## Next Steps

1. **Update frontend** to handle suspension errors
2. **Add suspension banner** in admin panel
3. **Add subscription status widget** in admin dashboard
4. **Add renewal flow** for expired subscriptions
5. **Send notifications** before expiration

