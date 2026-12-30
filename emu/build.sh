set -euo pipefail
S=android/src/com/tinyweatherworlds/app/Updater.java; M=android/AndroidManifest.xml
D='s/        web = new WebView(this);/        WebView.setWebContentsDebuggingEnabled(true); web = new WebView(this);/'; mk(){ ./build.sh >/dev/null 2>&1; mv skycast.apk "$1"; aapt dump badging "$1" | head -1; }
sed -i "$D" android/src/com/tinyweatherworlds/app/MainActivity.java; mk real.apk
sed -i 's|https://github.com/mallula/SkyCast/releases/|http://10.0.2.2:8000/mallula/SkyCast/releases/|' $S; sed -i 's/usesCleartextTraffic="false"/usesCleartextTraffic="true"/' $M
mk old.apk; sed -i 's/invoke(o, 2)/invoke(o, 1)/' $S; mk ask.apk
sed -i 's/versionCode="[0-9]*"/versionCode="99"/;s/versionName="[^"]*"/versionName="1.99"/' $M; mk good.apk
mv test.jks keep.jks; mk bad.apk; mv keep.jks test.jks
