"""Package a private snapshot of the local Wrangler preview. Run from repo root."""
import json, sqlite3, hashlib, pathlib, shutil, uuid, subprocess, tempfile
P=pathlib.Path
base=P('.wrangler/portal/v3')
def db(name):
 path,= (base/name).glob('*/'+'?'*64+'.sqlite')
 return sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
base=base.resolve()
with tempfile.TemporaryDirectory() as t:
 dest=P(t)
 private=dest/'private'
 private.mkdir()
 c=json.loads(db('d1').execute("select v from kv where k='config'").fetchone()[0])
 for s in c['screens']:
  key=str(uuid.uuid4())
  for r in c['rules']:
   if r['screen']==s['id']:r['screen']=key
  s['id']=key
 c.pop('override',None)
 if not c['url']:c['url']='http://192.168.1.27:8889/service/whep'
 hashes={}
 media=db('r2')
 for m in c['media']:
  key=m['id']
  blob,size=media.execute('select blob_id,size from _mf_objects where key=?',(key,)).fetchone()
  data=(base/'r2/commerce-slides/blobs'/blob).read_bytes()
  assert len(data)==size and P(key).name==key
  hashes[key]=hashlib.sha256(data).hexdigest()
  (private/key).write_bytes(data)
 for name,obj in [('content',c),('hashes',hashes)]: (private/(name+'.json')).write_text(json.dumps(obj))
 for f in ['worker.js','kv-media.js','schema.sql','package-lock.json','package.json','rollout/deploy.mjs']:shutil.copy(f,dest)
 (dest/'Deploy.cmd').write_bytes(P('rollout/Deploy.cmd').read_text().replace('\n','\r\n').encode())
 (dest/'template.json').write_text(subprocess.check_output(['node_modules/.bin/prettier','--parser','json','wrangler.jsonc'],text=True))
 (dest/'public').mkdir()
 for f in ['index.html','app.js','audio.js','geometry.js','style.css','_headers','play.js','schedule.js','screen.html']:shutil.copy(P('public')/f,dest/'public')
 for f in ['browser-build.js','schedule.test.js','audio.test.js']:shutil.copy(f,dest)
 (dest/'player').mkdir()
 for f in ['index.html','play.js','schedule.js']:shutil.copy(P('player')/f,dest/'player')
 subprocess.run(['node','deploy.mjs','--check'],cwd=t,check=True)
 shutil.make_archive('/workspace/First-Commerce-Cloudflare','zip',t)
