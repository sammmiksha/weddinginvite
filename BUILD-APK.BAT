@echo off
setlocal
cd /d "%~dp0"

rem Toolchain installed once: JDK 21 in %USERPROFILE%\.jdks, Android SDK in %LOCALAPPDATA%\Android\Sdk
set "JAVA_HOME=%USERPROFILE%\.jdks\jdk-21.0.13+9"
set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "PATH=%JAVA_HOME%\bin;%PATH%"

if not exist "%JAVA_HOME%\bin\java.exe" (
  echo JDK 21 not found at %JAVA_HOME%
  pause
  exit /b 1
)
if not exist "%ANDROID_HOME%\platforms" (
  echo Android SDK not found at %ANDROID_HOME%
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Installing dependencies...
  call npm install --no-audit --no-fund || goto :fail
)

echo Building website...
call npm run build || goto :fail

echo Copying website into the Android app...
call npx cap sync android || goto :fail

echo Building APK...
pushd android
call gradlew.bat assembleDebug || (popd & goto :fail)
popd

copy /y "android\app\build\outputs\apk\debug\app-debug.apk" "Koshal-Krishna-Invite.apk" >nul || goto :fail
echo.
echo Done: %CD%\Koshal-Krishna-Invite.apk
pause
exit /b 0

:fail
echo.
echo APK build failed.
pause
exit /b 1
