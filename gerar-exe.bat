@echo off
title Gerar Instalador Windows (.exe) - Kontrast Live Studio
echo ========================================================
echo   Gerando Kontrast Live Studio (.exe) para Windows
echo ========================================================
echo.
call npm install --legacy-peer-deps
if errorlevel 1 goto erro
call npm run build
if errorlevel 1 goto erro
call npm install --no-save --legacy-peer-deps electron electron-builder
if errorlevel 1 goto erro
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npx electron-builder --win --config electron-builder.json
if errorlevel 1 goto erro
echo.
echo Concluido! Os arquivos .exe foram gerados na pasta "release".
pause
exit /b 0

:erro
echo.
echo Ocorreu um erro durante a compilacao do .exe. Verifique se o Node.js 20+ esta instalado.
pause
exit /b 1
