@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing project packages for the first time...
  call npm install
  if errorlevel 1 goto failed
)
call npm run dev
if errorlevel 1 goto failed
goto end
:failed
echo.
echo An error occurred. Check that Node.js LTS is installed and try again.
pause
:end
