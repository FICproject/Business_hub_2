@echo off
if exist "%LOCALAPPDATA%\Programs\Java\jdk-17.0.21.1+2\bin\java.exe" (
  set "JAVA_HOME=%LOCALAPPDATA%\Programs\Java\jdk-17.0.21.1+2"
) else (
  set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
)
set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\emulator;%PATH%"

echo ===================================================
echo [1/3] Checking Java and Android SDK...
java -version
echo.
adb devices
echo ===================================================
echo [2/3] Building and running Android App...
echo ===================================================

cd /d "%~dp0"
call npx react-native run-android

pause
