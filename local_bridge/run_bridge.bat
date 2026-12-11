@echo off
chcp 65001 >nul
title Warehouse20 Local Bridge - Arduino
cd /d "%~dp0"
set PY=python
where python >nul 2>nul || set PY=py
%PY% -c "import serial" 2>nul || (echo Dang cai pyserial lan dau... & %PY% -m pip install -r requirements.txt)
echo  Local Bridge dang chay. Dong cua so nay la tat bridge.
echo  Cau hinh o config.json (token phai trung LTP_BRIDGE_TOKEN tren may chu).
echo.
%PY% agent.py %*
pause
