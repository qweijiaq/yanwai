# Local fixtures only. No live account or keychain access.
import json, os, subprocess, threading, tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
class Mock(BaseHTTPRequestHandler):
    forwarded=0
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path!='/v1/models':
            Mock.forwarded+=1
            return self.reply({},code=401)
        self.reply({'data':[{'id':'demo'},{'id':'sample'},{'id':'demo'}]})
    def reply(self,body,code=200):
        content=json.dumps(body).encode() if not isinstance(body,bytes) else body
        self.send_response(code);self.send_header('Content-Length',str(len(content)))
        self.send_header('Content-Type','application/json')
        self.end_headers();self.wfile.write(content)
    def do_POST(self):
        b=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.path.startswith('/v1/')
        model=b['model']
        if self.path=='/v1/messages':
            assert self.headers.get('x-api-key') and 'anthropic-version' in self.headers
            return self.reply({'content':[{'type':'thinking','thinking':'ignored'},{'type':'text','text':'ok'}]})
        if self.path!='/v1/chat/completions':
            Mock.forwarded+=1
            return self.reply({},code=401)
        assert self.headers['Authorization'].startswith('Bearer ')
        if model=='redirect':
            self.send_response(307);self.send_header('Location','/v1/forbidden');self.end_headers();return
        if model in ('402','429'): return self.reply({'error':'quota'},code=int(model))
        if model=='fail': return self.reply({'error':'private'},code=401)
        if model=='timeout': return self.reply({'choices':[{'finish_reason':'length'}]})
        if model=='noresult':return self.reply({'choices':[]})
        if model=='reflect':return self.reply({'echo':self.headers['Authorization']})
        if model=='notjson':return self.reply(b'<html>wrong url</html>')
        assert b['messages']==[{'role':'system','content':'sys'},{'role':'user','content':'only this'}]
        self.reply({'choices':[{'message':{'content':'response'}}]})
os.chdir(Path(__file__).resolve().parents[2])
with tempfile.TemporaryDirectory(dir=Path('build').resolve()) as temp:
    binary=Path(temp)/'Check'
    subprocess.run(['swiftc','-swift-version','5','-warnings-as-errors','src/mac/Store.swift','src/mac/Providers.swift','src/mac/Transport.swift','src/mac/ModelCenter.swift','src/tests/TransportChecks.swift','-o',str(binary)],check=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),Mock)
    try:
        t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
        subprocess.run([str(binary),str(server.server_port)],env={**os.environ,'POTETO_DATA_DIR':temp},timeout=60,check=True)
        assert not Mock.forwarded
        print('NO_REDIRECT_OK')
    finally:server.shutdown();server.server_close()
