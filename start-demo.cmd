@echo off
title Druk Tickets demo (leave this window open)
cd /d "%~dp0"
set "PG=C:\Program Files\PostgreSQL\17\bin"

curl -s -o nul -m 3 http://localhost:3000/login && (
  echo The site is already running.
  start "" http://localhost:3000
  timeout /t 3 >nul
  exit /b 0
)

"%PG%\pg_isready.exe" -q -h 127.0.0.1 -p 5433
if errorlevel 1 (
  echo Starting the database...
  start "Druk Tickets database (leave open)" /min "%PG%\postgres.exe" -D .pgdata -p 5433 -c listen_addresses=127.0.0.1
)
for /l %%i in (1,1,30) do (
  "%PG%\pg_isready.exe" -q -h 127.0.0.1 -p 5433 && goto ready
  timeout /t 1 >nul
)
echo The database did not start. Restart the computer and try again.
pause
exit /b 1

:ready
echo Preparing the site. This takes about a minute...
call npm run build
if errorlevel 1 ( echo The site could not be prepared. & pause & exit /b 1 )
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:3000"
echo.
echo Ready at http://localhost:3000   Close this window to stop the site.
call npm start
pause
