@echo off
title Undertext
cd /d "%~dp0"
start "" http://localhost:8800
python -m http.server 8800 --bind 127.0.0.1
pause
