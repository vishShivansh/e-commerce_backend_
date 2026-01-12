@echo off
echo Starting Admin Panel...
echo.
echo Installing dependencies if needed...
call npm install
if not exist "src\backend\node_modules" (
    echo Installing backend dependencies...
    cd src\backend
    call npm install
    cd ..\..
)
if not exist "src\frontend\node_modules" (
    echo Installing frontend dependencies...
    cd src\frontend
    call npm install
    cd ..\..
)
if not exist "src\frontend-user\node_modules" (
    echo Installing user frontend dependencies...
    cd src\frontend-user
    call npm install
    cd ..\..
)
if not exist "src\frontend-saas\node_modules" (
    echo Installing SaaS frontend dependencies...
    cd src\frontend-saas
    call npm install
    cd ..\..
)
echo.
echo Starting backend and frontend...
call npm run dev

