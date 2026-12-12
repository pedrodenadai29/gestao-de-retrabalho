@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title FACCHINI - GESTAO DE RETRABALHO - VALIDACAO LOCAL
if not exist "index.html" (
  echo Nao foi encontrado index.html nesta pasta.
  pause
  exit /b 1
)
set "PY_CMD="
where py >nul 2>&1 && set "PY_CMD=py"
if not defined PY_CMD (where python >nul 2>&1 && set "PY_CMD=python")
if not defined PY_CMD (
  echo Python nao foi encontrado. Instale o Python para executar em localhost.
  echo Em alternativa, abra index.html no navegador (armazenamento local pode variar conforme o navegador).
  pause
  exit /b 1
)
echo.
echo ================================================================
echo   FACCHINI - GESTAO DE RETRABALHO - MODO DE TESTES
echo ================================================================
echo   Acesso apenas neste computador: http://127.0.0.1:8002/
echo   Dados gravados no armazenamento local do navegador.
echo   Login demonstrativo: admin / admin
echo   Nao exponha este teste na rede ou na internet.
echo   Para encerrar: CTRL+C
start "" powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:8002/'"
%PY_CMD% -m http.server 8002 --bind 127.0.0.1
endlocal
