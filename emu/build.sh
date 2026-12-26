set -euo pipefail
O=$(mktemp -d); J=/usr/lib/android-sdk/platforms/android-23/android.jar; mkdir -p $O/s $O/m $O/g $O/c
aapt package -f -M emu/AndroidManifest.xml -I $J -F $O/a.apk; aapt package -f -m -J $O/g -M android/AndroidManifest.xml -S android/res -I $J
javac -nowarn --release 8 -d $O/s android/stub/*.java; javac -nowarn --release 8 -cp $J:$O/s -d $O/m $(find android/src $O/g -name '*.java'); javac -nowarn --release 8 -cp $J:$O/m -d $O/c emu/src/com/tinyweatherworlds/app/Sheet.java
dalvik-exchange --dex --min-sdk-version=24 --output=$O/classes.dex $O/c; (cd $O; aapt add a.apk classes.dex >/dev/null); zipalign -f 4 $O/a.apk $O/b.apk; apksigner sign --ks test.jks --ks-pass pass:skycast-test --min-sdk-version 24 --out sheet.apk $O/b.apk
