// Predefined frontend themes for tenants
const FRONTEND_THEMES = {
  MODERN_ART: {
    code: 'MODERN_ART',
    name: 'Modern Art & Craft',
    description: 'Contemporary art and craft aesthetic with bold colors and creative layouts',
    category: 'art_craft',
    preview: {
      primaryColor: '#D2691E',
      secondaryColor: '#8B4513',
      accentColor: '#2C5F2D',
      background: '#FFFEF9'
    },
    config: {
      colors: {
        primary: '#D2691E',
        secondary: '#8B4513',
        accent: '#2C5F2D',
        background: '#FFFEF9',
        surface: '#FFF9F0',
        text: '#1a1a1a',
        textSecondary: '#666666'
      },
      fonts: {
        heading: "'Playfair Display', serif",
        body: "'Inter', sans-serif",
        accent: "'Cormorant Garamond', serif"
      },
      style: 'modern',
      layout: 'creative'
    },
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  CLASSIC_CRAFT: {
    code: 'CLASSIC_CRAFT',
    name: 'Classic Craft',
    description: 'Traditional craft store design with warm earth tones and elegant typography',
    category: 'art_craft',
    preview: {
      primaryColor: '#8B4513',
      secondaryColor: '#DAA520',
      accentColor: '#CD853F',
      background: '#FAF5E6'
    },
    config: {
      colors: {
        primary: '#8B4513',
        secondary: '#DAA520',
        accent: '#CD853F',
        background: '#FAF5E6',
        surface: '#FFF8DC',
        text: '#3E2723',
        textSecondary: '#5D4037'
      },
      fonts: {
        heading: "'Merriweather', serif",
        body: "'Lato', sans-serif",
        accent: "'Playfair Display', serif"
      },
      style: 'classic',
      layout: 'traditional'
    },
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  MINIMALIST: {
    code: 'MINIMALIST',
    name: 'Minimalist',
    description: 'Clean, minimal design with ample whitespace and simple elegance',
    category: 'modern',
    preview: {
      primaryColor: '#2C3E50',
      secondaryColor: '#34495E',
      accentColor: '#E74C3C',
      background: '#FFFFFF'
    },
    config: {
      colors: {
        primary: '#2C3E50',
        secondary: '#34495E',
        accent: '#E74C3C',
        background: '#FFFFFF',
        surface: '#F8F9FA',
        text: '#212529',
        textSecondary: '#6C757D'
      },
      fonts: {
        heading: "'Montserrat', sans-serif",
        body: "'Open Sans', sans-serif",
        accent: "'Montserrat', sans-serif"
      },
      style: 'minimal',
      layout: 'clean'
    },
    defaultEnabled: true,
    requiredPlan: 'free'
  },
  
  VIBRANT_CREATIVE: {
    code: 'VIBRANT_CREATIVE',
    name: 'Vibrant Creative',
    description: 'Bold, colorful design perfect for creative art businesses',
    category: 'art_craft',
    preview: {
      primaryColor: '#FF6B6B',
      secondaryColor: '#4ECDC4',
      accentColor: '#FFE66D',
      background: '#F7F7F7'
    },
    config: {
      colors: {
        primary: '#FF6B6B',
        secondary: '#4ECDC4',
        accent: '#FFE66D',
        background: '#F7F7F7',
        surface: '#FFFFFF',
        text: '#2C3E50',
        textSecondary: '#7F8C8D'
      },
      fonts: {
        heading: "'Poppins', sans-serif",
        body: "'Nunito', sans-serif",
        accent: "'Quicksand', sans-serif"
      },
      style: 'vibrant',
      layout: 'dynamic'
    },
    defaultEnabled: true,
    requiredPlan: 'basic'
  },
  
  ELEGANT_LUXURY: {
    code: 'ELEGANT_LUXURY',
    name: 'Elegant Luxury',
    description: 'Premium luxury aesthetic with sophisticated colors and refined typography',
    category: 'luxury',
    preview: {
      primaryColor: '#1A1A1A',
      secondaryColor: '#D4AF37',
      accentColor: '#8B7355',
      background: '#FAFAFA'
    },
    config: {
      colors: {
        primary: '#1A1A1A',
        secondary: '#D4AF37',
        accent: '#8B7355',
        background: '#FAFAFA',
        surface: '#FFFFFF',
        text: '#1A1A1A',
        textSecondary: '#666666'
      },
      fonts: {
        heading: "'Playfair Display', serif",
        body: "'Lato', sans-serif",
        accent: "'Cormorant Garamond', serif"
      },
      style: 'luxury',
      layout: 'elegant'
    },
    defaultEnabled: false,
    requiredPlan: 'pro'
  }
};

module.exports = FRONTEND_THEMES;

