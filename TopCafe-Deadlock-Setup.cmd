@echo off
setlocal
title Deadlock Setup

rem Deadlock only: starts the Blitz download and opens the installer once it has downloaded.

rem Make Deadlock show up as installed in the separate MarvelRivals Steam, because the Blitz overlay only works from there.
rem The cafe keeps a shared copy of Deadlock in E:\Gamez\Deadlock (a "game" folder only, no manifest). The PC likely resets on reboot, so redo this every visit.
rem This script does not start Steam. Run it BEFORE starting the MarvelRivals Steam so Steam sees the game when it starts.
set "DEADLOCK_SRC=E:\Gamez\Deadlock"
set "STEAMAPPS=E:\Online Games\MarvelRivals Steam\steamapps"
set "DEADLOCK_LINK=%STEAMAPPS%\common\Deadlock"
set "DEADLOCK_ACF=appmanifest_1422450.acf"

rem Step 1: directory junction (needs no admin rights) from the Steam library to the shared copy.
if exist "%DEADLOCK_LINK%" goto :junction_exists
if not exist "%DEADLOCK_SRC%" goto :junction_nosrc
if not exist "%STEAMAPPS%\common" mkdir "%STEAMAPPS%\common"
mklink /J "%DEADLOCK_LINK%" "%DEADLOCK_SRC%" >nul
if errorlevel 1 goto :junction_failed
echo [Deadlock] Junction created: %DEADLOCK_LINK% to %DEADLOCK_SRC%
goto :junction_done
:junction_exists
echo [Deadlock] Junction already there: %DEADLOCK_LINK%
goto :junction_done
:junction_nosrc
echo [Deadlock] Junction NOT created: %DEADLOCK_SRC% was not found.
goto :junction_done
:junction_failed
echo [Deadlock] Junction NOT created: mklink failed, check the Steam path.
:junction_done

rem Step 2: restore the saved manifest (kept next to this script) so Steam sees Deadlock as already installed. 1422450 is Deadlock's Steam app ID.
if not exist "%~dp0%DEADLOCK_ACF%" goto :acf_missing
copy /Y "%~dp0%DEADLOCK_ACF%" "%STEAMAPPS%\" >nul
if errorlevel 1 goto :acf_failed
echo [Deadlock] Manifest restored to %STEAMAPPS%
goto :acf_done
:acf_missing
echo [Deadlock] Manifest not found next to this script: %~dp0%DEADLOCK_ACF%
goto :acf_done
:acf_failed
echo [Deadlock] Manifest copy failed, check the Steam path.
:acf_done
echo.

rem Deadlock videos, opened as tabs in one Chrome window (default browser if Chrome is not found).
set "DEADLOCK_VIDEO_1=https://www.youtube.com/watch?v=qdhDH57b-vw"
set "DEADLOCK_VIDEO_2=https://www.youtube.com/watch?v=C3yn9SdVHZ8"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
echo Opening the Deadlock videos...
if not exist "%CHROME%" goto :videos_nochrome
start "" "%CHROME%" "%DEADLOCK_VIDEO_1%" "%DEADLOCK_VIDEO_2%"
goto :videos_done
:videos_nochrome
start "" "%DEADLOCK_VIDEO_1%"
start "" "%DEADLOCK_VIDEO_2%"
:videos_done
echo.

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
