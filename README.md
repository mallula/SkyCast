<img src="docs/icon.png" width="96" alt="SkyCast icon">

# SkyCast

A live weather app for Android. Each place is a small floating 3D model of its real streets and buildings, and the forecast plays out on it: rain wets the roads, snow settles on the roofs, wind bends the trees, and windows light up at night.

Created and published by **Sudheer Mallula** ([@mallula](https://github.com/mallula)).

| Places | Day | Night | Menu |
|---|---|---|---|
| ![Places list](docs/places.jpg) | ![City by day](docs/day.jpg) | ![City at night](docs/night.jpg) | ![Menu](docs/menu.jpg) |

*Screenshots use test map data and simulated weather.*

## Features

- Opens on your current location, with search for any other city or town
- Home screen widget with the live weather over the same island: open the menu, then **Home screen widget**
- Real streets, building outlines, water and parks around each place, with hills in their true direction
- Drag through the day, step through the week, or check the wind
- Rain, snow, fog, dust, thunderstorms, rainbows, seasons and the real moon phase
- Light mode, dark mode, or the same as the phone
- No account and no API key

Building heights that the map lacks, houses marked "estimated", trees, traffic and people are illustrative.

## Install

You need Android 7 or later. Build the APK as below, copy it to the phone and open it.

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

The [Build APK](.github/workflows/build-apk.yml) workflow builds the app after every change to it. To start it by hand, open **Actions**, **Build APK**, **Run workflow**. The APK is attached to the finished run; tick **publish**, or push a tag such as `v1.13`, to also put it on the Releases page.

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
| `android/` | Small Android app that shows the page, handles location and draws the home screen widget |
| `build.py` | Packs `web/` into one page |
| `build.sh` | Builds and signs the APK |

## Privacy

To load weather and maps, the app sends the location you view to Open-Meteo and OpenFreeMap. The phone's own geocoder looks up the area name. A widget asks Open-Meteo for its place's weather about every half hour. Saved places stay on the phone.

## Credits

- Weather, place search and terrain heights: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use)
- Map data: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), served by [OpenFreeMap](https://openfreemap.org/) with the [OpenMapTiles](https://www.openmaptiles.org/) design
- 3D graphics: [three.js](https://threejs.org/) (MIT)
- Typeface: [Gabarito](https://fonts.google.com/specimen/Gabarito) (OFL)
- Inspired by a weather-diorama concept by [Faizan](https://x.com/faizanless/status/2135981887227392099)

## Licence

SkyCast is released under the [MIT licence](LICENSE), © 2026 Sudheer Mallula. The bundled [three.js](web/vendor/LICENSE-three.txt) and [Gabarito](web/vendor/LICENSE-gabarito.txt) keep their own licences, and the weather and map data keep the terms listed under Credits.
