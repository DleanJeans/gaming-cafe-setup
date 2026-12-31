# gaming-cafe-setup

One-click setup scripts for a gaming cafe PC. Each script edits the `set` lines at the top of its sections to change the values.

## `GamingCafe-Setup.cmd` (shared, any game)

- open the Dark Reader and uBlock Origin Lite pages in Chrome
- start the GitHub Desktop download
- set the Windows pointer speed and dark mode
- set Logitech G HUB DPI levels (patches `%LocalAppData%\LGHUB\settings.db`; the first run keeps a `.bak`)

## `MarvelRivals-Setup.cmd` (Marvel Rivals only)

- open RivalsData (player and stats), RivalsMeta characters (rank 6+) and Peni maps in Chrome
- start the Marvel Rivals Tracker download
- set Marvel Rivals graphics to Low and a 240 FPS limit (patches `%LocalAppData%\Marvel\Saved\Config\Windows\GameUserSettings.ini`; keeps a `.bak`; skipped if the file is missing)

## `TopCafe-Deadlock-Setup.cmd` (Deadlock only)

- link the shared Deadlock copy (`E:\Gamez\Deadlock`) into the MarvelRivals Steam library with a junction, and restore `appmanifest_1422450.acf` from the script's folder if it is there; run it before starting that Steam
- open two Deadlock videos in Chrome
- start the Blitz download (`https://blitz.gg/download/win`) and open the installer once it has downloaded

## `MarvelRivals-Open-Installers.cmd`

Waits for the Tracker and GitHub Desktop installers in Downloads and opens them. Run it after the other two scripts have started their downloads.
