# Project Structure

## New Structure (Under `src/`)

```
admin-panel/
├── src/
│   ├── backend/              # Node.js/Express Backend
│   │   ├── models/          # MongoDB models
│   │   ├── routes/         # API routes
│   │   ├── middleware/      # Auth middleware
│   │   ├── scripts/         # Utility scripts
│   │   └── server.js        # Main server file
│   └── frontend/            # React Frontend
│       ├── public/          # Static files
│       └── src/             # React source code
│           ├── components/  # React components
│           └── context/     # React context
├── .env                     # Root environment variables (shared)
├── .env.example             # Example environment file
├── package.json             # Root package.json
├── start.bat                # Windows start script
└── start.sh                 # Linux/Mac start script
```

## Environment Variables

### Single `.env` File at Root

All environment variables are stored in a single `.env` file at the project root:

- **Backend** reads from root `.env` using `dotenv.config({ path: '../../.env' })`
- **Frontend** reads `REACT_APP_*` variables from root `.env` (React Create React App automatically reads from project root when running `npm start`)

### Required Variables

```env
# Server
PORT=5000
FRONTEND_URL=http://localhost:3000

# Database
MONGODB_URI=mongodb://localhost:27017/admin_panel

# JWT
JWT_SECRET=your_secret_key
JWT_EXPIRE=7d

# AWS S3 (optional)
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_REGION=us-east-1
S3_BUCKET_NAME=your_bucket

# Admin Seeding
SEED_ADMIN=true

# Frontend
REACT_APP_API_URL=http://localhost:5000
```

## Running the Project

### Quick Start
```bash
# Windows
start.bat

# Linux/Mac
./start.sh

# Or manually
npm install
npm run dev
```

### Individual Services
```bash
# Backend only
cd src/backend
npm run dev

# Frontend only
cd src/frontend
npm start
```

## Admin Credentials

- **Email**: `admin@admin.com`
- **Password**: `admin123`

The admin user is automatically created on first startup.

