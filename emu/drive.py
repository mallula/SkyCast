import subprocess as S, re, time, os, sys, html
os.makedirs('shots',exist_ok=True); PK='com.tinyweatherworlds.app'
def sh(*a,t=90,**k):
    try: return S.run(['adb',*a],capture_output=True,timeout=t,**k).stdout
    except S.TimeoutExpired: print('TIMEOUT',a); return b''
def cmd(c,t=90): return sh('shell',c,t=t).decode(errors='replace')
def shot(n): open(f'shots/{n}.png','wb').write(sh('exec-out','screencap','-p'))
def nodes():
    cmd('rm -f /sdcard/u.xml'); cmd('uiautomator dump /sdcard/u.xml',60); x=cmd('cat /sdcard/u.xml'); out=[]
    for m in re.finditer(r'<node [^>]*>',x):
        g=lambda k:html.unescape((re.search(k+r'="([^"]*)"',m[0]) or [0,''])[1]); b=list(map(int,re.findall(r'\d+',g('bounds')))) or [0]*4; out.append((g('text'),g('content-desc'),b,g('class')))
    return out
def tap(pat,tries=6,last=False):
    for i in range(tries):
        L=[n for n in nodes() if re.search(pat,n[0]) or re.search(pat,n[1])]
        if L: n=L[-1 if last else 0]; b=n[2]; print('tap',pat,n[0] or n[1],b); cmd(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); return True
        time.sleep(2)
    print('NOT FOUND',pat,[n[0] or n[1] for n in nodes() if n[0] or n[1]][:40]); return False
def xy(a,b): cmd(f'input tap {a} {b}')
cmd('settings put global hidden_api_policy 1'); cmd('settings put secure show_ime_with_hard_keyboard 0')
print(sh('install','-r','-g','skycast.apk',t=200).decode()); print(sh('install','-r','sheet.apk',t=200).decode())
for i in range(3): sh('emu','geo','fix','78.3915','17.4948')
cmd('logcat -c'); cmd(f'am start -W -n {PK}/.MainActivity'); time.sleep(6); shot('01_intro')
for i in range(14):
    for j in range(2): sh('emu','geo','fix','78.3915','17.4948')
    time.sleep(8); f=cmd(f'run-as {PK} ls files 2>&1; su 0 ls /data/data/{PK}/files 2>&1')
    if f.count('island_me')>=3: break
print('pictures after',i,f); shot('02_app')

def menu(opened=False):
    for i in range(8):
        n=nodes(); print('menu sees',[x[0] or x[1] for x in n if x[0] or x[1]][:3])
        if any(x[0]=='Menu' or x[1]=='Menu' for x in n): break
        if any(x[0]=='Places' for x in n): cmd('input keyevent 4')
        elif n: cmd(f'am start -W -n {PK}/.MainActivity')
        time.sleep(4)
    tap('^Menu$'); time.sleep(3)
    if not opened: xy(452,604); time.sleep(3)
for i in range(12):
    if any('Your location' in n[0] for n in nodes()): break
    if any(n[0]=='Places' for n in nodes()): cmd('input keyevent 4')
    for j in range(2): sh('emu','geo','fix','78.3915','17.4948')
    time.sleep(5)
menu(); shot('04_menu'); xy(480,892); time.sleep(8); shot('05_pin'); tap('^(Add to home screen|Add automatically)$',4); time.sleep(8); cmd('input keyevent 3'); time.sleep(12); shot('07_home')
W=[(n[1],n[2]) for n in nodes() if re.search(r', .*\u00b0',n[1])]; print('widgets on screen',W)
menu(True); shot('09_menu'); xy(480,1040); time.sleep(16); shot('10_pin2'); tap('^(Add to home screen|Add automatically)$',4); time.sleep(8); cmd('input keyevent 3'); time.sleep(12); shot('11_home2')
print('widgets on screen',[(n[1],n[2]) for n in nodes() if re.search(r', .*\u00b0',n[1])]); print(cmd('dumpsys appwidget | grep -A12 "^Widgets"'))
tap(r'^(?!Kukat).*, .*\u00b0',2); time.sleep(6); shot('12_opened'); print('opened while running:',[n[0] for n in nodes() if n[0]][:6])
cmd('input keyevent 3'); time.sleep(1); cmd(f'am kill {PK}'); time.sleep(2); print('alive?',cmd(f'pidof {PK}'))
tap(r'^(?!Kukat).*, .*\u00b0',2); time.sleep(12); shot('13_cold'); print('opened from closed:',[n[0] for n in nodes() if n[0]][:6]); cmd('input keyevent 3')
# weather must refresh by itself with the app closed
cmd('cmd uimode night yes'); cmd(f'am kill {PK}'); print('regular job',cmd(f'cmd jobscheduler run -f {PK} 2')); time.sleep(12); shot('14_dark')
print(cmd(f'su 0 cat /data/data/{PK}/shared_prefs/widget.xml | grep -oE "name=.(at|on|wx)[^>]{{0,60}}"')); cmd('cmd uimode night no')
print(cmd('am instrument -w com.tinyweatherworlds.test/com.tinyweatherworlds.app.Sheet',120)); cmd(f'su 0 cp -r /data/data/{PK}/files/sheet /sdcard/sheet'); cmd('su 0 chmod -R 777 /sdcard/sheet'); sh('pull','/sdcard/sheet','shots/sheet')
for w in ('day','dusk','night'): open(f'shots/me_{w}.webp','wb').write(sh('exec-out',f'su 0 cat /data/data/{PK}/files/island_me_{w}.webp'))
L=cmd('logcat -d'); open('shots/log.txt','w').write('\n'.join(l for l in L.split('\n') if re.search(r'SkyWidget|AndroidRuntime|FATAL|chromium|tinyweather|JavaBinder',l))[-60000:])
