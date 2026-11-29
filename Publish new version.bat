@echo off
title Publish a new version of Church Presenter
cd /d "%~dp0"
echo.
echo   Publish a new version of Church Presenter
echo   ------------------------------------------
echo   Installed copies (in every church) will offer this update by themselves.
echo.
set /p CURRENT=<app\version.txt
echo   Current version: %CURRENT%
echo.
set /p NEWVER=  New version number (for example 2.0.1):
set /p NOTES=  What is new (one line):
echo.
if exist "C:\Python314\python.exe" (
  "C:\Python314\python.exe" "tools\release.py" "%NEWVER%" "%NOTES%"
) else (
  py -3 "tools\release.py" "%NEWVER%" "%NOTES%"
)
echo.
pause
