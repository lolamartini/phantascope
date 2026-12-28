@echo off
rem Puts Phantascope in a folder of its own and adds a shortcut to it on the desktop.
rem From then on, a newer Phantascope.html in Downloads is picked up whenever the shortcut is clicked. Your projects are kept by the browser and are not touched.
setlocal
set "FROM=%~dp0Phantascope.html"
if not exist "%FROM%" set "FROM=%~dp0..\dist\Phantascope.html"
if not exist "%FROM%" (
  echo Phantascope.html is not beside this file.
  echo If you opened a zip, choose Extract all first, then run this from the extracted folder.
  echo.
  pause
  exit /b 1
)
set "ICON=%~dp0phantascope.ico"
set "TO=%LOCALAPPDATA%\Phantascope"
if not exist "%TO%" mkdir "%TO%"
copy /y "%FROM%" "%TO%\Phantascope.html" >nul || goto failed
copy /y "%~dp0open.ps1" "%TO%\open.ps1" >nul || goto failed
if exist "%ICON%" copy /y "%ICON%" "%TO%\phantascope.ico" >nul
powershell -NoProfile -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$icon = Join-Path $env:TO 'phantascope.ico';" ^
  "$link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Phantascope.lnk'));" ^
  "$link.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe';" ^
  "$link.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ' + [char]34 + (Join-Path $env:TO 'open.ps1') + [char]34; $link.WindowStyle = 7;" ^
  "$link.WorkingDirectory = $env:TO; $link.Description = 'A free sound studio';" ^
  "if (Test-Path $icon) { $link.IconLocation = $icon };" ^
  "$link.Save();" ^
  "$old = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Phantascope.url'; if ((Test-Path $old) -and ((Get-Content $old -Raw) -match 'Downloads/Phantascope_5\.html')) { Remove-Item $old }" || goto failed
echo Phantascope is on your desktop.
echo.
pause
exit /b 0
:failed
echo That did not work. You can still open Phantascope.html by double-clicking it.
echo.
pause
exit /b 1
