@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 goto use_launcher
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto use_launcher
python -B -m brackenreach --open %*
goto finished

:use_launcher
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto missing_python
py -3 -B -m brackenreach --open %*
goto finished

:missing_python
echo Brackenreach requires Python 3.10 or later.
pause
exit /b 1

:finished
if errorlevel 1 pause
