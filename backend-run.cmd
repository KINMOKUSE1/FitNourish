@echo off
setlocal
if not defined JAVA_HOME set "JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-17.0.20.101-hotspot"
call "%~dp0mvnw.cmd" spring-boot:run %*
endlocal
