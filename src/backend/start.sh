#!/bin/bash

echo "Starting Admin Panel..."
echo ""
echo "Installing dependencies if needed..."
npm install

if [ ! -d "src/backend/node_modules" ]; then
    echo "Installing backend dependencies..."
    cd src/backend
    npm install
    cd ../..
fi

if [ ! -d "src/frontend/node_modules" ]; then
    echo "Installing frontend dependencies..."
    cd src/frontend
    npm install
    cd ../..
fi

if [ ! -d "src/frontend-user/node_modules" ]; then
    echo "Installing user frontend dependencies..."
    cd src/frontend-user
    npm install
    cd ../..
fi

if [ ! -d "src/frontend-saas/node_modules" ]; then
    echo "Installing SaaS frontend dependencies..."
    cd src/frontend-saas
    npm install
    cd ../..
fi

echo ""
echo "Starting backend and frontend..."
npm run dev

