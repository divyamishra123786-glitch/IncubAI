@echo off
title IncubAI Launcher
cd /d "%~dp0"

if not exist ".env" (
  echo [ERROR] .env file not found in %cd%
  echo Copy .env.example to .env and configure MONGODB_URI and JWT_SECRET first.
  pause
  exit /b 1
)

echo Starting IncubAI Backend (port 4000)...
start "IncubAI Backend" cmd /k "cd /d "%~dp0" && npm start"

timeout /t 3 /nobreak >nul

echo Starting IncubAI Frontend (port 5173)...
start "IncubAI Frontend" cmd /k "cd /d "%~dp0" && npm run dev:client"

timeout /t 3 /nobreak >nul

echo Opening http://localhost:5173 in your browser...
start "" "http://localhost:5173"
