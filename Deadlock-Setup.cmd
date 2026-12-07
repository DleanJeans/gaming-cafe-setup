@echo off
setlocal
title Deadlock Setup

rem Deadlock only: starts the Blitz download.

rem Official Blitz Windows download.
set "BLITZ=https://blitz.gg/download/win"

echo Starting the Blitz download...
start "" "%BLITZ%"

echo.
echo Next steps:
echo   1. Run the Blitz installer from your Downloads folder once it has downloaded (if the cafe allows it).
pause
