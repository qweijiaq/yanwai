"""Exercise the hidden Swift/WKWebView build with a loopback-only test service."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, os, tempfile, threading, subprocess

seen=[]
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.path=='/v1/chat/completions' and data['model']=='test-service'
        system,user=[i['content'] for i in data['messages']]
        assert '<|im_' not in system+user and '不可外发测试标识' not in user
        if '共同点' in system:
            assert '口吻' in user and '关门' not in user
            seen.append('learn')
            out='保留我的口吻，结尾不要强行升华。'
        elif '每行依次' in system:
            assert '周报' in user and '关门' not in user
            seen.append('summary')
            out='NONE'
        else:
            assert '关门' in user
            seen.append('rewrite')
            out='请写一句店门口贴的通知，说明今天提前一小时关门，不写原因。'
        reply=json.dumps({'choices':[{'message':{'content':out}}]}).encode()
        self.send_response(200)
        self.send_header('Content-Length',str(len(reply)))
        self.end_headers()
        self.wfile.write(reply)

os.chdir(Path(__file__).resolve().parents[2])
app=Path('build/ServiceAudit.app/Contents/MacOS/Yanwai').resolve()
with ThreadingHTTPServer(('127.0.0.1',0),Handler) as srv:
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        folder=tempfile.mkdtemp(dir=Path('build').resolve(),prefix='service.')
        print(folder,flush=True)
        for part in ['service','service-reopen']:
            subprocess.run([app],env=dict(os.environ,POTETO_AUDIT=part,POTETO_DATA_DIR=folder,TEST_PORT=str(srv.server_port)),check=True,timeout=55)
        assert seen==['rewrite','learn','summary'],seen
    finally:srv.shutdown()
