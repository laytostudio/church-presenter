@echo off
title Making the Church Presenter setup files
cd /d "%~dp0"
if exist "C:\Python314\python.exe" (
  "C:\Python314\python.exe" "tools\build.py"
) else (
  py -3 "tools\build.py"
)
echo.
echo The new files are in the "Setup files" folder.
pause
