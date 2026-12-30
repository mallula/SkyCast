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

import json, urllib.request, websocket
def js(e, tries=8):
    for t in range(tries):
        try:
            pid=cmd(f'pidof {PK}').strip(); sh('forward','--remove-all'); sh('forward','tcp:9333',f'localabstract:webview_devtools_remote_{pid}')
            u=[x for x in json.load(urllib.request.urlopen('http://127.0.0.1:9333/json',timeout=10)) if 'index.html' in x['url']][0]['webSocketDebuggerUrl']; w=websocket.create_connection(u,timeout=20,suppress_origin=True)
            w.send(json.dumps(dict(id=1,method='Runtime.evaluate',params=dict(expression=e,returnByValue=True,userGesture=True)))); r=json.loads(w.recv()); w.close(); return r['result']['result'].get('value',r['result'].get('exceptionDetails'))
        except Exception as x: err=repr(x)[:120]; time.sleep(2)
    return 'JSFAIL '+err
def ver(): return re.findall(r'versionName=(\S+)',cmd(f'dumpsys package {PK}'))[:1]
def mode(m): open('mode','w').write(m)
def logs(n): print(f'--- log {n}\n'+'\n'.join(l[:230] for l in cmd('logcat -b main,system,events,crash -d').split('\n') if re.search(r'SkyUpdate|FATAL|am_kill|am_crash|am_proc_died|AndroidRuntime: |Force stopping|wm_finish|START u0.*(tinyweather|install|MANAGE_UN)|lowmemory|Displayed',l) and re.search(r'tinyweather|FATAL|AndroidRuntime|SkyUpdate|install',l))[-3500:])
def fresh(a): sh('uninstall',PK); print(sh('install','-g',a,t=200).decode().strip()); cmd('logcat -b all -c')
def go(): cmd(f'am start -W -n {PK}/.MainActivity')
def top(): return re.findall(r'topResumedActivity=.*? (\S+/\S+)',cmd('dumpsys activity activities'))[:1]
def wait_ver(v,n=12):
    for i in range(n):
        if ver()==[v]: return True
        time.sleep(3)
    return False
ST="JSON.stringify([AndroidBars.updateState(),document.getElementById('uText').textContent,document.getElementById('uGo').textContent,document.getElementById('burger').className,document.getElementById('toast').hidden?'':document.getElementById('toastT').textContent])"
OPEN="menu(true);document.getElementById('uBox').open=true"
for k in range(30): # Play services update themselves after the first start and take other apps down with them
    time.sleep(10)
    if k>11 and 'gms' not in cmd('dumpsys package | grep -i "pending install"'): break
def alive():
    if top()!=[PK+'/.MainActivity']: print('restarting',top()); go(); time.sleep(12)
print('=== B first update, start to finish'); mode('good'); fresh('old.apk'); go()
for k in range(40):
    alive()
    r=js("document.getElementById('toast').hidden?'':document.getElementById('toastT').textContent",2)
    if 'ready' in str(r): print('toast after',k,r); shot('b1_toast'); break
    time.sleep(1.5)
alive(); print(js(ST)); js("AndroidBars.updateNow()"); time.sleep(6); shot('b2_permission'); print(top()); cmd('input tap 968 1056'); time.sleep(4); shot('b3_allowed'); print(top(),cmd(f'appops get {PK} REQUEST_INSTALL_PACKAGES'))
cmd('input keyevent 4'); time.sleep(3); shot('b4_back'); print(top(),ver()); 
if ver()!=['1.99']: go(); time.sleep(8); shot('b5'); print(top())
print('updated',wait_ver('1.99',6)); logs('B'); time.sleep(5); go()
for k in range(40):
    alive()
    r=js("document.getElementById('toast').hidden?'':document.getElementById('toastT').textContent",2)
    if 'Updated' in str(r): print('toast',r); shot('b6_updated'); break
    time.sleep(1.5)
print(top(),js(ST))
