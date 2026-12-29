"""Hidden macOS exercise with throwaway data. --live uses only synthetic Go inputs."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import json,os,shutil,subprocess,sys,tempfile,threading

seen=[]
firstAttempt=[]
blocked=[]
class Fake(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_POST(self):
        payload=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.path=='/v1/chat/completions' and payload['model']=='test-service'
        system,user=[m['content'] for m in payload['messages']]
        assert 'LOCAL_ONLY' not in (system+user)
        if '挑选适合本次请求' in system:
            packet=json.loads(user)
            assert set(packet)=={'task','methods'} and '本周的工作进展' in packet['task']
            assert all(set(r)=={'name','cues','when','n'} for r in packet['methods'])
            result=json.dumps([r['n'] for r in packet['methods'] if r['name'] in ('进展结构','排期说明')])
            seen.append('shortlist')
        elif '拆成以后可复用' in system:
            assert set(json.loads(user))=={'name','text'}
            result=json.dumps(dict(name='通知润色',when='把通知改得好懂',cues='公告润色，修改通知',avoid='公告栏设置',principles='把要做的动作说清楚，不编理由。',tips='用明确的动词。'),ensure_ascii=False)
            seen.append('outline')
        else:
            assert '同步进度' in user and '完成和受阻' in user and '已经确定' in user
            if not seen:
                firstAttempt.append(payload)
                seen.append('503')
                self.send_response(503)
                self.send_header('Content-Length','0')
                self.end_headers()
                return
            if seen==['503']:assert firstAttempt[0]==payload
            if '暂定' in user and not blocked:
                blocked.append(user)
                result='请按我附上的开发进度和排期整理，预计日期写为暂定。'
                seen.append('assumption')
            elif '暂定' in user:
                assert '原样指代' in system and user==blocked[0] and '附上的开发进度' not in user
                result='帮我把本周进展同步给组里，带上排期。\n完成和受阻的事情分开写，标明要谁配合，预计日期写成暂定。'
                seen.append('trial')
            else:
                result='帮我把本周的进展与排期写给组里。\n说明做完的事和卡住的事，区分确认过的时间与待确认日期。'
                seen.append('rewrite')
        data=json.dumps({'choices':[{'message':{'content':result}}]},ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

os.chdir(Path(__file__).resolve().parents[2])
app=Path('build/ServiceAudit.app/Contents/MacOS/Yanwai').resolve()
live=sys.argv[1:]==['--live']
assert sys.argv[1:] in ([],['--live'])
def exercise(folder,port,mode):
    env=dict(os.environ,POTETO_AUDIT=mode,POTETO_DATA_DIR=str(folder),TEST_PORT=str(port),SYNTHETIC_ONLY='1')
    subprocess.run([app],env=env,check=True,timeout=360 if live else 90)
with ThreadingHTTPServer(('127.0.0.1',0),Fake) as srv:
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        first=Path(tempfile.mkdtemp(dir=Path('build').resolve(),prefix='studio.'))
        print(first,flush=True)
        port=srv.server_port
        exercise(first,port,'studio-live' if live else 'studio')
        exercise(first,port,'studio-reopen')
        backup,=(first/'Exports').glob('*/methods-1.json')
        body=json.loads(backup.read_text())
        assert len(body['methods'])==5 and body['format']=='yanwai-methods'
        assert not any(set(m)&{'id','edition','sources','feedback','key','apiKey','auth'} for m in body['methods'])
        second=Path(tempfile.mkdtemp(dir=Path('build').resolve(),prefix='studio.'))
        print(second,flush=True)
        shutil.copy(backup,second/'methods.json')
        exercise(second,port,'studio-restore')
        assert seen==([] if live else ['503','rewrite','assumption','trial','outline','shortlist']),seen
        print('STUDIO_INTEGRATION_OK', 'synthetic Go' if live else 'local server')
    finally:
        srv.shutdown()
