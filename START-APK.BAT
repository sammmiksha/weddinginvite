@echo off
setlocal
cd /d "%~dp0"

rem Runs the Android app on this PC inside its own "WeddingInvite" phone emulator.
rem Other emulators that are already running are left alone.
set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "ADB=%ANDROID_HOME%\platform-tools\adb.exe"
set "EMULATOR=%ANDROID_HOME%\emulator\emulator.exe"
set "AVD=WeddingInvite"
set "APK=Koshal-Krishna-Invite.apk"
set "APP=com.koshalkrishna.invite"

if not exist "%APK%" (
  echo %APK% not found. Run BUILD-APK.BAT first.
  pause
  exit /b 1
)
if not exist "%EMULATOR%" (
  echo Android emulator not installed at %EMULATOR%
  pause
  exit /b 1
)

"%ADB%" start-server >nul 2>nul
call :find_serial
if defined SERIAL goto wait_boot

echo Starting the %AVD% phone emulator...
start "%AVD% phone" "%EMULATOR%" -avd %AVD% -no-boot-anim
:wait_device
ping -n 3 127.0.0.1 >nul
call :find_serial
if not defined SERIAL goto wait_device

:wait_boot
echo Waiting for the phone to boot (first start can take a few minutes)...
:boot_loop
set "BOOTED="
for /f "delims=" %%b in ('"%ADB%" -s %SERIAL% shell getprop sys.boot_completed 2^>nul') do set "BOOTED=%%b"
if not "%BOOTED%"=="1" (
  ping -n 3 127.0.0.1 >nul
  goto boot_loop
)

echo Installing %APK% on %SERIAL%...
"%ADB%" -s %SERIAL% install -r "%APK%" || goto fail
echo Opening the invite...
"%ADB%" -s %SERIAL% shell am start -n %APP%/.MainActivity >nul || goto fail
rem The emulator can reopen with its title bar above the screen; move it to the top-left corner.
powershell -NoProfile -Command "Add-Type -Name W -Namespace U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool MoveWindow(IntPtr h,int x,int y,int w,int ht,bool r); [DllImport(\"user32.dll\")] public static extern bool GetWindowRect(IntPtr h, int[] r);'; Get-Process qemu-system-x86_64 -ErrorAction SilentlyContinue | ForEach-Object { $r = New-Object int[] 4; [U.W]::GetWindowRect($_.MainWindowHandle, $r) | Out-Null; [U.W]::MoveWindow($_.MainWindowHandle, 80, 20, $r[2]-$r[0], $r[3]-$r[1], $true) | Out-Null }"
echo Done. The invite is open in the %AVD% phone window.
exit /b 0

:fail
echo.
echo Could not install or open the app.
pause
exit /b 1

rem Sets SERIAL to the emulator running the %AVD% AVD, if any.
:find_serial
set "SERIAL="
rem "call" keeps cmd from stripping the quotes around the adb path when a pipe follows;
rem findstr matches the name because adb ends the line with an extra carriage return.
for /f "tokens=1" %%d in ('call "%ADB%" devices ^| findstr /b "emulator-"') do (
  for /f %%n in ('call "%ADB%" -s %%d emu avd name 2^>nul ^| findstr /b /i /c:"%AVD%"') do set "SERIAL=%%d"
)
exit /b 0
