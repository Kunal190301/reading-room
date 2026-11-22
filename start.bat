@echo off
cd /d "%~dp0"
start "" http://localhost:8417/
python -m http.server 8417
