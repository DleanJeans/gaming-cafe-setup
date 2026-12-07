@echo off
setlocal
title Deadlock Setup

rem Deadlock only: starts the Blitz download and opens the installer once it has downloaded.

rem Official Blitz Windows download.
set "BLITZ=https://blitz.gg/download/win"

echo Starting the Blitz download...
start "" "%BLITZ%"

rem The installer's file name is not known, so match any new *Blitz*.exe in Downloads (written after this script started).
rem Waits up to 120s for the file to stop growing, then opens it.
echo Waiting for the Blitz installer to download...
powershell -NoProfile -Command "$d=$env:USERPROFILE+'\Downloads';$t0=(Get-Date).AddSeconds(-5);$sz=@{};$done=$false;for($i=0;$i -lt 120 -and -not $done;$i++){foreach($f in Get-ChildItem -Path $d -Filter '*Blitz*.exe' -ErrorAction SilentlyContinue){if($f.LastWriteTime -gt $t0){$n=$f.Length;if($n -gt 0 -and $sz[$f.FullName] -eq $n){Start-Process -FilePath $f.FullName;$done=$true;break}else{$sz[$f.FullName]=$n}}};Start-Sleep 1};if(-not $done){exit 1}"
if errorlevel 1 (echo   Blitz installer not found in Downloads, run it yourself once it has downloaded.) else (echo   Blitz installer opened.)

echo.
echo Next steps:
echo   1. Click through the Blitz installer window that opened (if the cafe allows it).
pause
