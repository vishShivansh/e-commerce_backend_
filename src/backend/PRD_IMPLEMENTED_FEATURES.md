# Product Requirements Document (PRD)
## Implemented Features - Admin & User Interfaces

**Project:** Shilpani Website  
**Document Version:** 1.0  
**Last Updated:** Current  
**Status:** Implementation Complete

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Architecture Overview](#architecture-overview)
3. [Admin Panel Features](#admin-panel-features)
4. [User-Facing Website Features](#user-facing-website-features)
5. [Backend API Features](#backend-api-features)
6. [Automation & Workflow Features](#automation--workflow-features)
7. [Technical Stack](#technical-stack)
8. [Database Models](#database-models)
9. [API Endpoints Summary](#api-endpoints-summary)

---

## Executive Summary

This document outlines all implemented features across the Shilpani Website platform, including:
- **Admin Panel** (Port 3001): Full content management system
- **User Website** (Port 3000): Public-facing e-commerce website
- **Backend API** (Port 5000): RESTful API with MongoDB
- **Automation Service**: AI-powered workflow orchestration

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    USER WEBSITE (Port 3000)                  │
│  React + Redux + Tailwind CSS                                │
│  - Home, Products, Categories, Blogs, Reviews                │
└──────────────────────┬────────────────────────────────────────┘
                       │
┌──────────────────────┴────────────────────────────────────────┐
│                    ADMIN PANEL (Port 3001)                    │
│  React + React Router + Context API                          │
│  - Content Management, Automation, Workflows                  │
└──────────────────────┬────────────────────────────────────────┘
                       │
                       │ HTTP/REST API
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              BACKEND API SERVER (Port 5000)                  │
│  Node.js + Express + MongoDB                                 │
│  - Authentication, CRUD Operations, File Upload              │
└──────────────────────┬────────────────────────────────────────┘
                       │
                       ├─────────────────┐
                       ▼                 ▼
            ┌──────────────┐    ┌──────────────┐
            │   MongoDB    │    │  AWS S3     │
            │   Database   │    │  Storage    │
            └──────────────┘    └──────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│         AUTOMATION SERVICE (Separate Service)                │
│  - Workflow Execution, AI Integration, Social Media          │
└─────────────────────────────────────────────────────────────┘
```

---

## Admin Panel Features

### 1. Authentication & Authorization
**Status:** ✅ Implemented

- **Login System**
  - JWT-based authentication
  - Secure password hashing (bcrypt)
  - Session management with localStorage
  - Protected routes with authentication middleware
  - Default admin user seeding (admin@admin.com / admin123)

- **Access Control**
  - Role-based access control (admin role)
  - Protected API endpoints
  - Automatic token refresh handling

**Files:**
- `src/frontend/src/components/Auth/Login.js`
- `src/frontend/src/context/AuthContext.js`
- `src/backend/routes/auth.js`
- `src/backend/middleware/auth.js`

---

### 2. Dashboard
**Status:** ✅ Implemented

- **Navigation Sidebar**
  - Fixed sidebar with menu items
  - Active route highlighting
  - User welcome message
  - Logout functionality
  - Responsive design

- **Menu Items:**
  - 📊 Dashboard
  - 📤 Upload Images
  - 📁 Category Manager
  - 📦 Product Manager
  - 🖼️ Banner Manager
  - 📝 Blog Manager
  - 🔍 SEO Manager
  - ⭐ Reviews Manager
  - 🧾 Order Manager
  - 🤖 AI Automation
  - 🔐 AI Configuration
  - 🔄 Workflow Orchestrator
  - ⚙️ Settings

**Files:**
- `src/frontend/src/components/Dashboard.js`
- `src/frontend/src/components/Dashboard.css`

---

### 2.1. Dashboard Home (Analytics & Inventory)
**Status:** ✅ Implemented

- **Features:**
  - **Inventory Overview:**
    - Total products count
    - Active products count
    - Low stock alerts
    - Out of stock products
  - **Order Analytics:**
    - Total orders count
    - Total revenue
    - Revenue trends (monthly)
    - Order status breakdown
  - **Category Analytics:**
    - Revenue by category
    - Product count by category
  - **Top Products:**
    - Best selling products
    - Revenue per product
  - **Recent Orders:**
    - Latest orders list
    - Order status indicators
  - **Visual Charts:**
    - Monthly revenue chart
    - Category revenue distribution
  - Real-time data updates
  - Responsive dashboard layout

**Files:**
- `src/frontend/src/components/DashboardHome.js`
- `src/frontend/src/components/DashboardHome.css`
- `src/backend/routes/analytics.js`

---

### 2.2. Order Manager
**Status:** ✅ Implemented

- **Features:**
  - **Order Listing:**
    - View all orders
    - Order filtering by status
    - Order search functionality
    - Pagination support
  - **Order Details:**
    - Customer information
    - Order items with product details
    - Shipping address
    - Payment information (Razorpay integration)
    - Order status tracking
    - Shipping status tracking
  - **Order Management:**
    - Update order status (Pending, Processing, Shipped, Delivered, Cancelled)
    - Update shipping status
    - Update payment status
    - Add tracking numbers
    - Order notes/comments
  - **Order Information:**
    - Order number (auto-generated)
    - Order date and time
    - Total amount breakdown (subtotal, shipping, tax, discount)
    - Payment method
    - Razorpay payment details (if applicable)
  - **Order Actions:**
    - View order details in modal
    - Update order information
    - Delete orders (with confirmation)
  - **Order Statistics:**
    - Orders by status
    - Orders by payment status
    - Revenue summary

**Files:**
- `src/frontend/src/components/OrderManager.js`
- `src/frontend/src/components/OrderManager.css`
- `src/backend/routes/orders.js`
- `src/backend/models/Order.js`

---

### 3. Image Upload Manager
**Status:** ✅ Implemented

- **Features:**
  - Single image upload
  - Multiple image upload (batch)
  - AWS S3 integration
  - Pre-signed URL generation
  - Image deletion from S3
  - Organized folder structure:
    - `/products/` - Product images
    - `/categories/` - Category images
    - `/banners/` - Banner images
    - `/blogs/` - Blog images
    - `/automation/` - Automation assets
  - Upload progress indicators
  - Image preview before upload

**Files:**
- `src/frontend/src/components/UploadImages.js`
- `src/backend/routes/upload.js`
- `src/backend/config/s3.js`

---

### 4. Category Manager
**Status:** ✅ Implemented

- **Features:**
  - Create, Read, Update, Delete (CRUD) operations
  - Hierarchical category structure (categories → subcategories → nested subcategories)
  - Category image upload
  - **Image Size Recommendations:**
    - Category Image: 200x200px (for carousel) or 800x256px (for featured grid)
    - Subcategory Image: 200x200px (square)
  - Category description and metadata
  - Active/Inactive status toggle
  - Category ordering
  - Product count per category
  - Search and filter categories
  - Drag-and-drop image upload
  - Real-time validation

**Files:**
- `src/frontend/src/components/CategoryManager.js`
- `src/backend/routes/categories.js`
- `src/backend/routes/subcategories.js`
- `src/backend/models/Category.js`
- `src/backend/models/Subcategory.js`

---

### 5. Product Manager
**Status:** ✅ Implemented

- **Features:**
  - Full CRUD operations
  - Multiple product images (image gallery)
  - **Image Size Recommendations:**
    - Cover Image: 1000x1000px (square)
    - Additional Images: 1000x1000px (square)
  - Product details:
    - Name, description, price
    - Category and subcategory assignment
    - Stock management
    - Active/Inactive status
    - Featured product flag
    - Custom metadata fields
  - Product search and filtering
  - Bulk operations support
  - Image preview and management
  - Rich text description support
  - Product variants support (if implemented)

**Files:**
- `src/frontend/src/components/ProductManager.js`
- `src/backend/routes/products.js`
- `src/backend/models/Product.js`

---

### 6. Banner Manager
**Status:** ✅ Implemented

- **Features:**
  - Create, edit, delete banners
  - Banner types:
    - Hero banners (homepage)
    - Promotional banners
    - Category-specific banners
  - Banner image upload
  - **Image Size Recommendations:**
    - Hero Banner: 1920x600px
    - Home/General Banners: 1920x600px
  - Banner ordering/priority
  - Active/Inactive status
  - Banner title and description
  - Call-to-action links
  - Scheduled display (if implemented)
  - Banner preview

**Files:**
- `src/frontend/src/components/BannerManager.js`
- `src/backend/routes/banners.js`
- `src/backend/models/Banner.js`

---

### 7. Blog Manager
**Status:** ✅ Implemented

- **Features:**
  - Full blog post CRUD operations
  - Rich text content editor
  - Blog categories/tags
  - Featured image upload
  - **Image Size Recommendations:**
    - Blog Image: 1200x384px
  - Author assignment
  - Publication status (Published/Draft)
  - Scheduled publishing (if implemented)
  - SEO fields (meta title, description, keywords)
  - Blog excerpt/summary
  - View count tracking
  - Search and filter blogs
  - Tag management

**Files:**
- `src/frontend/src/components/BlogManager.js`
- `src/backend/routes/blogs.js`
- `src/backend/models/Blog.js`

---

### 8. SEO Manager
**Status:** ✅ Implemented

- **Features:**
  - Page-specific SEO configuration
  - Meta tags management:
    - Title
    - Description
    - Keywords
    - Open Graph tags
    - Twitter Card tags
  - Structured data (JSON-LD) support
  - SEO preview
  - Active/Inactive status per page
  - Pages supported:
    - Home
    - Products
    - Product Detail
    - Categories
    - Blog
    - Blog Detail
    - About
    - Contact
  - Canonical URLs
  - Robots meta tags

**Files:**
- `src/frontend/src/components/SEOManager.js`
- `src/backend/routes/seo.js`
- `src/backend/models/SEO.js`
- `src/frontend-user/src/components/SEO/SEO.js`
- `src/frontend-user/src/utils/structuredData.js`

---

### 9. Reviews Manager
**Status:** ✅ Implemented

- **Features:**
  - Review moderation system
  - Approve/Reject reviews
  - Delete reviews
  - Review listing with filters
  - Review details:
    - Product association
    - Rating (1-5 stars)
    - Review text
    - Reviewer name and email
    - Review status (pending/approved/rejected)
    - Timestamp
  - Bulk approval/rejection
  - Search reviews by product or reviewer

**Files:**
- `src/frontend/src/components/ReviewsManager.js`
- `src/backend/routes/reviewsAdmin.js`
- `src/backend/models/Review.js`

---

### 10. AI Automation Manager
**Status:** ✅ Implemented

- **Features:**
  - Multi-platform social media automation:
    - **WhatsApp** - Message automation
    - **Instagram** - Post and Reel scheduling
    - **Facebook** - Post scheduling
    - **Google** - Integration support
    - **Meta Ads** - Campaign management
  - Content scheduling:
    - Scheduled posts
    - Image/video uploads
    - Content templates
    - Scheduled date/time selection
  - Ad Campaign Management (Meta):
    - Campaign creation
    - Ad set configuration
    - Budget management (daily/total)
    - Audience targeting:
      - Age range
      - Gender
      - Countries
    - Campaign objectives
    - Call-to-action buttons
    - Link URLs
  - Post status tracking:
    - Pending
    - Scheduled
    - Published
    - Failed
  - OAuth integration for platforms
  - Media upload for posts/ads

**Files:**
- `src/frontend/src/components/AutomationManager.js`
- `src/backend/routes/automation.js`
- `src/automation-service/routes/whatsapp.js`
- `src/automation-service/routes/meta.js`
- `src/automation-service/routes/google.js`

---

### 11. AI Configuration Manager
**Status:** ✅ Implemented

- **Features:**
  - Platform-specific AI configuration:
    - WhatsApp API configuration
    - Instagram API credentials
    - Facebook API credentials
    - Google API credentials
  - OAuth flow management:
    - OAuth URL generation
    - OAuth callback handling
    - Token storage and refresh
  - API key management
  - Webhook configuration
  - Platform status indicators
  - Secure credential storage

**Files:**
- `src/frontend/src/components/AIConfigManager.js`
- `src/backend/routes/aiConfig.js`
- `src/backend/models/AIConfig.js`

---

### 12. Workflow Orchestrator
**Status:** ✅ Implemented

- **Features:**
  - Visual workflow builder (React Flow)
  - Node types:
    - **Trigger Nodes** - Event triggers (WhatsApp, Instagram, etc.)
    - **LLM Nodes** - AI/LLM processing nodes
    - **Action Nodes** - Actions (send message, post, etc.)
    - **Condition Nodes** - Conditional logic
    - **Delay Nodes** - Time delays
    - **Webhook Nodes** - External webhooks
  - Drag-and-drop workflow creation
  - Node connection and routing
  - Workflow execution:
    - Manual execution
    - Scheduled execution
    - Event-triggered execution
  - Workflow testing and debugging
  - Execution history and logs
  - Node output viewing
  - Error handling and validation
  - Workflow templates
  - Real-time execution status
  - Workflow chat interface for testing

**Files:**
- `src/frontend/src/components/WorkflowManager.js` (3498 lines)
- `src/frontend/src/components/WorkflowChat.js`
- `src/backend/routes/workflows.js`
- `src/backend/models/Workflow.js`
- `src/automation-service/services/workflowExecutor.js`
- `src/automation-service/services/scheduler.js`

---

### 13. Settings Manager
**Status:** ✅ Implemented

- **Features:**
  - Site-wide settings:
    - Site name
    - Site description
    - Logo upload
    - Contact information
    - Social media links
    - Email settings
    - WhatsApp number
  - **Payment API Configuration:**
    - Razorpay Key ID
    - Razorpay Key Secret (masked in display)
    - Payment Mode (Test/Live)
    - Configuration status indicators
    - Secure credential storage
  - Settings persistence
  - Image upload for logo
  - Settings preview
  - Tabbed interface (General, Contact, Social Media, Payment API)

**Files:**
- `src/frontend/src/components/SettingsManager.js`
- `src/backend/routes/settings.js`
- `src/backend/models/Settings.js`

---

## User-Facing Website Features

### 1. Homepage
**Status:** ✅ Implemented

- **Features:**
  - Hero banner carousel:
    - Auto-rotating banners (3-second interval)
    - Manual navigation (dots)
    - Pause on hover
    - Banner titles and descriptions
    - Call-to-action buttons
  - Featured products section
  - Category carousel
  - Recent reviews section
  - Latest blog posts preview
  - WhatsApp contact button (floating)
  - SEO optimization
  - Structured data (JSON-LD)
  - Responsive design

**Files:**
- `src/frontend-user/src/pages/HomePage.js`
- `src/frontend-user/src/components/categories/CategoryCarousel.js`
- `src/frontend-user/src/components/products/ProductCard.js`
- `src/frontend-user/src/components/reviews/HomeReviews.js`
- `src/frontend-user/src/components/blog/HomeBlogs.js`

---

### 2. Products Page
**Status:** ✅ Implemented

- **Features:**
  - Product listing with pagination
  - Search functionality
  - Category filtering
  - Subcategory filtering
  - Sort options:
    - Newest first
    - Oldest first
    - Price: Low to High
    - Price: High to Low
  - Product grid layout
  - Product cards with:
    - Product image
    - Product name
    - Price
    - Category
    - Quick view (if implemented)
  - URL-based filtering (shareable links)
  - SEO optimization
  - Loading states

**Files:**
- `src/frontend-user/src/pages/ProductsPage.js`
- `src/frontend-user/src/components/products/ProductCard.js`
- `src/frontend-user/src/components/common/Pagination.js`

---

### 3. Product Detail Page
**Status:** ✅ Implemented

- **Features:**
  - Product image gallery
  - Main product image with zoom (if implemented)
  - Thumbnail navigation
  - Product information:
    - Name, description
    - Price
    - Category and subcategory links
    - Stock status
  - **Shopping Cart Integration:**
    - Quantity selector (1 to stock limit)
    - "Add to Cart" button
    - "Buy Now" button (direct checkout)
    - Stock validation
    - Out of stock handling
  - Expandable sections:
    - Description
    - More Information
    - Shipping Information
    - Care Guide
  - Product reviews section
  - Related products
  - Social sharing buttons:
    - WhatsApp
    - Facebook
    - Twitter
    - Pinterest
  - WhatsApp inquiry button
  - Breadcrumb navigation
  - SEO optimization
  - Structured data (Product schema, Breadcrumb schema)

**Files:**
- `src/frontend-user/src/pages/ProductDetailPage.js`
- `src/frontend-user/src/components/reviews/ProductReviews.js`

---

### 4. Category Page
**Status:** ✅ Implemented

- **Features:**
  - Category-specific product listing
  - Category information display
  - Subcategory navigation
  - Product filtering within category
  - Pagination
  - SEO optimization

**Files:**
- `src/frontend-user/src/pages/CategoryPage.js`

---

### 5. Blog Page
**Status:** ✅ Implemented

- **Features:**
  - Blog post listing
  - Pagination
  - Category filtering
  - Search functionality
  - Blog card display:
    - Featured image
    - Title
    - Excerpt
    - Author
    - Publication date
    - View count
  - SEO optimization

**Files:**
- `src/frontend-user/src/pages/BlogPage.js`
- `src/frontend-user/src/components/blog/HomeBlogs.js`

---

### 6. Blog Detail Page
**Status:** ✅ Implemented

- **Features:**
  - Full blog post content
  - Featured image
  - Author information
  - Publication date
  - View count tracking
  - Social sharing
  - Related blog posts
  - SEO optimization
  - Structured data (Article schema)

**Files:**
- `src/frontend-user/src/pages/BlogDetailPage.js`

---

### 7. Reviews System (User-Facing)
**Status:** ✅ Implemented

- **Features:**
  - Product review submission:
    - Rating (1-5 stars)
    - Review text
    - Reviewer name
    - Reviewer email
  - Review display:
    - Approved reviews only
    - Star ratings
    - Review text
    - Reviewer name (or anonymous)
    - Review date
  - Review moderation (admin approval required)
  - Average rating calculation
  - Review count per product

**Files:**
- `src/frontend-user/src/components/reviews/ProductReviews.js`
- `src/frontend-user/src/components/reviews/HomeReviews.js`
- `src/backend/routes/reviews.js`
- `src/backend/models/Review.js`

---

### 8. About Page
**Status:** ✅ Implemented

- **Features:**
  - Company information
  - Mission/vision
  - Team information (if implemented)
  - SEO optimization

**Files:**
- `src/frontend-user/src/pages/AboutPage.js`

---

### 9. Contact Page
**Status:** ✅ Implemented

- **Features:**
  - Contact form
  - Contact information display
  - WhatsApp integration
  - Social media links
  - Map integration (if implemented)
  - SEO optimization

**Files:**
- `src/frontend-user/src/pages/ContactPage.js`

---

### 10. Shopping Cart System
**Status:** ✅ Implemented

- **Features:**
  - **Cart Functionality:**
    - Add multiple products to cart
    - Quantity management per item
    - Stock validation (prevents adding more than available)
    - Remove items from cart
    - Update item quantities
    - Cart persistence (localStorage)
    - Real-time cart updates
  - **Cart Sidebar:**
    - Slide-in cart drawer
    - Product images and details
    - Quantity controls (increase/decrease)
    - Item total calculations
    - Cart total with currency
    - Empty cart state
    - Proceed to checkout button
  - **Quick Add to Cart:**
    - Add to cart button on product cards (hover)
    - One-click add to cart
    - Toast notifications
  - **Cart Icon:**
    - Cart icon in navbar with item count badge
    - Badge shows total items (displays "9+" if more than 9)
    - Click to open cart sidebar
  - **Checkout Integration:**
    - Seamless transition from cart to checkout
    - Cart data passed to checkout page

**Files:**
- `src/frontend-user/src/store/slices/cartSlice.js`
- `src/frontend-user/src/components/cart/Cart.js`
- `src/frontend-user/src/pages/CheckoutPage.js`

---

### 11. Checkout Page
**Status:** ✅ Implemented

- **Features:**
  - **Customer Information Form:**
    - Full name
    - Email address
    - Phone number
  - **Shipping Address Form:**
    - Street address
    - City, State, Zip Code
    - Country
  - **Order Summary:**
    - Cart items display
    - Product images and details
    - Quantity per item
    - Price breakdown:
      - Subtotal
      - Shipping (free above ₹5,000)
      - Tax (GST 18%)
      - Total amount
    - Currency display
  - **Order Processing:**
    - Order creation with unique order number
    - Order confirmation page
    - WhatsApp integration for order confirmation
    - Order data saved to database
  - **Order Notes:**
    - Optional special instructions
  - **Validation:**
    - Required field validation
    - Form error handling
  - **Success Flow:**
    - Order confirmation with order number
    - Redirect to products or home
    - WhatsApp message with order details

**Files:**
- `src/frontend-user/src/pages/CheckoutPage.js`
- `src/backend/routes/orders.js`
- `src/backend/models/Order.js`

---

### 12. Navigation & Layout
**Status:** ✅ Implemented

- **Features:**
  - Responsive navbar
  - Mobile menu
  - Category navigation
  - Search functionality
  - User account (if implemented)
  - **Cart icon with badge** (shows item count)
  - Footer with:
    - Links
    - Social media
    - Contact information
    - Copyright

**Files:**
- `src/frontend-user/src/components/layout/Navbar.js`
- `src/frontend-user/src/components/layout/Footer.js`

---

## Backend API Features

### 1. Authentication API
**Status:** ✅ Implemented

**Endpoints:**
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login (JWT token)
- `GET /api/auth/me` - Get current user (protected)

**Features:**
- JWT token generation
- Password hashing (bcrypt)
- Token expiration handling
- Role-based access

---

### 2. Products API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/products` - Get all products (protected)
- `GET /api/products/:id` - Get single product (protected)
- `POST /api/products` - Create product (admin only)
- `PUT /api/products/:id` - Update product (admin only)
- `DELETE /api/products/:id` - Delete product (admin only)

**Public Endpoints:**
- `GET /api/public/products` - Get active products (public)
- `GET /api/public/products/:id` - Get single active product (public)

**Features:**
- Pagination
- Search and filtering
- Category/subcategory filtering
- Pre-signed URL generation for images
- Product status (active/inactive)

---

### 3. Categories API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/categories` - Get all categories (protected)
- `GET /api/categories/:id` - Get single category (protected)
- `POST /api/categories` - Create category (admin only)
- `PUT /api/categories/:id` - Update category (admin only)
- `DELETE /api/categories/:id` - Delete category (admin only)

**Public Endpoints:**
- `GET /api/public/categories` - Get active categories (public)
- `GET /api/public/categories/:id` - Get single active category (public)

**Features:**
- Hierarchical structure
- Subcategory support
- Product count per category
- Pre-signed URL generation for images

---

### 4. Subcategories API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/subcategories` - Get all subcategories (protected)
- `GET /api/subcategories/:id` - Get single subcategory (protected)
- `POST /api/subcategories` - Create subcategory (admin only)
- `PUT /api/subcategories/:id` - Update subcategory (admin only)
- `DELETE /api/subcategories/:id` - Delete subcategory (admin only)

---

### 5. Banners API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/banners` - Get all banners (admin, protected)
- `GET /api/banners/public` - Get public banners
- `POST /api/banners` - Create banner (admin only)
- `PUT /api/banners/:id` - Update banner (admin only)
- `DELETE /api/banners/:id` - Delete banner (admin only)

**Public Endpoints:**
- `GET /api/public/banners` - Get active banners (public)

**Features:**
- Banner type filtering
- Banner ordering
- Pre-signed URL generation

---

### 6. Blogs API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/blogs` - Get all blogs (admin, protected)
- `GET /api/blogs/:id` - Get single blog (admin, protected)
- `POST /api/blogs` - Create blog (admin only)
- `PUT /api/blogs/:id` - Update blog (admin only)
- `DELETE /api/blogs/:id` - Delete blog (admin only)

**Public Endpoints:**
- `GET /api/public/blogs` - Get published blogs (public)
- `GET /api/public/blogs/:id` - Get single published blog (public)

**Features:**
- Pagination
- Search and filtering
- Category filtering
- View count tracking
- Publication status
- Pre-signed URL generation

---

### 7. SEO API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/seo` - Get all SEO settings (admin, protected)
- `GET /api/seo/:page` - Get SEO for specific page (admin, protected)
- `POST /api/seo` - Create SEO settings (admin only)
- `PUT /api/seo/:page` - Update SEO settings (admin only)
- `DELETE /api/seo/:page` - Delete SEO settings (admin only)

**Public Endpoints:**
- `GET /api/public/seo/:page` - Get SEO for page (public)

---

### 8. Reviews API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/reviews` - Get all reviews (public)
- `GET /api/reviews/:productId` - Get reviews for product (public)
- `POST /api/reviews` - Submit review (public)

**Admin Endpoints:**
- `GET /api/reviews` - Get all reviews with moderation (admin, protected)
- `PUT /api/reviews/:id/approve` - Approve review (admin only)
- `PUT /api/reviews/:id/reject` - Reject review (admin only)
- `DELETE /api/reviews/:id` - Delete review (admin only)

---

### 9. Upload API
**Status:** ✅ Implemented

**Endpoints:**
- `POST /api/upload` - Upload single image (admin only)
- `POST /api/upload/multiple` - Upload multiple images (admin only)
- `DELETE /api/upload/:key` - Delete image from S3 (admin only)

**Features:**
- AWS S3 integration
- Organized folder structure
- Pre-signed URL generation
- Image validation
- Multiple upload types support

---

### 10. Settings API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/settings` - Get settings (admin, protected)
- `PUT /api/settings` - Update settings (admin only)

**Public Endpoints:**
- `GET /api/public/settings` - Get public settings (public)

**Features:**
- Payment API configuration (Razorpay)
- Secure credential storage
- Masked sensitive data in responses

---

### 15. Orders API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/orders` - Get all orders (admin, protected)
- `GET /api/orders/:id` - Get single order (admin, protected)
- `POST /api/orders` - Create new order (public, for checkout)
- `PUT /api/orders/:id` - Update order (admin only)
- `DELETE /api/orders/:id` - Delete order (admin only)
- `GET /api/orders/stats` - Get order statistics (admin, protected)

**Features:**
- Order number auto-generation
- Order status management
- Shipping status tracking
- Payment integration (Razorpay)
- Customer information storage
- Order items with product details
- Price breakdown (subtotal, shipping, tax, discount)
- Order filtering and search

---

### 16. Analytics API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/analytics/dashboard` - Get dashboard analytics (admin, protected)

**Features:**
- Inventory statistics:
  - Total products
  - Active products
  - Low stock alerts
  - Out of stock count
- Order statistics:
  - Total orders
  - Total revenue
  - Orders by status
  - Orders by payment status
- Product analytics:
  - Top selling products
  - Revenue by category
- Revenue trends:
  - Monthly revenue data
  - Revenue charts data

---

### 17. Razorpay Payment API
**Status:** ✅ Implemented

**Endpoints:**
- `POST /api/razorpay/create-order` - Create Razorpay order (public)
- `POST /api/razorpay/verify-payment` - Verify payment (public)
- `POST /api/razorpay/refund` - Process refund (admin, protected)

**Features:**
- Razorpay order creation
- Payment verification
- Refund processing
- Conditional initialization (optional integration)
- Error handling for missing configuration
- Secure API key management
- Test/Live mode support

---

### 11. Automation API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/automation` - Get all automations (protected)
- `GET /api/automation/:id` - Get single automation (protected)
- `POST /api/automation` - Create automation (protected)
- `PUT /api/automation/:id` - Update automation (protected)
- `DELETE /api/automation/:id` - Delete automation (protected)
- `POST /api/automation/:id/publish` - Publish automation (protected)

**Features:**
- Platform filtering (WhatsApp, Instagram, Facebook, Google)
- Status tracking
- Scheduled execution

---

### 12. AI Config API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/ai-config` - Get all AI configs (protected)
- `GET /api/ai-config/:platform` - Get platform config (protected)
- `PUT /api/ai-config/:platform` - Update platform config (protected)
- `GET /api/ai-config/:platform/oauth-url` - Get OAuth URL (protected)
- `GET /api/ai-config/:platform/oauth-callback` - OAuth callback (GET)
- `POST /api/ai-config/:platform/oauth-callback` - OAuth callback (POST)

**Features:**
- OAuth flow management
- Secure credential storage
- Token refresh handling

---

### 13. Workflows API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/workflows` - Get all workflows (protected)
- `GET /api/workflows/:id` - Get single workflow (protected)
- `POST /api/workflows` - Create workflow (protected)
- `PUT /api/workflows/:id` - Update workflow (protected)
- `DELETE /api/workflows/:id` - Delete workflow (protected)
- `POST /api/workflows/:id/execute` - Execute workflow (protected)

**Features:**
- Workflow definition storage
- Execution management
- Status tracking

---

### 14. Conversations API
**Status:** ✅ Implemented

**Endpoints:**
- `GET /api/conversations/workflow/:workflowId` - Get conversations for workflow (admin)
- `GET /api/conversations/:conversationId` - Get single conversation (admin)
- `GET /api/conversations/contact/:contactId` - Get conversations for contact (admin)
- `POST /api/conversations` - Create conversation (public)
- `PUT /api/conversations/:conversationId/status` - Update conversation status (admin)
- `DELETE /api/conversations/:conversationId` - Delete conversation (admin)

**Features:**
- Conversation tracking
- Contact management
- Status management

---

## Automation & Workflow Features

### 1. Workflow Execution Engine
**Status:** ✅ Implemented

- **Features:**
  - Node-based workflow execution
  - Sequential and parallel execution
  - Error handling and retry logic
  - Execution logging
  - Status tracking
  - Output data passing between nodes

**Files:**
- `src/automation-service/services/workflowExecutor.js`
- `src/automation-service/services/workflowUtils.js`

---

### 2. Scheduler Service
**Status:** ✅ Implemented

- **Features:**
  - Cron-based scheduling
  - Scheduled workflow execution
  - Scheduled post publishing
  - Timezone support
  - Job queue management

**Files:**
- `src/automation-service/services/scheduler.js`

---

### 3. Platform Integrations
**Status:** ✅ Implemented

- **WhatsApp Integration:**
  - Message sending
  - Webhook handling
  - Conversation management

- **Meta (Facebook/Instagram) Integration:**
  - Post scheduling
  - Reel publishing
  - Ad campaign management
  - OAuth authentication

- **Google Integration:**
  - API integration support
  - OAuth authentication

**Files:**
- `src/automation-service/routes/whatsapp.js`
- `src/automation-service/routes/meta.js`
- `src/automation-service/routes/google.js`

---

## Technical Stack

### Frontend (Admin Panel)
- **Framework:** React 18+
- **Routing:** React Router v6
- **State Management:** Context API
- **HTTP Client:** Axios
- **UI Components:** Custom CSS
- **Notifications:** React Toastify
- **Workflow Builder:** React Flow

### Frontend (User Website)
- **Framework:** React 18+
- **Routing:** React Router v6
- **State Management:** Redux Toolkit (Products, Categories, Cart, UI, etc.)
- **Styling:** Tailwind CSS
- **HTTP Client:** Axios
- **Icons:** React Icons
- **Notifications:** React Toastify
- **Local Storage:** Cart persistence

### Backend
- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MongoDB (Mongoose)
- **Authentication:** JWT (jsonwebtoken)
- **File Storage:** AWS S3 (AWS SDK)
- **File Upload:** Multer, Multer-S3
- **Password Hashing:** bcryptjs
- **Payment Gateway:** Razorpay (optional integration)
- **Environment Variables:** dotenv

### Automation Service
- **Runtime:** Node.js
- **Framework:** Express.js
- **Scheduling:** node-cron
- **Workflow Engine:** Custom implementation

---

## Database Models

### 1. User Model
- username, email, password, role

### 2. Product Model
- name, description, price, images, category, subcategory, stock, isActive, isFeatured

### 3. Category Model
- name, description, image, subcategories, isActive, order

### 4. Subcategory Model
- name, description, image, parentCategory, subcategories, isActive

### 5. Banner Model
- title, description, image, type, link, order, isActive

### 6. Blog Model
- title, excerpt, content, image, author, category, tags, isPublished, publishedAt, views

### 7. SEO Model
- page, title, description, keywords, ogTitle, ogDescription, ogImage, isActive

### 8. Review Model
- product, name, email, rating, comment, status (pending/approved/rejected)

### 9. Settings Model
- siteName, siteDescription, logo, contactInfo, socialMedia, email, whatsapp, paymentApi (razorpayKeyId, razorpayKeySecret, razorpayMode)

### 10. Order Model
- orderNumber (auto-generated), customer (name, email, phone, address), items (product, quantity, price), shippingAddress, paymentMethod, paymentResult (Razorpay details), taxPrice, shippingPrice, totalPrice, orderStatus, shippingStatus, isPaid, paidAt, deliveredAt, createdAt

### 11. Automation Model
- platform, type, content, image, video, scheduledDate, scheduledTime, status, targetAudience, budget

### 12. AIConfig Model
- platform, credentials, oauthTokens, webhookUrl, isActive

### 13. Workflow Model
- name, description, nodes, edges, isActive, triggerConfig

### 14. Conversation Model
- workflowId, contactId, messages, status, metadata

---

## API Endpoints Summary

### Public Endpoints (No Authentication)
- `GET /api/public/products` - Get active products
- `GET /api/public/products/:id` - Get single product
- `GET /api/public/categories` - Get active categories
- `GET /api/public/categories/:id` - Get single category
- `GET /api/public/banners` - Get active banners
- `GET /api/public/blogs` - Get published blogs
- `GET /api/public/blogs/:id` - Get single blog
- `GET /api/public/seo/:page` - Get SEO for page
- `GET /api/public/settings` - Get public settings
- `GET /api/reviews` - Get reviews
- `GET /api/reviews/:productId` - Get product reviews
- `POST /api/reviews` - Submit review
- `POST /api/conversations` - Create conversation
- `POST /api/orders` - Create new order (checkout)
- `POST /api/razorpay/create-order` - Create Razorpay payment order
- `POST /api/razorpay/verify-payment` - Verify Razorpay payment

### Protected Endpoints (Authentication Required)
- All `/api/products`, `/api/categories`, `/api/banners`, `/api/blogs`, `/api/seo`, `/api/settings` (admin operations)
- `/api/upload` - Image upload
- `/api/automation` - Automation management
- `/api/ai-config` - AI configuration
- `/api/workflows` - Workflow management
- `/api/conversations` (admin operations)
- `/api/orders` (GET, PUT, DELETE) - Order management (admin)
- `/api/orders/stats` - Order statistics (admin)
- `/api/analytics/dashboard` - Dashboard analytics (admin)
- `/api/razorpay/refund` - Process refunds (admin)

---

## Security Features

- ✅ JWT-based authentication
- ✅ Password hashing (bcrypt)
- ✅ Role-based access control
- ✅ Protected API routes
- ✅ CORS configuration
- ✅ Input validation
- ✅ Secure credential storage
- ✅ OAuth token management

---

## File Storage

- ✅ AWS S3 integration
- ✅ Pre-signed URL generation (24-hour expiry for public, configurable)
- ✅ Organized folder structure
- ✅ Image deletion support
- ✅ Multiple image upload support

---

## SEO Features

- ✅ Page-specific SEO configuration
- ✅ Meta tags management
- ✅ Open Graph tags
- ✅ Twitter Card tags
- ✅ Structured data (JSON-LD):
  - Organization schema
  - Website schema
  - Product schema
  - Article schema
  - Breadcrumb schema
- ✅ Sitemap.xml
- ✅ Robots.txt

---

## Status Summary

| Feature Category | Status | Completion |
|-----------------|--------|------------|
| Admin Authentication | ✅ | 100% |
| Admin Dashboard | ✅ | 100% |
| Admin Dashboard Home (Analytics & Inventory) | ✅ | 100% |
| Order Management | ✅ | 100% |
| Content Management (Products, Categories, Blogs, Banners) | ✅ | 100% |
| Image Size Recommendations | ✅ | 100% |
| SEO Management | ✅ | 100% |
| Reviews Management | ✅ | 100% |
| Image Upload & Storage | ✅ | 100% |
| Payment API Configuration (Razorpay) | ✅ | 100% |
| AI Automation | ✅ | 100% |
| Workflow Orchestrator | ✅ | 100% |
| Settings Management | ✅ | 100% |
| User Website - Homepage | ✅ | 100% |
| User Website - Products | ✅ | 100% |
| User Website - Shopping Cart | ✅ | 100% |
| User Website - Checkout | ✅ | 100% |
| User Website - Blogs | ✅ | 100% |
| User Website - Reviews | ✅ | 100% |
| User Website - Navigation | ✅ | 100% |
| Backend API | ✅ | 100% |
| Orders API | ✅ | 100% |
| Analytics API | ✅ | 100% |
| Razorpay Payment API | ✅ | 100% |
| Database Models | ✅ | 100% |
| Automation Service | ✅ | 100% |

---

## Notes

1. **Default Admin Credentials:**
   - Email: `admin@admin.com`
   - Password: `admin123`
   - ⚠️ Change password after first login

2. **Environment Variables:**
   - All URLs and credentials stored in `.env` file (root level)
   - No hard-coded values

3. **Port Configuration:**
   - Backend: 5000
   - Admin Frontend: 3001
   - User Frontend: 3000
   - Automation Service: Separate service

4. **Database:**
   - MongoDB required
   - Connection string in `.env` file

5. **AWS S3:**
   - Required for image storage
   - Credentials in `.env` file

6. **Image Size Recommendations:**
   - **Hero Banners:** 1920x600px
   - **Home/General Banners:** 1920x600px
   - **Product Cover Image:** 1000x1000px (square)
   - **Product Additional Images:** 1000x1000px (square)
   - **Category Image (Carousel):** 200x200px
   - **Category Image (Featured Grid):** 800x256px
   - **Subcategory Image:** 200x200px (square)
   - **Blog Image:** 1200x384px
   - These recommendations are displayed in admin panels for content creators

7. **Razorpay Integration:**
   - Payment gateway integration for order processing
   - API keys configurable in admin settings (Payment API tab)
   - Supports Test and Live modes
   - Payment verification and refund processing
   - Optional integration (system works without it)

8. **Shopping Cart:**
   - Cart data persisted in localStorage
   - Supports multiple items with quantity management
   - Stock validation prevents over-ordering
   - Cart sidebar with real-time updates
   - Seamless checkout flow

---

**Document End**

