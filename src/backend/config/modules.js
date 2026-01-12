const MODULE_DEFINITIONS = {
  // ========== ECOMMERCE CORE ==========
  PRODUCTS: {
    code: 'PRODUCTS',
    name: 'Products',
    description: 'Manage products, inventory, and pricing',
    category: 'ecommerce',
    icon: 'FaBox',
    routes: [
      { path: '/api/products', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    frontendComponents: [
      { path: '/products', component: 'ProductsPage' },
      { path: '/products/:id', component: 'ProductDetailPage' }
    ],
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  CATEGORIES: {
    code: 'CATEGORIES',
    name: 'Categories',
    description: 'Organize products with categories and subcategories',
    category: 'ecommerce',
    icon: 'FaTags',
    dependencies: ['PRODUCTS'],
    routes: [
      { path: '/api/categories', methods: ['GET', 'POST', 'PUT', 'DELETE'] },
      { path: '/api/subcategories', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    frontendComponents: [
      { path: '/category/:id', component: 'CategoryPage' }
    ],
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  ORDERS: {
    code: 'ORDERS',
    name: 'Orders',
    description: 'Process and manage customer orders',
    category: 'ecommerce',
    icon: 'FaShoppingCart',
    dependencies: ['PRODUCTS'],
    routes: [
      { path: '/api/orders', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    frontendComponents: [
      { path: '/orders', component: 'MyOrdersPage' },
      { path: '/orders/:id', component: 'OrderDetailPage' },
      { path: '/checkout', component: 'CheckoutPage' }
    ],
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  PAYMENTS: {
    code: 'PAYMENTS',
    name: 'Payments',
    description: 'Payment gateway integration (Razorpay, Stripe, etc.)',
    category: 'ecommerce',
    icon: 'FaCreditCard',
    dependencies: ['ORDERS'],
    routes: [
      { path: '/api/razorpay', methods: ['GET', 'POST'] }
    ],
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  COUPONS: {
    code: 'COUPONS',
    name: 'Coupons & Discounts',
    description: 'Create and manage discount coupons and promotional codes',
    category: 'ecommerce',
    icon: 'FaTicketAlt',
    dependencies: ['ORDERS'],
    routes: [
      { path: '/api/coupons', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  // ========== CONTENT MANAGEMENT ==========
  BLOGS: {
    code: 'BLOGS',
    name: 'Blog',
    description: 'Create and manage blog posts',
    category: 'content',
    icon: 'FaBlog',
    routes: [
      { path: '/api/blogs', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    frontendComponents: [
      { path: '/blog', component: 'BlogPage' },
      { path: '/blog/:id', component: 'BlogDetailPage' }
    ],
    defaultEnabled: true,
    requiredPlan: 'basic'
  },
  
  BANNERS: {
    code: 'BANNERS',
    name: 'Banners',
    description: 'Manage homepage and promotional banners',
    category: 'content',
    icon: 'FaImage',
    routes: [
      { path: '/api/banners', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  WORKSHOPS: {
    code: 'WORKSHOPS',
    name: 'Workshops',
    description: 'Create and manage workshops/events',
    category: 'content',
    icon: 'FaCalendar',
    routes: [
      { path: '/api/workshops', methods: ['GET', 'POST', 'PUT', 'DELETE'] },
      { path: '/api/workshop-bookings', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    frontendComponents: [
      { path: '/workshops', component: 'WorkshopsPage' },
      { path: '/workshops/:id', component: 'WorkshopDetailPage' }
    ],
    defaultEnabled: false,
    requiredPlan: 'pro'
  },
  
  // ========== MARKETING ==========
  REVIEWS: {
    code: 'REVIEWS',
    name: 'Reviews',
    description: 'Customer reviews and ratings',
    category: 'marketing',
    icon: 'FaStar',
    dependencies: ['PRODUCTS'],
    routes: [
      { path: '/api/reviews', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    frontendComponents: [
      { path: '/reviews', component: 'ReviewsPage' }
    ],
    defaultEnabled: true,
    requiredPlan: 'basic'
  },
  
  SEO: {
    code: 'SEO',
    name: 'SEO Tools',
    description: 'Search engine optimization tools',
    category: 'marketing',
    icon: 'FaSearch',
    routes: [
      { path: '/api/seo', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    defaultEnabled: false,
    requiredPlan: 'pro'
  },
  
  // ========== AUTOMATION ==========
  AUTOMATION: {
    code: 'AUTOMATION',
    name: 'Automation',
    description: 'Automate workflows and business processes',
    category: 'automation',
    icon: 'FaRobot',
    routes: [
      { path: '/api/automation', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    defaultEnabled: false,
    requiredPlan: 'pro'
  },
  
  WORKFLOWS: {
    code: 'WORKFLOWS',
    name: 'Workflows',
    description: 'Create custom business workflows',
    category: 'automation',
    icon: 'FaProjectDiagram',
    dependencies: ['AUTOMATION'],
    routes: [
      { path: '/api/workflows', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    defaultEnabled: false,
    requiredPlan: 'pro'
  },
  
  AI_CHATBOT: {
    code: 'AI_CHATBOT',
    name: 'AI Chatbot',
    description: 'AI-powered customer support chatbot',
    category: 'automation',
    icon: 'FaComments',
    routes: [
      { path: '/api/ai-config', methods: ['GET', 'POST', 'PUT', 'DELETE'] },
      { path: '/api/conversations', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
    ],
    defaultEnabled: false,
    requiredPlan: 'enterprise'
  },
  
  // ========== ANALYTICS ==========
  ANALYTICS: {
    code: 'ANALYTICS',
    name: 'Analytics',
    description: 'Business analytics and reporting',
    category: 'analytics',
    icon: 'FaChartLine',
    routes: [
      { path: '/api/analytics', methods: ['GET'] }
    ],
    defaultEnabled: false,
    requiredPlan: 'pro'
  }
};

module.exports = MODULE_DEFINITIONS;

