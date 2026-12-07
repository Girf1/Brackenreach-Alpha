@echo off
setlocal
pushd "%~dp0.."
where python >nul 2>nul
if errorlevel 1 goto launcher
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto launcher
python -B -m graphics.studio %*
goto finished

:launcher
py -3 -B -m graphics.studio %*

:finished
set "studio_result=%errorlevel%"
popd
if not "%studio_result%"=="0" pause
exit /b %studio_result%
