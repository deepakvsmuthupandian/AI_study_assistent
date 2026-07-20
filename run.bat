@echo off
REM Starts a local server for the AI Study Assistant and opens it in your browser.

set PORT=8000

echo Starting AI Study Assistant on http://localhost:%PORT% ...
echo Press Ctrl+C to stop the server.

where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    start http://localhost:%PORT%
    python -m http.server %PORT%
    goto :eof
)

where npx >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    npx serve -l %PORT%
    goto :eof
)

echo No Python or Node.js found. Please install one of them, or just open index.html directly in your browser.
pause
