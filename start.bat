@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SafeBuild

rem 처음 실행이면 필요한 것 설치
if not exist node_modules (
  echo [SafeBuild] 실행 도구 설치 중...
  call npm install || goto :fail
)
if not exist client\node_modules (
  echo [SafeBuild] 3D 클라이언트와 에이전트 서버 설치 중...
  call npm run setup || goto :fail
)

rem Python dependencies may have failed even when client/node_modules exists.
node tools/python.mjs -c "import fastapi, uvicorn, httpx, dotenv; from pydantic import BaseModel" >nul 2>&1
if errorlevel 1 (
  node tools/python.mjs -m pip install --only-binary=:all: -r agent/requirements.txt || goto :fail
)

rem 이전에 켜 둔 서버가 포트(3D 5175, API 8000)를 잡고 있으면 종료하고 새로 띄운다
for %%P in (5175 8000) do (
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr /r /c:":%%P .*LISTENING"') do (
    if not "%%I"=="0" (
      echo [SafeBuild] 포트 %%P 를 쓰던 프로세스^(PID %%I^)를 종료합니다.
      taskkill /PID %%I /T /F >nul 2>&1
    )
  )
)

echo.
echo [SafeBuild] 3D 화면: http://localhost:5175
echo [SafeBuild] 서버 API: http://localhost:8000/docs
echo [SafeBuild] 끄려면 이 창에서 Ctrl+C 를 누르거나 창을 닫으세요.
echo.

rem 서버가 뜰 시간을 조금 준 뒤 브라우저 열기
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:5175"
call npm run dev
goto :eof

:fail
echo.
echo [SafeBuild] 설치에 실패했습니다. 위의 오류 메시지를 확인하세요.
pause
