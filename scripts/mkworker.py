# Gera um _worker.js que serve todos os arquivos de dist/ embutidos (deploy no Cloudflare Pages sem upload de assets).
# Uso: python3 scripts/mkworker.py dist _worker.js
import os,sys,json,base64,mimetypes
d=sys.argv[1]; out=sys.argv[2]
mimetypes.add_type('application/javascript','.js'); mimetypes.add_type('text/css','.css')
files={}
for root,_,fs in os.walk(d):
    for f in fs:
        p=os.path.join(root,f); rel='/'+os.path.relpath(p,d).replace(os.sep,'/')
        if rel=='/_worker.js': continue
        b=open(p,'rb').read(); t=mimetypes.guess_type(p)[0] or 'application/octet-stream'
        try: files[rel]={'t':t,'s':b.decode('utf-8')}
        except UnicodeDecodeError: files[rel]={'t':t,'b':base64.b64encode(b).decode()}
js='const F='+json.dumps(files)+''';
function body(f){ if(f.s!==undefined) return f.s; const bin=atob(f.b); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i); return u; }
export default { async fetch(req){
  let p=decodeURIComponent(new URL(req.url).pathname);
  let f=F[p]||F[p.replace(/\\/$/,'')+'/index.html'];
  if(!f && !/\\.[a-z0-9]+$/i.test(p)) f=F['/index.html'];
  if(!f) return new Response('Not found',{status:404});
  const t=f.t.startsWith('text/')||f.t.includes('javascript')?f.t+'; charset=utf-8':f.t;
  const cache=p.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache';
  return new Response(body(f),{headers:{'content-type':t,'cache-control':cache}});
}};
'''
open(out,'w').write(js); print(len(js),'bytes',list(files))
