# Backend API

RESTful API for the Admin Panel application.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables in `.env` file

3. Start the server:
```bash
npm run dev  # Development mode with nodemon
# or
npm start    # Production mode
```

## Environment Variables

Environment variables are loaded from the root `.env` file (located at the project root, not in the backend directory).

## Project Structure

```
backend/
├── models/          # MongoDB models
├── routes/          # API routes
├── middleware/      # Custom middleware (auth, etc.)
└── server.js        # Main server file
```

