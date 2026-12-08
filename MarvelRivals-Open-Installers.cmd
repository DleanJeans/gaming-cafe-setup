@echo off
setlocal
title Marvel Rivals Open Installers

rem Opens the Marvel Rivals Tracker and GitHub Desktop installers from Downloads, if the cafe allows installing them.
rem Run it after GamingCafe-Setup.cmd and MarvelRivals-Setup.cmd have started the downloads.
set "TRACKER_INSTALLER=%USERPROFILE%\Downloads\Marvel Rivals Tracker - Installer.exe"
set "GITHUB_INSTALLER=%USERPROFILE%\Downloads\GitHubDesktopSetup-x64.exe"

rem Open each installer once its download has finished (waits up to 120s in total for the files to stop growing).
echo Waiting for the installer downloads (Tracker, GitHub Desktop)...
powershell -NoProfile -Command "$fs=@($env:TRACKER_INSTALLER,$env:GITHUB_INSTALLER);$p=@{};$sz=@{};for($i=0;$i -lt 120 -and $p.Count -lt $fs.Count;$i++){foreach($f in $fs){if($p[$f]){continue};if(Test-Path -LiteralPath $f){$n=(Get-Item -LiteralPath $f).Length;if($n -gt 0 -and $sz[$f] -eq $n){Start-Process -FilePath $f;$p[$f]=1}else{$sz[$f]=$n}}};Start-Sleep 1};if($p.Count -lt $fs.Count){exit 1}"
if errorlevel 1 (echo   Some installers were not found in Downloads, run those yourself once downloaded.) else (echo   Installers opened.)

echo.
echo Click through the installer windows that opened (if the cafe allows it).
pause
