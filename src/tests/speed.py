"""Measure end-to-end window operations, not a remote service. Use only generated records."""
import os,sys,tempfile,subprocess,json,sqlite3,statistics,math,shutil,plistlib
from pathlib import Path
workspace=Path(__file__).resolve().parents[2]
os.chdir(workspace)
def make(root,n):
 root.mkdir(parents=True)
 db=sqlite3.connect(root/'prompts.sqlite3')
 db.execute('CREATE TABLE versions (seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,lookup TEXT NOT NULL,saved REAL NOT NULL,star INTEGER NOT NULL DEFAULT 0,data TEXT NOT NULL)')
 seeds=[('voice','帮我润色这篇文章，保留采访引语和原文事实'),('crash','请修复这个登录闪退，回归检查所有入口'),('writing','写一份面向读者的活动纪要，留下引语'),('ui','整理一下页面的间距和字重，保留原有操作')]
 for i in range(n-1,-1,-1):
  j=i//2
  topic,label=seeds[j%len(seeds)]
  raw=label+'（样本'+str(j+100000)+'）'
  d=dict(id='row-'+str(i),raw=raw,key=raw,topic=topic,mode='model',refs=['root'],created=1781000000000-i*17000,star=i%7==0,title=label+'，第'+str(i%2+1)+'稿。',body='保留原先的操作和说话习惯，避免无关假设。'*6+' 最后检查原稿 '+str(i)+(' 青石巷' if i%30==0 else ''))
  db.execute('INSERT INTO versions(id,lookup,saved,star,data) values (?,?,?,?,?)',(d['id'],d['key'],d['created'],int(d['star']),json.dumps(d,ensure_ascii=False)))
 db.commit();db.close()
def prepare(build,source):
 src=source/'src'
 shutil.copytree(src/'web',build/'Contents/Resources/Web')
 info=plistlib.loads((src/'Info.plist').read_bytes())
 info['CFBundleIdentifier']='local.yanwai.measure'
 dest=build/'Contents/MacOS/Yanwai';dest.parent.mkdir()
 (build/'Contents/Info.plist').write_bytes(plistlib.dumps(info))
 subprocess.run(['swiftc','-swift-version','5','-target','arm64-apple-macos14','-O','-whole-module-optimization','-D','AUDIT',*map(str,(src/'mac').glob('*.swift')),'src/tests/Measure.swift','-o',str(dest)],check=True)
 subprocess.run(['codesign','-fs','-','--timestamp=none',str(build)],check=True)
 return dest
def med(v):
 return [len(v),round(statistics.median(v),2),round(sorted(v)[math.ceil(len(v)*.95)-1],2)]
versions=[Path(x).resolve() for x in sys.argv[1:]] or [workspace]
(workspace/'build/perf').mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory(prefix='native-speed.',dir=str(workspace/'build')) as tmp:
 folder=Path(tmp);logs=[]
 paths={path:prepare(folder/('bench'+str(i)+'.app'),path) for i,path in enumerate(dict.fromkeys(versions))}
 for i,path in enumerate(versions):
  for n in [16,3000]:
   db=folder/('test-'+str(i)+'-'+str(n));make(db,n)
   r=subprocess.run([str(paths[path])],env={**os.environ,'POTETO_DATA_DIR':str(db),'POTETO_AUDIT':'benchmark'},capture_output=True,text=True,timeout=180)
   if r.returncode:print(r.stdout[-1100:],r.stderr[-320:]);raise RuntimeError(r.returncode)
   row=json.loads(next(t[8:] for t in r.stdout.splitlines() if t.startswith('MEASURE ')))
   assert row['items']==n and len(row['opens'])==8 and all(c==min(55,n//2) for c in row['totals']),row
   assert all(len(row[k])==size for k,size in [('search',56),('find',32),('clear',8),('hints',8),('afterWrite',6),('small',32),('large',32)])
   if (path/'src/web/intelligence.js').exists():
    assert all(len(row[k])==32 for k in ('smartSmall','smartLarge'))
   summary={k:med(v) for k,v in row.items() if isinstance(v,list)}
   ms=float(next(t.split()[1] for t in r.stdout.splitlines() if t.startswith('STORE_MS ')))
   print(path.name,n,'read',round(ms,2),summary,flush=True)
   logs.append(dict(dataset=n,version=path.name,store=ms,data=row,summary=summary))
   (workspace/'build/perf/native.json').write_text(json.dumps(logs,indent=2))
 print('NATIVE_SPEED_OK',len(logs),flush=True)
