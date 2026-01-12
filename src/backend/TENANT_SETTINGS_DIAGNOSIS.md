# Tenant Settings Diagnosis & Fix Guide

## Problem
Tenants that have settings data are not able to fetch it on the user web frontend.

## Root Causes Identified

1. **Missing Settings Reference**: TenantSettings exist with correct `tenantId`, but `tenant.settings` field is not set
2. **Broken Settings Reference**: Tenant has `settings` field pointing to a non-existent TenantSettings document
3. **Mismatched tenantId**: Settings document exists but `settings.tenantId` doesn't match `tenant._id`
4. **Tenant Status**: Tenant status is not 'active' or 'trial', blocking public API access
5. **Missing Subdomain/Domain**: Tenant has no subdomain or customDomain, so tenant detection fails

## How Settings Are Fetched

### Frontend Flow
1. Frontend sends request to `/api/public/settings`
2. Frontend includes `X-Frontend-Host` header with `window.location.hostname`
3. Backend uses `getTenantFromRequest()` to identify tenant from:
   - `X-Frontend-Host` header (preferred)
   - `Origin` or `Referer` header
   - `Host` header
4. Backend looks up TenantSettings by `tenantId: tenant._id`
5. If not found, creates default settings and links to tenant

### Backend Settings Endpoint (`/api/public/settings`)
- Primary lookup: `TenantSettings.findOne({ tenantId: tenant._id })`
- Fallback: If tenant has `settings` reference, try `TenantSettings.findById(tenant.settings)`
- Auto-fix: If settings found but not linked, automatically links them
- Auto-create: If no settings exist, creates default settings

## Diagnostic Tools

### 1. Check Tenant Settings (Existing)
```bash
node src/backend/scripts/checkTenantSettings.js
```
Shows basic information about tenants and their settings.

### 2. Diagnose Tenant Settings (New)
```bash
node src/backend/scripts/diagnoseTenantSettings.js
```
Comprehensive diagnosis that:
- Checks all tenants
- Identifies specific issues
- Provides detailed recommendations
- Shows which tenants are working vs. have issues

### 3. Fix Tenant Settings (New)
```bash
# Dry run (shows what would be fixed)
node src/backend/scripts/fixTenantSettings.js

# Apply fixes
node src/backend/scripts/fixTenantSettings.js --apply
```
Automatically fixes common issues:
- Links existing settings to tenants
- Removes broken references
- Fixes mismatched tenantId in settings
- Reports tenants that need manual intervention

## Common Issues & Fixes

### Issue 1: Settings Exist But Not Linked
**Symptoms**: Settings found via `tenantId` lookup but `tenant.settings` is null

**Fix**:
```javascript
await Tenant.findByIdAndUpdate(tenantId, { settings: settingsId });
```

**Auto-fix**: Run `fixTenantSettings.js --apply`

### Issue 2: Broken Settings Reference
**Symptoms**: Tenant has `settings` field but document doesn't exist

**Fix**:
```javascript
// Clear broken reference
await Tenant.findByIdAndUpdate(tenantId, { $unset: { settings: 1 } });
// Then link to correct settings or let it auto-create
```

**Auto-fix**: Run `fixTenantSettings.js --apply`

### Issue 3: Settings tenantId Mismatch
**Symptoms**: Settings document exists but `settings.tenantId` doesn't match `tenant._id`

**Fix**:
```javascript
await TenantSettings.findByIdAndUpdate(settingsId, { tenantId: tenantId });
```

**Auto-fix**: Run `fixTenantSettings.js --apply`

### Issue 4: Tenant Status Blocking Access
**Symptoms**: Tenant exists but status is 'suspended' or 'expired'

**Fix**:
```javascript
await Tenant.findByIdAndUpdate(tenantId, { status: 'active' });
// or
await Tenant.findByIdAndUpdate(tenantId, { status: 'trial' });
```

**Note**: Only 'active' and 'trial' tenants can access public routes.

### Issue 5: No Subdomain/Domain
**Symptoms**: Tenant cannot be detected because no subdomain or customDomain

**Fix**:
```javascript
await Tenant.findByIdAndUpdate(tenantId, { 
  subdomain: 'your-subdomain' 
});
// or
await Tenant.findByIdAndUpdate(tenantId, { 
  customDomain: 'yourdomain.com' 
});
```

## Improved Settings Endpoint

The `/api/public/settings` endpoint has been enhanced to:
1. Try multiple lookup methods (tenantId, tenant.settings reference)
2. Auto-fix common issues (mismatched tenantId, missing links)
3. Provide detailed logging for debugging
4. Handle edge cases gracefully

## Testing

1. Run diagnosis:
   ```bash
   node src/backend/scripts/diagnoseTenantSettings.js
   ```

2. Review issues found

3. Apply auto-fixes:
   ```bash
   node src/backend/scripts/fixTenantSettings.js --apply
   ```

4. Test frontend:
   - Visit tenant subdomain (e.g., `tenant.localhost:3000`)
   - Check browser console for errors
   - Check backend logs for `[Settings]` messages
   - Verify settings are loaded in Redux store

## Debugging

### Backend Logs
Look for `[Settings]` prefixed logs:
- `[Settings] ✅ Tenant found` - Tenant detection successful
- `[Settings] ✅ Found settings via tenantId lookup` - Settings found
- `[Settings] ⚠️  No settings found` - Settings missing
- `[Settings] ✅ Created default TenantSettings` - Auto-created settings

### Frontend
Check Redux store:
```javascript
// In browser console
window.__REDUX_DEVTOOLS_EXTENSION__ && window.__REDUX_DEVTOOLS_EXTENSION__()
// Or check: state.settings.data
```

### Network Tab
Check `/api/public/settings` request:
- Headers: Should include `X-Frontend-Host`
- Response: Should have `success: true` and `data` object
- Status: Should be 200 (not 404 or 500)

## Prevention

To prevent these issues:
1. Always link settings when creating: `tenant.settings = settings._id`
2. Always set `settings.tenantId = tenant._id` when creating settings
3. Use the fix script after bulk operations
4. Monitor logs for `[Settings]` warnings

