const mongoose = require('mongoose');

const tenantSettingsSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    unique: true
  },
  
  // Company Information
  companyName: {
    type: String,
    default: '',
    trim: true
  },
  logo: {
    type: String,
    default: ''
  },
  
  // Contact Information
  email: {
    type: String,
    default: '',
    trim: true
  },
  supportEmail: {
    type: String,
    default: '',
    trim: true
  },
  whatsappNumber: {
    type: String,
    default: '',
    trim: true
  },
  whatsappLink: {
    type: String,
    default: '',
    trim: true
  },
  
  // Address
  address: {
    street: {
      type: String,
      default: '',
      trim: true
    },
    city: {
      type: String,
      default: '',
      trim: true
    },
    state: {
      type: String,
      default: '',
      trim: true
    },
    zipCode: {
      type: String,
      default: '',
      trim: true
    },
    country: {
      type: String,
      default: '',
      trim: true
    }
  },
  
  // Business Hours
  businessHours: {
    weekdays: {
      type: String,
      default: '',
      trim: true
    },
    weekend: {
      type: String,
      default: '',
      trim: true
    }
  },
  
  // Social Media Links
  instagramUrl: {
    type: String,
    default: '',
    trim: true
  },
  facebookUrl: {
    type: String,
    default: '',
    trim: true
  },
  twitterUrl: {
    type: String,
    default: '',
    trim: true
  },
  linkedinUrl: {
    type: String,
    default: '',
    trim: true
  },
  
  // Website URL
  websiteUrl: {
    type: String,
    default: '',
    trim: true
  },
  
  // About / Our Story
  ourStory: {
    paragraph1: {
      type: String,
      default: '',
      trim: true
    },
    paragraph2: {
      type: String,
      default: '',
      trim: true
    }
  },
  
  // Statistics
  statistics: {
    happyCustomers: {
      type: String,
      default: '',
      trim: true
    },
    productsDelivered: {
      type: String,
      default: '',
      trim: true
    },
    citiesServed: {
      type: String,
      default: '',
      trim: true
    },
    yearsOfExcellence: {
      type: String,
      default: '',
      trim: true
    }
  },
  
  // Join Our Journey
  joinOurJourney: {
    heading: {
      type: String,
      default: '',
      trim: true
    },
    description: {
      type: String,
      default: '',
      trim: true
    }
  },
  
  // Payment API Configuration
  paymentApi: {
    razorpayKeyId: {
      type: String,
      default: '',
      trim: true
    },
    razorpayKeySecret: {
      type: String,
      default: '',
      trim: true
    },
    razorpayMode: {
      type: String,
      enum: ['test', 'live'],
      default: 'test'
    }
  },

  // Shipping Configuration
  shipping: {
    // Shipping Address (Origin)
    originAddress: {
      street: {
        type: String,
        default: '',
        trim: true
      },
      city: {
        type: String,
        default: '',
        trim: true
      },
      state: {
        type: String,
        default: '',
        trim: true
      },
      zipCode: {
        type: String,
        default: '',
        trim: true
      },
      country: {
        type: String,
        default: 'India',
        trim: true
      }
    },
    // Shipping Pricing Rules
    pricingRules: {
      // Base shipping price
      basePrice: {
        type: Number,
        default: 100
      },
      // Free shipping threshold (order amount)
      freeShippingThreshold: {
        type: Number,
        default: 5000
      },
      // Weight-based pricing (per kg)
      weightBased: {
        enabled: {
          type: Boolean,
          default: false
        },
        pricePerKg: {
          type: Number,
          default: 50
        },
        maxWeight: {
          type: Number,
          default: 50 // kg
        }
      },
      // Size-based pricing (based on dimensions)
      sizeBased: {
        enabled: {
          type: Boolean,
          default: false
        },
        // Pricing tiers based on total dimensions (L + W + H in cm)
        tiers: [{
          maxDimension: {
            type: Number, // Total dimension in cm
            required: true
          },
          price: {
            type: Number,
            required: true
          }
        }]
      },
      // Distance-based pricing (if needed in future)
      distanceBased: {
        enabled: {
          type: Boolean,
          default: false
        },
        pricePerKm: {
          type: Number,
          default: 2
        }
      }
    },
    // Shipping Information (displayed to customers)
    information: {
      estimatedDelivery: {
        type: String,
        default: '5-7 business days',
        trim: true
      },
      processingTime: {
        type: String,
        default: '1-2 business days',
        trim: true
      },
      shippingMethods: {
        type: String,
        default: 'Standard Shipping, Express Shipping',
        trim: true
      },
      returnPolicy: {
        type: String,
        default: '7 days return policy',
        trim: true
      },
      careInstructions: {
        type: String,
        default: 'Handle with care. Keep away from moisture.',
        trim: true
      }
    }
  },

  // SMTP Email Configuration
  smtp: {
    enabled: {
      type: Boolean,
      default: false
    },
    host: {
      type: String,
      default: 'smtp.gmail.com',
      trim: true
    },
    port: {
      type: Number,
      default: 587
    },
    secure: {
      type: Boolean,
      default: false // true for 465, false for other ports
    },
    user: {
      type: String,
      default: '',
      trim: true
    },
    password: {
      type: String,
      default: '',
      trim: true
    },
    fromEmail: {
      type: String,
      default: '',
      trim: true
    },
    fromName: {
      type: String,
      default: '',
      trim: true
    }
  },

  // Frontend Theme Selection
  selectedFrontendTheme: {
    type: String,
    default: 'MODERN_ART',
    trim: true
  },

  // Theme Configuration (White-Label / Remote Config for Mobile Apps)
  themeConfig: {
    // Light Theme Colors
    light: {
      primary: {
        type: String,
        default: '#1976D2'
      },
      secondary: {
        type: String,
        default: '#424242'
      },
      accent: {
        type: String,
        default: '#FF4081'
      },
      background: {
        type: String,
        default: '#FFFFFF'
      },
      surface: {
        type: String,
        default: '#FFFFFF'
      },
      error: {
        type: String,
        default: '#B00020'
      },
      onPrimary: {
        type: String,
        default: '#FFFFFF'
      },
      onSecondary: {
        type: String,
        default: '#FFFFFF'
      },
      onBackground: {
        type: String,
        default: '#000000'
      },
      onSurface: {
        type: String,
        default: '#000000'
      },
      onError: {
        type: String,
        default: '#FFFFFF'
      }
    },
    // Dark Theme Colors
    dark: {
      primary: {
        type: String,
        default: '#BB86FC'
      },
      secondary: {
        type: String,
        default: '#03DAC6'
      },
      accent: {
        type: String,
        default: '#FF4081'
      },
      background: {
        type: String,
        default: '#121212'
      },
      surface: {
        type: String,
        default: '#1E1E1E'
      },
      error: {
        type: String,
        default: '#CF6679'
      },
      onPrimary: {
        type: String,
        default: '#000000'
      },
      onSecondary: {
        type: String,
        default: '#000000'
      },
      onBackground: {
        type: String,
        default: '#FFFFFF'
      },
      onSurface: {
        type: String,
        default: '#FFFFFF'
      },
      onError: {
        type: String,
        default: '#000000'
      }
    },
    // Typography Settings
    typography: {
      fontFamily: {
        type: String,
        default: 'Roboto'
      },
      headingFontFamily: {
        type: String,
        default: 'Roboto'
      },
      fontSizeSmall: {
        type: Number,
        default: 12
      },
      fontSizeMedium: {
        type: Number,
        default: 14
      },
      fontSizeLarge: {
        type: Number,
        default: 18
      },
      fontSizeXLarge: {
        type: Number,
        default: 22
      },
      fontSizeHeading: {
        type: Number,
        default: 24
      },
      fontSizeDisplay: {
        type: Number,
        default: 32
      }
    },
    // Button Styles
    button: {
      color: {
        type: String,
        default: '#1976D2'
      },
      textColor: {
        type: String,
        default: '#FFFFFF'
      },
      disabledColor: {
        type: String,
        default: '#BDBDBD'
      },
      disabledTextColor: {
        type: String,
        default: '#757575'
      },
      borderRadius: {
        type: Number,
        default: 8
      },
      elevation: {
        type: Number,
        default: 2
      }
    },
    // Spacing Configuration
    spacing: {
      xs: {
        type: Number,
        default: 4
      },
      small: {
        type: Number,
        default: 8
      },
      medium: {
        type: Number,
        default: 16
      },
      large: {
        type: Number,
        default: 24
      },
      xl: {
        type: Number,
        default: 32
      },
      xxl: {
        type: Number,
        default: 48
      }
    },
    // Border Radius
    borderRadius: {
      small: {
        type: Number,
        default: 4
      },
      medium: {
        type: Number,
        default: 8
      },
      large: {
        type: Number,
        default: 12
      },
      xl: {
        type: Number,
        default: 16
      },
      round: {
        type: Number,
        default: 999
      }
    },
    // General Settings
    elevation: {
      type: Number,
      default: 2
    },
    isDarkModeEnabled: {
      type: Boolean,
      default: true
    },
    defaultThemeMode: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system'
    }
  }
}, {
  timestamps: true,
  collection: 'tenantsettings' // Explicit collection name
});

module.exports = mongoose.model('TenantSettings', tenantSettingsSchema);
