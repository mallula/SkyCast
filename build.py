#!/usr/bin/env python3
"""Packs web/ into the single page that the Android app bundles: android/assets/index.html"""
import base64, pathlib, re
root = pathlib.Path(__file__).parent
web = root / 'web'
page = (web / 'index.html').read_text()
version = re.search(r'android:versionName="([^"]+)"', (root / 'android/AndroidManifest.xml').read_text()).group(1)
page = re.sub(r'/\*include (\S+?)\*/', lambda m: (web / m.group(1)).read_text(), page)
page = re.sub(r'/\*base64 (\S+?)\*/', lambda m: base64.b64encode((web / m.group(1)).read_bytes()).decode(), page)
page = page.replace('{{VERSION}}', version)
out = root / 'android/assets/index.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(page)
print(f'Built {out.relative_to(root)} for version {version} ({len(page) // 1024} KB)')
