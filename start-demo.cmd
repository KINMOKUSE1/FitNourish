@echo off
setlocal
cd /d "%~dp0"
if not defined JAVA_HOME set "JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-17.0.20.101-hotspot"
if not exist "target\fitnourish-0.1.0-SNAPSHOT.jar" (
  call mvnw.cmd -DskipTests package
  if errorlevel 1 exit /b 1
)
java -jar target\fitnourish-0.1.0-SNAPSHOT.jar --server.port=8081
pause
