import os,gzip,json,re,subprocess,sys,webbrowser,threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,parse_qs
ROOT=Path(os.environ.get('WX_RESOURCES',Path(__file__).resolve().parent))
D=ROOT/'data'
USER_DATA=Path(os.environ.get('WX_DATA',D))
B=USER_DATA/'books'
B.mkdir(exist_ok=True,parents=True)
WEB=ROOT/'web'
def web_root():
 if 'WX_UPDATES' in os.environ:
  live=Path(os.environ['WX_UPDATES'])/'active'
  if (live/'index.html').is_file():return live
 return WEB
table={ord(x.split()[0]):x.split()[1] for x in (D/'opencc-TSCharacters.txt').read_text().splitlines() if x.strip() and not x.startswith('#') and len(x.split()[0])==1}
def simple(s):return s.translate(table)
featured={'23962':('西游记','吴承恩'),'24264':('红楼梦','曹雪芹'),'25192':('浮生六记','沈复'),'23950':('三国演义','罗贯中'),'51828':('聊斋志异','蒲松龄'),'23863':('水浒传','施耐庵'),'27166':('呐喊','鲁迅'),'24032':('儒林外史','吴敬梓'),'23910':('封神演义','许仲琳'),'23818':('镜花缘','李汝珍')}
poems={'tang':('唐诗三百首','蘅塘退士 编','唐诗三百首'),'shi':('诗经','佚名','shijing'),'lun':('论语','孔子及其弟子','lunyu')}
catalog={}
def add(i,t,a,lang,src,extra=''):
 catalog[i]=dict(id=i,title=t,author=a or '佚名',lang=lang,source=src,key=simple(t+a+extra).casefold())
for i,(t,a,f) in poems.items():
 items=json.loads((D/(f+'.json')).read_text())
 add(i,t,a,'zh','中文诗词库',' '.join(x.get('title','')+x.get('author','')+x.get('chapter','') for x in items))
with gzip.open(D/'catalog.gz','rt') as f:
 for i,t,a,l in json.load(f):
  title,author=featured.get(i,(simple(t),a))
  add(i,title,author,l,'古登堡计划',t+a)
order=list(dict.fromkeys([*featured,*poems,*sorted(catalog,key=lambda i:catalog[i]['lang']!='zh')]))
def cached(i):return i in poems or (B/(i+'.txt')).is_file()
def meta(i):return {**{k:v for k,v in catalog[i].items() if k!='key'},'cached':cached(i)}
def valid(s):return bool(re.search(r'\*\*\*\s*END OF (?:THE |THIS )?PROJECT GUTENBERG',s,re.I))
def book(i):
 if i in poems:
  rows=json.loads((D/(poems[i][2]+'.json')).read_text())
  return '\n\n'.join('§ '+(x.get('title') or x['chapter'])+'  '+x.get('author','')+'\n\n'+'\n\n'.join(x.get('paragraphs') or x['content']) for x in rows)
 path=B/(i+'.txt')
 if path.exists():
  s=path.read_text()
  if valid(s):return s
 for url in [f'https://www.gutenberg.org/cache/epub/{i}/pg{i}.txt',f'https://www.gutenberg.org/files/{i}/{i}-0.txt']:
  p=subprocess.run(['curl','-fsSL','--max-time','50','--max-filesize','30000000',url],capture_output=True)
  s=p.stdout.decode('utf-8-sig',errors='replace').replace('\r','')
  if not p.returncode and valid(s):
   tmp=path.with_suffix('.'+str(threading.get_ident()))
   tmp.write_text(s);tmp.replace(path)
   return s
 raise ValueError('未取得完整的 UTF-8 正文，请稍后再试或打开原站。')
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args):super().__init__(*args,directory=str(web_root()))
 def end_headers(self):
  self.send_header('Cache-Control','no-store')
  super().end_headers()
 def list_directory(self,path):
  return self.send_error(403)
 def do_GET(self):
  u=urlsplit(self.path)
  if not u.path.startswith('/api/'):return super().do_GET()
  q=parse_qs(u.query);get=lambda k:q.get(k,[''])[0]
  i=get('id')
  if u.path=='/api/shuqi':
   import shuqi
   return shuqi.handle(self,i,get)
  if u.path=='/api/search':
   key=simple(get('q').strip()).casefold()
   ids=[j for j in order if key in catalog[j]['key'] and (not get('src') or catalog[j]['source']==get('src')) and (not get('offline') or cached(j))]
   start=int(get('start')) if get('start').isdigit() else 0
   return self.reply(dict(books=[meta(j) for j in ids[start:start+48]],count=len(ids),total=len(catalog)))
  if i not in catalog:return self.send_error(404)
  if u.path=='/api/book':
   try:
    s=book(i)
    if i not in poems:
     s=re.split(r'\*\*\*\s*START OF .*?\*\*\*',s,1,flags=re.I)[-1]
     s=re.split(r'\*\*\*\s*END OF .*?PROJECT GUTENBERG',s,1,flags=re.I)[0]
     s=re.sub(r'^(?:\s*(?:Language:|Produced by)[^\n]*\n)+','',s)
    return self.reply(dict(text=s if get('original') else simple(s),book=meta(i)))
   except (ValueError,OSError) as e:return self.reply(dict(error=str(e)),502)
  return self.send_error(404)
 def reply(self,obj,status=200):
  data=json.dumps(obj,ensure_ascii=False).encode()
  self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
if __name__=='__main__':
 port=int(os.environ.get('WX_PORT','18763'))
 url=f'http://127.0.0.1:{port}/'
 try:server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
 except OSError:
  import urllib.request
  if '薇信' not in urllib.request.urlopen(url,timeout=2).read().decode():raise
  if '--quiet' not in sys.argv:webbrowser.open(url)
  sys.exit()
 print(url,flush=True)
 if '--quiet' not in sys.argv:webbrowser.open(url)
 server.serve_forever()
