<img src="docs/icon.png" width="96" alt="SkyCast icon">

# SkyCast

A live weather app for Android. Each place is a small floating 3D model of its real streets and buildings, and the forecast plays out on it: rain wets the roads, snow settles on the roofs, wind bends the trees, and windows light up at night.

Created and published by **Sudheer Mallula** ([@mallula](https://github.com/mallula)).

| Day | Golden hour | Rain |
|---|---|---|
| ![A city island by day](docs/day.jpg) | ![Sun rays and warm light before sunset](docs/golden.jpg) | ![Rain over the whole island from one bank of cloud](docs/rain.jpg) |

| Night | Home screen widget | Update message |
|---|---|---|
| ![Street lamps and lit windows at night](docs/night.jpg) | ![Two SkyCast widgets on a home screen](docs/widget.jpg) | ![Update available, with Later and Update now](docs/update.jpg) |

*The five app screens show version 1.22 with test map data and simulated weather, so the streets are not the real Kukatpally. The widget picture shows live data in an earlier version.*

## Features

**Weather**

- Opens on your current location, with search for any other city or town
- Drag through the day, step through the week, or check the wind
- Rain and snow that fall over the whole place from one bank of cloud, with separate drifting clouds in dry weather
- Fog, dust, thunderstorms, rainbows, seasons and the real moon phase

**The place**

- Real streets, building outlines, water and parks, with hills in their true direction
- Trees that suit the place: neem, rain tree, gulmohar and ashoka inland in warm countries, more coconut palms near the sea
- Ground that follows the last 45 days of rain and evaporation: straw-coloured after dry weeks, green after rain, with puddles while it is wet
- Yards, parapets, washing lines, parking under flats, and shop shutters that open and close

**Light and sky**

- Golden light and sun rays only when the sun is low and the sky is clear
- Windows that come on around sunset and mostly go off at night
- More stars where there are fewer city lights, and a horizon drawn from real land heights

**The app**

- Home screen widget with live weather over the same island, refreshed about every half hour. Add one per place, and resize it
- Light mode, dark mode, or the same as the phone
- Updates itself from this repository's Releases page
- No account and no API key

### What is real and what is estimated

Streets, building outlines, water, parks and land heights come from open data. Where the map has no building height, SkyCast estimates it from plot size, nearby main roads and the mapped heights around it. Houses marked "estimated", trees, yards, walls, building details, parked vehicles, traffic and people are illustrative.

## Install

You need Android 7 or later. On your phone, download `skycast.apk` from the [latest release](https://github.com/mallula/SkyCast/releases/latest) and open it. Allow installs from that source if the phone asks. A newer version installs over the old one and keeps your places.

### Updates

From version 1.18, SkyCast looks for a new release when you open it and about twice a day. It downloads a newer `skycast.apk`, checks that it is signed with the same key, and asks **Update now** or **Later**; after Later it waits a day. The first time, Android asks you to allow SkyCast to install apps. After that, on Android 12 or later, updates usually install by themselves soon after you leave the app; older versions ask each time. To turn this off or check by hand, open the menu and tap **Updates**. **Check for updates** in the menu answers every time, also when you already have the latest version.

### Add the widget

In SkyCast, open the menu, tap **Home screen widget** and choose a place. On phones where that does nothing, touch and hold the home screen, choose **Widgets**, then **SkyCast**; that widget shows your current location.

## Build

On Debian or Ubuntu:

```bash
sudo apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java android-sdk-platform-23 default-jdk python3
./build.sh
```

To sign with your own key:

```bash
KEYSTORE=/path/to/key.jks KEYSTORE_PASS=your-password ./build.sh
```

Keep that key out of the repository. Android accepts an update only if it is signed with the same key as the installed app.

### Build on GitHub

The [Build APK](.github/workflows/build-apk.yml) workflow builds the app after every change to it. To start it by hand, open **Actions**, **Build APK**, **Run workflow**. The APK is attached to the finished run; tick **Also publish a release with the APK**, or push a version tag, to also put it on the Releases page. The tag must match `versionName` in `android/AndroidManifest.xml`, and a version can be published only once, so raise `versionCode` and `versionName` first. Installed copies update to whatever release GitHub marks as latest. In a fork, change `RELEASES` in `Updater.java` to your own repository.

To sign with your own key, add two repository secrets under **Settings**, **Secrets and variables**, **Actions**:

- `KEYSTORE_BASE64`: the output of `base64 -w0 key.jks`
- `KEYSTORE_PASS`: the key's password

Without them, the APK gets a test signature and publishing is refused. In a fork, also change `SIGNER` in the workflow to your own certificate's SHA-256.

## Code

| Path | What it does |
|---|---|
| `web/index.html` | Page structure, styles, opening scene and menu |
| `web/js/worlds.js` | 3D building blocks, weather effects and stand-in islands |
| `web/js/map.js` | Reads map tiles and builds the real place |
| `web/js/app.js` | Live data, screens, clouds, camera and controls |
| `android/` | Small Android app that shows the page and handles location. `SkyWidget`, `WidgetJob`, `WidgetArt` and `Weather` are the home screen widget; `Updater`, `UpdateJob` and `UpdateReceiver` install new releases |
| `build.py` | Packs `web/` into one page |
| `build.sh` | Builds and signs the APK |
| `.github/workflows/` | Builds and publishes the APK on GitHub |

## Privacy

To load weather and maps, the app sends the location you view to Open-Meteo and OpenFreeMap. The phone's own geocoder looks up the area name. A widget asks Open-Meteo for its place's weather about every half hour. To look for updates, the app contacts GitHub, unless you turn that off. Saved places stay on the phone.

## Credits

- Weather, place search and terrain heights: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use)
- Map data: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), served by [OpenFreeMap](https://openfreemap.org/) with the [OpenMapTiles](https://www.openmaptiles.org/) design
- 3D graphics: [three.js](https://threejs.org/) (MIT)
- Typeface: [Gabarito](https://fonts.google.com/specimen/Gabarito) (OFL)
- Inspired by a weather-diorama concept by [Faizan](https://x.com/faizanless/status/2135981887227392099)

## Licence

SkyCast is released under the [MIT licence](LICENSE), © 2026 Sudheer Mallula. The bundled [three.js](web/vendor/LICENSE-three.txt) and [Gabarito](web/vendor/LICENSE-gabarito.txt) keep their own licences, and the weather and map data keep the terms listed under Credits.
