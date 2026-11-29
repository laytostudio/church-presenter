@echo off
rem Starts Church Presenter in the background (no black window) and closes this one straight away.
rem Close the Church Presenter window to quit. Problems are written to data\church-presenter.log
cd /d "%~dp0app"
if exist "%~dp0python\pythonw.exe" (
  start "" "%~dp0python\pythonw.exe" server.py
) else if exist "C:\Python314\pythonw.exe" (
  start "" "C:\Python314\pythonw.exe" server.py
) else (
  start "" pyw -3 server.py
)
exit /b
