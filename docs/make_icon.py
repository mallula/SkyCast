# SkyCast icon, edge to edge. The whole scene, sky included, is the FOREGROUND layer: some launchers swap the background layer for a dark tile.
from playwright.sync_api import sync_playwright
def win(x,y,c,r,dx,dy,w,h,off=()): return ''.join(f'<rect x="{x+i*dx}" y="{y+j*dy}" width="{w}" height="{h}" rx="2.5" fill="{"#86a8da" if (i,j) in off else "#ffcb52"}"/>' for i in range(c) for j in range(r))
SKY='''<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset=".14" stop-color="#1767dd"/><stop offset=".72" stop-color="#7fd0ff"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="432" height="432" fill="url(#s)"/>'''
ART=f'''<circle cx="286" cy="150" r="125" fill="url(#g)"/><circle cx="286" cy="150" r="52" fill="#ffd23f"/>
<path d="M0 286Q70 238 150 262T300 250T432 268V432H0Z" fill="#7cc65a"/>
<path d="M104 172h48v130h-48z" fill="#f6f9ff"/><path d="M152 172l20 11v119h-20z" fill="#b9c9ea"/>{win(113,185,2,5,17,22,12,14,((1,1),(0,3)))}
<path d="M172 100h60v205h-60z" fill="#ff5f6d"/><path d="M232 100l25 14v191h-25z" fill="#c93a52"/>{win(182,115,2,8,23,23,16,15,((0,1),(1,3),(0,5)))}
<path d="M262 206h46v100h-46z" fill="#fff"/><path d="M308 206l17 9v91h-17z" fill="#c3d0ec"/>{win(271,219,2,3,16,22,11,14,((1,0),))}
<path d="M0 322Q90 276 210 296T432 286V432H0Z" fill="#4f9f40"/><path d="M0 352Q120 316 240 336T432 322V432H0Z" fill="#3f8a35"/>
<g><circle cx="262" cy="306" r="30" fill="#dbe6fa"/><circle cx="308" cy="294" r="38" fill="#dbe6fa"/><rect x="220" y="294" width="134" height="42" rx="21" fill="#dbe6fa"/><circle cx="262" cy="300" r="29" fill="#fff"/><circle cx="306" cy="288" r="37" fill="#fff"/><rect x="222" y="290" width="130" height="38" rx="19" fill="#fff"/></g>'''
full=SKY+ART; R='android/res/mipmap-xxxhdpi/'
with sync_playwright() as p:
  b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); g=b.new_page(viewport={"width":432,"height":432})
  def shot(v,f): g.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style><svg width="432" height="432" viewBox="{v}">{full}</svg>'); g.screenshot(path=f)
  shot("0 0 432 432",R+'skycast_full.png'); shot("72 72 288 288",'docs/icon.png')
  g.set_viewport_size({"width":900,"height":290}); t=lambda s,r:f'<div style="width:{s}px;height:{s}px;border-radius:{r};overflow:hidden;display:inline-block;margin:20px;background:#262626"><svg width="{s}" height="{s}" viewBox="72 72 288 288">{full}</svg></div>'
  g.set_content(f'<body style="margin:0;background:#17121a">{t(230,"24%")}{t(230,"50%")}{t(148,"24%")}{t(64,"24%")}'); g.screenshot(path='docs/icon-preview.png'); b.close()
