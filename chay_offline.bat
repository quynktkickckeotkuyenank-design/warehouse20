@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PY=python
where python >nul 2>nul || set PY=py
%PY% -c "import flask, requests" 2>nul || (echo Dang cai Flask lan dau, can co mang... & %PY% -m pip install flask requests)
set ALLOW_DEV=1
set INSECURE_COOKIE=1
set ADMIN_USER=admin
set ADMIN_PASSWORD=123456
set LTP_BRIDGE_TOKEN=warehouse20-local
echo.
echo  Smart Warehouse dang chay tai: http://localhost:5000
echo  Dang nhap: admin / 123456
echo  Light-to-Pick Local Bridge token: warehouse20-local (doi ca o local_bridge/config.json neu muon doi)
echo  Dong cua so nay la tat web.
echo.
start "" http://localhost:5000
%PY% app.py
pause
