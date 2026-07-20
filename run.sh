#!/usr/bin/env bash
# Starts a local server for the AI Study Assistant and opens it in your browser.

PORT=8000

echo "Starting AI Study Assistant on http://localhost:$PORT ..."
echo "Press Ctrl+C to stop the server."

if command -v python3 &> /dev/null; then
    python3 -m webbrowser "http://localhost:$PORT" 2>/dev/null &
    python3 -m http.server $PORT
elif command -v python &> /dev/null; then
    python -m webbrowser "http://localhost:$PORT" 2>/dev/null &
    python -m SimpleHTTPServer $PORT
elif command -v npx &> /dev/null; then
    npx serve -l $PORT
else
    echo "No Python or Node.js found. Please install one of them, or just open index.html directly in your browser."
    exit 1
fi
