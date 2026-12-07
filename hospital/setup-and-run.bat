@echo off
setlocal
if not exist .env copy .env.example .env
if not exist node_modules (
  echo Installing project dependencies...
  call npm install
  if errorlevel 1 goto failed
)
echo Building React patient portal...
call npm run build
if errorlevel 1 goto failed
echo Starting QueueLess Hospital...
call npm start
goto end
:failed
echo Setup failed. Check Node.js, internet access for npm install, and MongoDB configuration.
pause
:end
endlocal
