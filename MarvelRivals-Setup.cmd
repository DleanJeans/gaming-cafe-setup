@echo off
setlocal
title Marvel Rivals Setup

rem Marvel Rivals only: Chrome tabs, the GitHub Desktop and Tracker downloads and the graphics settings.

rem Official GitHub Desktop Windows download (starts the installer download).
set "GITHUB_DESKTOP=https://central.github.com/deployments/desktop/desktop/latest/win32"

rem Official Tracker.gg Windows download.
set "MARVEL_RIVALS_TRACKER=https://download.overwolf.com/install/Download?ExtensionId=cbalplcokeaonnkeckofomheibnkijnbloilkjhh&partnerId=4504&utm_campaign=none"

rem Marvel Rivals player stats.
set "RIVALS_DATA=https://rivalsdata.com/player/520435205"
set "RIVALS_STATS=https://rivalsdata.com/stats"
rem %% in the RivalsMeta URL escapes the percent sign for batch.
set "RIVALS_META=https://rivalsmeta.com/characters?rank=6%%2B"

rem Peni maps.
set "PENI_MAPS=https://pgc-talha.github.io/Peni/#/maps"

set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"

echo Opening the Marvel Rivals pages...
if not exist "%CHROME%" goto :no_chrome
start "" "%CHROME%" "%RIVALS_DATA%" "%RIVALS_STATS%" "%RIVALS_META%" "%PENI_MAPS%"
goto :pages_done
:no_chrome
start "" "%RIVALS_DATA%"
start "" "%RIVALS_STATS%"
start "" "%RIVALS_META%"
start "" "%PENI_MAPS%"
:pages_done

rem Remove an older installer first so MarvelRivals-Open-Installers.cmd only sees the new download.
set "GITHUB_INSTALLER=%USERPROFILE%\Downloads\GitHubDesktopSetup-x64.exe"
if exist "%GITHUB_INSTALLER%" del "%GITHUB_INSTALLER%"
echo Starting the GitHub Desktop download...
start "" "%GITHUB_DESKTOP%"

rem Remove an older installer first so MarvelRivals-Open-Installers.cmd only sees the new download.
set "TRACKER_INSTALLER=%USERPROFILE%\Downloads\Marvel Rivals Tracker - Installer.exe"
if exist "%TRACKER_INSTALLER%" del "%TRACKER_INSTALLER%"
echo Starting the official Marvel Rivals Tracker download...
start "" "%MARVEL_RIVALS_TRACKER%"

rem Marvel Rivals graphics to Low and max FPS 240 (FrameRateLimit): the exact [ScalabilityGroups] values the game writes for its Low preset.
rem Missing keys are added (the game omits them until a preset is applied); other settings are untouched.
rem Skipped if the file is missing, so run the game once first. Close the game before running.
set "RIVALS_INI=%LocalAppData%\Marvel\Saved\Config\Windows\GameUserSettings.ini"
if not exist "%RIVALS_INI%" goto :skip_graphics
echo Setting Marvel Rivals graphics to Low...
rem Keep the first backup; later runs would overwrite it with already-patched settings.
if not exist "%RIVALS_INI%.bak" copy "%RIVALS_INI%" "%RIVALS_INI%.bak" >nul
powershell -NoProfile -Command "$p=$env:RIVALS_INI;$lines=New-Object Collections.Generic.List[string];$lines.AddRange([string[]](Get-Content -LiteralPath $p));$h=$lines.IndexOf('[ScalabilityGroups]');if($h -lt 0){$lines.Add('');$lines.Add('[ScalabilityGroups]');$h=$lines.Count-1};$m=$lines.IndexOf('[/Script/Marvel.MarvelGameUserSettings]');if($m -lt 0){$lines.Add('');$lines.Add('[/Script/Marvel.MarvelGameUserSettings]');$m=$lines.Count-1};$v=[ordered]@{ViewDistanceQuality=1;ShadowQuality=0;PostProcessQuality=0;TextureQuality=0;EffectsQuality=0;FoliageQuality=0;ShadingQuality=0;ReflectionQuality=1;GlobalIlluminationQuality=1};foreach($k in $v.Keys){$s='sg.'+$k+'=';$newline=$s+$v[$k];$i=-1;for($j=0;$j -lt $lines.Count;$j++){if($lines[$j].StartsWith($s)){$i=$j;break}};if($i -ge 0){$lines[$i]=$newline}else{$lines.Insert($h+1,$newline)}};$f=-1;for($j=0;$j -lt $lines.Count;$j++){if($lines[$j].StartsWith('FrameRateLimit=')){$f=$j;break}};if($f -ge 0){$lines[$f]='FrameRateLimit=240.000000'}else{$m=$lines.IndexOf('[/Script/Marvel.MarvelGameUserSettings]');$lines.Insert($m+1,'FrameRateLimit=240.000000')};[IO.File]::WriteAllLines($p,$lines)"
if errorlevel 1 echo   PowerShell reported an error while patching.
rem Show what is actually in the file now, and only report success if the values are there.
echo   File: %RIVALS_INI%
findstr /b /c:"sg." /c:"FrameRateLimit=" "%RIVALS_INI%"
findstr /b /c:"FrameRateLimit=240" "%RIVALS_INI%" >nul
if errorlevel 1 (echo   NOT applied: FrameRateLimit is not 240 in the file.) else (echo   Applied: Low preset and 240 FPS are in the file. The game must be closed or it may overwrite them.)
:skip_graphics

echo.
echo Next steps:
echo   1. Check your Marvel Rivals stats on the RivalsData tab.
echo   2. Check the maps on the Peni tab.
echo   3. Check the RivalsData stats and RivalsMeta characters tabs.
echo   4. Run MarvelRivals-Open-Installers.cmd to open the Tracker and GitHub Desktop installers once they have downloaded.
pause
