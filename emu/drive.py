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

def ver(): return re.findall(r'versionName=(\S+)',cmd(f'dumpsys package {PK}'))[:1]
def pref(): return ' '.join(cmd(f'su 0 cat /data/data/{PK}/shared_prefs/update.xml').split())[60:400]
def mode(m): open('mode','w').write(m)
def fresh(a): sh('uninstall',PK); print(sh('install','-g',a,t=200).decode().strip()); cmd('logcat -c')
def go(): cmd(f'am start -W -n {PK}/.MainActivity')
def wait_ver(v,n=12):
    for i in range(n):
        if ver()==[v]: return True
        time.sleep(3)
    return False
def menu_updates():
    go(); time.sleep(3)
    for i in range(6):
        n=nodes()
        if any(x[0]=='Menu' or x[1]=='Menu' for x in n): break
        if any(x[0]=='Places' for x in n): cmd('input keyevent 4')
        time.sleep(4)
    tap('^Menu$'); time.sleep(3); tap('^Updates$'); time.sleep(3)
def upnow(): return tap('^Update now$',8)
print('=== 1 wrong key'); mode('bad'); fresh('old.apk'); go(); time.sleep(25); print(pref()); menu_updates(); shot('1_refused'); print('version',ver())
print('=== 2 first time, by tap'); mode('good'); tap('^Check now$'); time.sleep(8); shot('2_ready'); print(pref()); upnow(); time.sleep(5); shot('2_permission')
sw=[n for n in nodes() if 'Switch' in n[3]]; print('switch',sw)
if sw: b=sw[0][2]; cmd(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}')
time.sleep(3); shot('2_allowed'); print(cmd(f'appops get {PK} REQUEST_INSTALL_PACKAGES')); cmd('input keyevent 4'); time.sleep(4); shot('2_after'); print('updated',wait_ver('1.99',5))
if ver()!=['1.99']: go(); time.sleep(8); shot('2_again'); print('updated after reopening',wait_ver('1.99',5))
go(); time.sleep(9); shot('2_new'); print('version',ver(),pref(),'file',cmd(f'su 0 ls /data/data/{PK}/files'))
print('=== 3 by itself'); fresh('old.apk'); cmd(f'appops set {PK} REQUEST_INSTALL_PACKAGES allow'); go(); time.sleep(9)
for i in range(4): shot(f'3_toast{i}'); time.sleep(1)
print(pref()); time.sleep(8); print('still old while open',ver()); cmd('input keyevent 3'); time.sleep(3); print('job',cmd(f'dumpsys jobscheduler | grep -c "{PK}/.UpdateJob"'),cmd(f'cmd jobscheduler run -f {PK} 12')); print('updated',wait_ver('1.99')); print('jobs after',cmd(f'dumpsys jobscheduler | grep "JOB.*UpdateJob"')); go(); time.sleep(8); shot('3_updated')
print('=== 4 Android asks'); fresh('ask.apk'); cmd(f'appops set {PK} REQUEST_INSTALL_PACKAGES allow'); go(); time.sleep(22); menu_updates(); shot('4_menu'); upnow(); time.sleep(5); shot('4_dialog'); print([n[0] for n in nodes() if n[0]][:8]); tap('^(Update|UPDATE|Install)$',4); print('updated',wait_ver('1.99'))
print('=== 5 turned off'); fresh('old.apk'); cmd('svc wifi disable; svc data disable'); go(); time.sleep(16); print('offline',pref()); menu_updates(); shot('5_offline'); tap('Update automatically'); time.sleep(2); print(pref()); shot('5_off'); cmd('svc wifi enable; svc data enable'); time.sleep(8); cmd(f'am force-stop {PK}'); go(); time.sleep(15); print('off: nothing fetched',pref(),cmd(f'dumpsys jobscheduler | grep -c "JOB.*UpdateJob"'))
print(cmd('logcat -d | grep -E "SkyUpdate|FATAL|AndroidRuntime: [^VS]" | tail -20'))
