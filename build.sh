#!/bin/bash
# Builds skycast.apk without Gradle or Android Studio.
# On Debian or Ubuntu: apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java android-sdk-platform-23 default-jdk python3
#
# Signing: set KEYSTORE and KEYSTORE_PASS to use your own key. Otherwise a throwaway test key is made.
# Android only updates an installed app when the new APK is signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
unset JAVA_TOOL_OPTIONS || true
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
export KEYSTORE_PASS=${KEYSTORE_PASS:-skycast-test}
KEYSTORE=${KEYSTORE:-test.jks}
OUT=$(mktemp -d)

python3 build.py
mkdir -p "$OUT/classes" "$OUT/stub"
mkdir -p "$OUT/gen"
aapt package -f -m -J "$OUT/gen" -M android/AndroidManifest.xml -S android/res -A android/assets -I "$JAR" -0 arsc -F "$OUT/a.apk"
javac -nowarn --release 8 -d "$OUT/stub" android/stub/*.java   # newer Android class, needed only to compile
javac -nowarn --release 8 -cp "$JAR:$OUT/stub" -d "$OUT/classes" $(find android/src "$OUT/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"
(cd "$OUT" && aapt add a.apk classes.dex > /dev/null)
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass:env KEYSTORE_PASS -keypass:env KEYSTORE_PASS -alias app -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=SkyCast test"
fi
zipalign -f -p 4 "$OUT/a.apk" "$OUT/b.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --min-sdk-version 24 --out skycast.apk "$OUT/b.apk"
echo "Built skycast.apk"
