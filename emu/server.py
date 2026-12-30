import http.server, os
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        print(s.path, flush=True); m=open('mode').read().strip()
        if s.path.endswith('/releases/latest'): s.send_response(302); s.send_header('Location','http://10.0.2.2:8000/mallula/SkyCast/releases/tag/v1.99'); s.end_headers(); return
        if s.path.endswith('/download/v1.99/skycast.apk'): d=open(m+'.apk','rb').read(); s.send_response(200); s.send_header('Content-Length',str(len(d))); s.end_headers(); s.wfile.write(d); return
        s.send_response(404); s.end_headers()
http.server.ThreadingHTTPServer(('0.0.0.0',8000),H).serve_forever()
