@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 우리집 수질 사이트를 시작합니다...
start "" http://localhost:8000/mobile
node server.js
