# Services Startup Guide

When you run `npm start` from the root directory, all 4 services will start automatically.

## Services Configuration

### 1. Backend Server
- **Script**: `npm run server`
- **Location**: `src/backend`
- **Port**: `5000` (default)
- **Command**: `cd src/backend && npm run dev` (uses nodemon)
- **Status**: ✅ Configured

### 2. Admin Frontend (Tenant Admin Panel)
- **Script**: `npm run admin`
- **Location**: `src/frontend`
- **Port**: `3001`
- **Command**: `cd src/frontend && npm start`
- **URL**: `http://localhost:3001`
- **Status**: ✅ Configured

### 3. User Frontend (Customer Storefront)
- **Script**: `npm run user`
- **Location**: `src/frontend-user`
- **Port**: `3000`
- **Command**: `cd src/frontend-user && npm start`
- **URL**: `http://localhost:3000`
- **Status**: ✅ Configured

### 4. SaaS Admin Frontend (Super Admin Panel)
- **Script**: `npm run saas`
- **Location**: `src/frontend-saas`
- **Port**: `3002`
- **Command**: `cd src/frontend-saas && npm start`
- **URL**: `http://localhost:3002`
- **Status**: ✅ Configured

## How to Start All Services

### From Root Directory:
```bash
npm start
```

or

```bash
npm run dev
```

Both commands do the same thing - start all 4 services concurrently.

## What You'll See

When you run `npm start`, you'll see output from all 4 services with color-coded prefixes:
- `[BACKEND]` - Backend server logs (blue)
- `[ADMIN]` - Admin frontend logs (green)
- `[USER]` - User frontend logs (yellow)
- `[SAAS]` - SaaS admin frontend logs (magenta)

## Expected Output

```
[BACKEND] 🚀 Server is running on port 5000
[ADMIN] Compiled successfully!
[ADMIN] You can now view admin-panel-frontend in the browser.
[ADMIN]   Local:            http://localhost:3001
[USER] Compiled successfully!
[USER] You can now view shilpani-user-frontend in the browser.
[USER]   Local:            http://localhost:3000
[SAAS] Compiled successfully!
[SAAS] You can now view frontend-saas in the browser.
[SAAS]   Local:            http://localhost:3002
```

## Access URLs

- **Backend API**: `http://localhost:5000/api`
- **User Storefront**: `http://localhost:3000`
- **Admin Panel**: `http://localhost:3001`
- **SaaS Admin Panel**: `http://localhost:3002`

## Login Credentials

### SaaS Admin Panel (Super Admin)
- **URL**: `http://localhost:3002`
- **Email**: `superadmin@admin.com`
- **Password**: `admin123`
- **Role**: `superadmin`
- **Access**: Full platform management (tenants, modules, analytics)

### Admin Panel (Tenant Admin)
- **URL**: `http://localhost:3001`
- **Email**: `admin@admin.com` (or tenant-specific admin)
- **Password**: `admin123` (or tenant-specific password)
- **Role**: `tenant_admin` or `admin`
- **Access**: Manage tenant's own store

## Troubleshooting

### If a service doesn't start:

1. **Check if port is in use:**
   ```bash
   # Windows
   netstat -ano | findstr :3000
   netstat -ano | findstr :3001
   netstat -ano | findstr :3002
   netstat -ano | findstr :5000
   ```

2. **Install dependencies:**
   ```bash
   npm run install-all
   ```

3. **Start services individually to see errors:**
   ```bash
   # Backend
   cd src/backend && npm run dev
   
   # Admin Frontend
   cd src/frontend && npm start
   
   # User Frontend
   cd src/frontend-user && npm start
   
   # SaaS Frontend
   cd src/frontend-saas && npm start
   ```

## Notes

- All services use `concurrently` to run in parallel
- Each frontend has its own PORT configured in its package.json
- Backend uses nodemon for auto-reload in dev mode
- Make sure MongoDB is running for the backend to work properly

