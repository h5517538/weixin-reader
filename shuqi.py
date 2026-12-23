"""Search Shuqi and read a selected public chapter in an isolated browser."""
import json, os, re, shutil, subprocess, threading, time
from pathlib import Path

ROOT=Path(os.environ.get('WX_RESOURCES',Path(__file__).resolve().parent))
CACHE=Path(os.environ.get('WX_DATA',ROOT/'data'))/'shuqi'
RUNTIME=ROOT/'runtime'
SLOTS=threading.BoundedSemaphore(3)
LOCKS=[threading.Lock() for _ in range(19)]
SEARCH={}

def browser(*args):
    env=os.environ.copy()
    env['NODE_PATH']=str(RUNTIME/'node_modules')
    node=str(RUNTIME/'node') if (RUNTIME/'node').exists() else shutil.which('node') or 'node'
    with SLOTS:
        result=subprocess.run([node,str(ROOT/'shuqi.cjs'),*args],env=env,
                              timeout=55,capture_output=True,text=True)
    if result.returncode:
        raise ValueError('书旗暂时无法返回结果，请重试或打开书旗原站。')
    return json.loads(result.stdout)

def lookup(query,title,author,resolve):
    if not query or len(query)>200 or len(title)>500 or len(author)>200 or '\0' in query+title+author:
        raise ValueError('请输入有效的书名或作者。')
    key=(query,title,author) if resolve else (query,)
    hit=SEARCH.get(key)
    if hit and time.monotonic()-hit[0]<600:
        return hit[1]
    data=browser('resolve',query,title,author) if resolve else browser('search',query)
    if len(SEARCH)>=128:SEARCH.pop(next(iter(SEARCH)),None)
    SEARCH[key]=(time.monotonic(),data)
    return data

def read_item(book,key):
    folder=CACHE/book
    folder.mkdir(parents=True,exist_ok=True)
    path=folder/(key+'.json')
    if path.is_file() and (key!='catalog' or time.time()-path.stat().st_mtime<21600):
        return json.loads(path.read_text())
    try:
        data=browser(key,book)
        if key!='catalog':
            expected=json.loads((folder/'catalog.json').read_text())['titles'][int(key)]
            if ''.join(data['name'].split())!=''.join(expected.split()):
                raise ValueError('目录有更新，请刷新书旗目录。')
        elif path.exists():
            for i,name in enumerate(json.loads(path.read_text())['titles']):
                if i>=len(data['titles']) or name!=data['titles'][i]:
                    old=folder/f'{i}.json'
                    if old.exists():old.rename(folder/f'{i}-{time.time_ns()}.bak')
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(data,ensure_ascii=False))
        tmp.replace(path)
        return data
    except (OSError,ValueError,subprocess.TimeoutExpired):
        if key=='catalog' and path.exists():return json.loads(path.read_text())
        raise

def handle(handler,key,get):
    if handler.headers.get('Host') not in (f'127.0.0.1:{handler.server.server_port}',f'localhost:{handler.server.server_port}') or handler.headers.get('X-Songjian')!='reader':
        return handler.send_error(403)
    try:
        if key in ('search','resolve'):
            return handler.reply(lookup(get('q').strip(),get('title'),get('author'),key=='resolve'))
        book=get('book') or '8954616'
        if not re.fullmatch('[0-9]{1,14}',book):return handler.send_error(400)
        with LOCKS[int(book)%len(LOCKS)]:
            data=read_item(book,'catalog')
            if key=='catalog':
                data['cached']={p.stem:json.loads(p.read_text()) for p in (CACHE/book).glob('*.json') if p.stem.isdigit()}
            elif re.fullmatch('[0-9]{1,5}',key) and int(key)<len(data['titles']):
                data=read_item(book,str(int(key)))
            else:return handler.send_error(400)
        return handler.reply(data)
    except (BrokenPipeError,ConnectionResetError):
        return
    except (ValueError,IndexError,OSError,subprocess.TimeoutExpired) as exc:
        return handler.reply({'error':str(exc) if type(exc) is ValueError else '书旗加载失败，请稍后重试。'},502)
