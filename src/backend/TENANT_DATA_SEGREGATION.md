# Tenant Data Segregation Implementation

This document describes the implementation of tenant-level data segregation for the SaaS platform.

## Overview

All data in the system is now segregated by `tenantId`, ensuring complete data isolation between tenants. Superadmins can access all data, while tenant admins and users can only access data belonging to their tenant.

## Changes Made

### 1. Model Updates

All data models have been updated to include a `tenantId` field:

- ✅ **User** - `tenantId` required (except for `superadmin` role)
- ✅ **Product** - `tenantId` required with indexes
- ✅ **Order** - `tenantId` required with indexes
- ✅ **Category** - `tenantId` required, unique name per tenant
- ✅ **Subcategory** - `tenantId` required, unique name per category and tenant
- ✅ **Banner** - `tenantId` required with indexes
- ✅ **Blog** - `tenantId` required, unique slug per tenant
- ✅ **Review** - `tenantId` required with indexes
- ✅ **Workshop** - `tenantId` required, unique slug per tenant
- ✅ **WorkshopBooking** - `tenantId` required with indexes
- ✅ **SEO** - `tenantId` required, unique page per tenant
- ✅ **Automation** - `tenantId` required with indexes
- ✅ **Workflow** - `tenantId` required with indexes
- ✅ **Conversation** - `tenantId` required with indexes
- ✅ **AIConfig** - `tenantId` required, unique per tenant

### 2. Middleware

#### Tenant Context Middleware (`src/backend/middleware/tenant.js`)

- **`setTenantContext`**: Extracts tenant context from:
  1. User's `tenantId` (for authenticated users)
  2. Subdomain or custom domain
  3. `X-Tenant-Id` header (for superadmin)

- **`buildTenantQuery`**: Helper to build tenant-aware queries
- **`ensureTenantId`**: Ensures `tenantId` is set when creating records
- **`filterByTenant`**: Automatically filters queries by tenant

#### Auth Middleware Updates

- Updated to automatically set `req.tenantId` from user's `tenantId` (except superadmin)

### 3. Route Updates

Routes updated with tenant filtering:

- ✅ **Products** (`/api/products`) - All CRUD operations filtered by tenant
- ✅ **Categories** (`/api/categories`) - All CRUD operations filtered by tenant
- ✅ **Orders** (`/api/orders`) - All operations filtered by tenant, including public POST

### 4. Migration Script

Created `src/backend/scripts/migrateTenantData.js` to migrate existing data:

```bash
# Dry run (no changes)
npm run migrate-tenant-dry

# Live migration
npm run migrate-tenant

# Migrate to specific tenant
cd src/backend && node scripts/migrateTenantData.js --tenant-id=<tenant-id>
```

The script:
- Creates a default tenant if none exists
- Assigns all existing data to the default tenant
- Updates all models that need `tenantId`
- Handles users (excluding superadmin)

## How It Works

### For Regular Users/Admins

1. User logs in → JWT contains user's `tenantId`
2. Auth middleware extracts `tenantId` from user
3. Tenant middleware sets `req.tenantId`
4. All queries automatically filter by `tenantId`
5. All new records automatically get `tenantId` set

### For Superadmin

1. Superadmin logs in → No `tenantId` in JWT
2. Can access all tenants by:
   - Not specifying tenant (sees all data)
   - Specifying tenant via `X-Tenant-Id` header
   - Specifying tenant via subdomain/custom domain

### For Public Routes

1. Public routes (like order creation) get tenant from:
   - Subdomain/custom domain
   - First product's `tenantId`
   - `X-Tenant-Id` header

## Remaining Routes to Update

The following routes still need tenant filtering (follow the pattern from products/categories/orders):

- `banners.js`
- `blogs.js`
- `subcategories.js`
- `reviews.js`
- `workshops.js`
- `workshopBookings.js`
- `seo.js`
- `automation.js`
- `workflows.js`
- `conversations.js`
- `aiConfig.js`
- `public.js` (needs special handling for tenant resolution)

## Indexes Added

Compound indexes added for performance:

- `{ tenantId: 1, category: 1 }` - Products
- `{ tenantId: 1, isActive: 1 }` - Products
- `{ name: 1, tenantId: 1 }` - Categories (unique)
- `{ name: 1, category: 1, tenantId: 1 }` - Subcategories (unique)
- `{ tenantId: 1, status: 1 }` - Orders
- `{ slug: 1, tenantId: 1 }` - Blogs, Workshops (unique)
- And more...

## Testing

1. **Create a tenant** via SaaS admin panel
2. **Create a tenant admin user** with that tenant's `tenantId`
3. **Login as tenant admin** and verify:
   - Can only see their tenant's data
   - Can only create records for their tenant
   - Cannot access other tenants' data
4. **Login as superadmin** and verify:
   - Can see all tenants' data
   - Can specify tenant via header

## Security Notes

- All queries automatically filter by `tenantId` when using `buildTenantQuery()`
- Never trust client-provided `tenantId` - always use `req.tenantId` from middleware
- Superadmin can bypass tenant filtering but should use `X-Tenant-Id` header when needed
- Public routes must validate tenant context before creating records

## Next Steps

1. Update remaining routes with tenant filtering
2. Update frontend to handle tenant context
3. Add tenant selection UI for superadmin
4. Test multi-tenant scenarios thoroughly
5. Update public routes to resolve tenant from subdomain/domain

