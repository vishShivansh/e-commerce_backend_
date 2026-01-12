# Tenant Frontend URL Configuration

This document explains how tenant frontend URLs are configured and managed in the SaaS platform.

## Overview

Each tenant can have a configured `frontendUrl` that specifies where their customer-facing frontend is accessible. This enables multi-tenant routing and proper tenant isolation.

## Implementation

### 1. Tenant Model

The `Tenant` model now includes a `frontendUrl` field:

```javascript
frontendUrl: {
  type: String,
  trim: true,
  default: function() {
    // Auto-generates from subdomain if not provided
    if (this.subdomain) {
      const baseUrl = process.env.FRONTEND_BASE_URL || 'http://localhost:3001';
      if (baseUrl.includes('localhost')) {
        return `${baseUrl.replace('localhost', `${this.subdomain}.localhost`)}`;
      }
      return `http://${this.subdomain}.${baseUrl.replace(/^https?:\/\//, '')}`;
    }
    return null;
  }
}
```

### 2. SaaS Admin UI

#### Tenant Creation (`TenantCreate.js`)
- Added `frontendUrl` input field
- Optional field - auto-generates from subdomain if left empty
- Placeholder shows example: `http://acme.yoursaas.com or http://localhost:3001`

#### Tenant Edit (`TenantEdit.js`)
- Can update `frontendUrl` for existing tenants
- Shows current value if set

#### Tenant Detail (`TenantDetail.js`)
- Displays `frontendUrl` as a clickable link
- Opens in new tab

### 3. Backend API

#### Public Endpoint: `/api/public/tenant`
- Detects tenant from request hostname (subdomain or custom domain)
- Returns tenant info including `frontendUrl`
- Used by frontend to identify current tenant

#### SaaS Routes
- `POST /api/saas/tenants` - Accepts `frontendUrl` in request body
- `PUT /api/saas/tenants/:id` - Can update `frontendUrl`

### 4. Frontend User Detection

#### Tenant Detection Utility (`src/frontend-user/src/utils/tenantDetection.js`)
- `getSubdomain()` - Extracts subdomain from current URL
- `fetchTenantInfo()` - Fetches tenant info from backend
- `initializeTenant()` - Initializes tenant context on app load
- `getTenant()` - Gets tenant from localStorage (synchronous)

#### Redux Store (`tenantSlice.js`)
- `loadTenant` action - Loads tenant info on app initialization
- Stores tenant in Redux state and localStorage
- Automatically called when app loads

#### App.js Integration
- Calls `loadTenant()` on app mount
- Loads tenant context before fetching other data
- Ensures all API calls are tenant-aware

## Usage

### For Super Admin

1. **Create Tenant:**
   - Go to SaaS Admin Panel → Tenants → Create
   - Fill in tenant name, subdomain
   - Optionally set `frontendUrl` (auto-generates if empty)
   - Click "Create Tenant"

2. **Update Frontend URL:**
   - Go to Tenant Detail page
   - Click "Edit Tenant"
   - Update `frontendUrl` field
   - Save changes

3. **View Frontend URL:**
   - Go to Tenant Detail page
   - See `frontendUrl` displayed
   - Click link to open tenant's frontend

### For Development

#### Local Development Setup

1. **Configure hosts file** (for subdomain routing):
   ```
   # Windows: C:\Windows\System32\drivers\etc\hosts
   # Linux/Mac: /etc/hosts
   
   127.0.0.1 tenant1.localhost
   127.0.0.1 tenant2.localhost
   ```

2. **Access tenant frontend:**
   - `http://tenant1.localhost:3001` - Tenant 1's frontend
   - `http://tenant2.localhost:3001` - Tenant 2's frontend

3. **Backend automatically detects tenant** from subdomain

#### Production Setup

1. **DNS Configuration:**
   - Point `*.yoursaas.com` to your server
   - Or configure individual subdomains

2. **Reverse Proxy (Nginx):**
   ```nginx
   server {
       server_name *.yoursaas.com;
       location / {
           proxy_pass http://localhost:3001;
           proxy_set_header Host $host;
       }
   }
   ```

3. **Frontend URL Examples:**
   - `http://tenant1.yoursaas.com`
   - `http://tenant2.yoursaas.com`
   - Or custom domains: `http://tenant1.com`

## How It Works

### Flow Diagram

```
1. User visits: http://tenant1.localhost:3001
   ↓
2. Frontend detects subdomain: "tenant1"
   ↓
3. Frontend calls: GET /api/public/tenant
   ↓
4. Backend detects tenant from hostname
   ↓
5. Returns tenant info including frontendUrl
   ↓
6. Frontend stores tenant in Redux/localStorage
   ↓
7. All subsequent API calls include tenant context
   ↓
8. Backend filters all data by tenantId
```

### Tenant Detection Priority

1. **Custom Domain** - Full hostname match (e.g., `tenant1.com`)
2. **Subdomain** - First part of hostname (e.g., `tenant1.yoursaas.com`)
3. **Fallback** - No tenant found (returns 404, app continues with default behavior)

## Environment Variables

### Backend (.env)
```env
FRONTEND_BASE_URL=http://localhost:3001  # Base URL for auto-generating frontendUrl
```

### Frontend User (.env)
```env
REACT_APP_API_URL=http://localhost:5000  # Backend API URL
```

## Testing

1. **Create a tenant** via SaaS admin:
   - Name: "Test Tenant"
   - Subdomain: "test"
   - Frontend URL: (auto-generated or manual)

2. **Access frontend:**
   - `http://test.localhost:3001` (if using localhost)
   - Or the configured `frontendUrl`

3. **Verify tenant detection:**
   - Check browser console for tenant info
   - Check Redux DevTools for tenant state
   - Verify API calls include tenant context

## Troubleshooting

### Tenant Not Detected

1. **Check hostname:**
   - Ensure subdomain is correct
   - Check hosts file configuration
   - Verify DNS settings (production)

2. **Check backend:**
   - Verify tenant exists in database
   - Check tenant status is "active"
   - Verify subdomain/customDomain matches

3. **Check frontend:**
   - Check browser console for errors
   - Verify API call to `/api/public/tenant`
   - Check Redux state for tenant

### Frontend URL Not Working

1. **Verify URL format:**
   - Must be valid URL (http:// or https://)
   - Include protocol
   - No trailing slash

2. **Check CORS:**
   - Ensure backend allows frontend origin
   - Check CORS configuration

3. **Check tenant status:**
   - Tenant must be "active"
   - Suspended/expired tenants won't work

## Next Steps

- [ ] Add tenant switching UI (for superadmin)
- [ ] Add tenant validation on frontend URL
- [ ] Add redirect logic if tenant URL doesn't match current URL
- [ ] Add tenant-specific branding/theming
- [ ] Add tenant analytics

