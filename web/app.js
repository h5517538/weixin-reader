const $=s=>document.querySelector(s),out=$('#out'),dialog=$('dialog'),query=$('#query')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const get=(k,d)=>JSON.parse(localStorage.getItem(k)??JSON.stringify(d)),set=(k,v)=>localStorage.setItem(k,JSON.stringify(v))
let shelf=get('shelf',{}),local=get('files',{}),progress=get('progress',{}),settings=get('settings',{size:21,night:false,original:false}),page=0,term='',src='',offset=0,turn=0,results=[],active,chapters,index,previousY=0,timer
const tabs=['发现','我的书架','离线缓存','书源管理','在线阅读'],sources=['古登堡计划','中文诗词库','本地 TXT']
const db=new Promise((ok,fail)=>{let r=indexedDB.open('songjian',1);r.onupgradeneeded=()=>r.result.createObjectStore('books');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})
async function fileDB(op,id,s){let store=(await db).transaction('books','readwrite').objectStore('books');return new Promise((ok,fail)=>{let r=op==='put'?store.put(s,id):store[op](id);r.transaction.oncomplete=()=>ok(r.result);r.transaction.onabort=()=>fail(r.error)})}
function toast(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3300)}
function popup(title,body){dialog.innerHTML='<div class="row"><h2>'+esc(title)+'</h2><button onclick="dialog.close()">✕</button></div>'+body;dialog.showModal();dialog.scrollTop=0}
function go(p){page=p;term=src=query.value='';offset=0;window.scrollTo(0,0);render()}
$('#home').onclick=()=>go(0)
$('form').onsubmit=e=>{e.preventDefault();term=query.value.trim();page=0;offset=0;src='';render()}
$('#import').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 for(let f of e.target.files){try{
  if(!/\.txt$/i.test(f.name)||f.size>30e6)throw Error('请导入 30 MB 以内的 TXT')
  let buf=await f.arrayBuffer(),s
  try{s=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{s=new TextDecoder('gb18030').decode(buf)}
  if(!s.trim())throw Error('文件为空')
  let id=crypto.randomUUID(),b={id,title:f.name.slice(0,-4),author:'本地导入',source:sources[2],cached:true}
  await fileDB('put',id,s);local[id]=shelf[id]=b;set('files',local);set('shelf',shelf)
 }catch(err){toast(err.message)}}
 e.target.value='';go(1)
}
function external(q){
 let k=encodeURIComponent(q)
 return '<div class="tools"><small>'+(desktop?'在薇信搜索':'在新窗口搜索')+'</small>'+[['全网搜索','https://www.bing.com/search?q='+encodeURIComponent(q+' 小说')],['番茄小说','https://fanqienovel.com/search/'+k],['起点中文网','https://www.qidian.com/search?kw='+k]].map(([t,u])=>'<a target="_blank" rel="noreferrer" href="'+u+'">'+t+' ↗</a>').join('')+'</div>'
}
function choose(s){src=s;offset=0;render()}
async function render(){
 let stamp=++turn
 $('nav').innerHTML=tabs.map((s,i)=>'<button class="'+(i===page?'on':'')+'" onclick="go('+i+')">'+s+'</button>').join('')
 if(page===4){out.innerHTML=onlinePanel();return}
 let files=Object.values(local).filter(b=>b.title.toLowerCase().includes(term.toLowerCase())&&(!src||src===b.source))
 let data
 try{let r=await fetch('/api/search?'+new URLSearchParams({q:term,src,start:offset,offline:page===2?'1':''}));data=await r.json()}catch{out.innerHTML='<p class="empty">无法连接本机服务，请重新启动薇信。</p>';return}
 if(stamp!==turn)return
 $('#toast').hidden=true
 if(page===3){
 out.innerHTML='<div class="row"><h2>书源管理</h2></div>'+sources.map((s,i)=>'<div class="source"><b>'+s+'</b><p>'+['本机书目共 '+(data.total-3).toLocaleString()+' 条。首次打开时下载原站纯文本，校验成功后保存在本机。','内置《诗经》《论语》《唐诗三百首》，可按诗题或作者搜索文集。','已导入 '+files.length+' 本。正文和进度保存在当前浏览器，请保留原文件。'][i]+'</p><button class="primary" onclick="page=0;choose(sources['+i+'])">浏览书源</button></div>').join('')+'<p class="sub">「在线阅读」可保存网站链接。桌面版在薇信窗口内打开原站，网页版使用新标签页。</p>';return}
 let home=page===0&&!term&&!src
 let list=page===1?Object.values(shelf).filter(b=>!b.url).sort((a,b)=>(progress[b.id]?.time||0)-(progress[a.id]?.time||0)):[...(offset?[]:files),...data.books]
 results=offset?[...results,...list]:list
 let html=''
 if(home){
  let last=Object.values(shelf).filter(b=>!b.url&&progress[b.id]).sort((a,b)=>progress[b.id].time-progress[a.id].time)[0]
  let b=last||data.books[0]
  html='<div class="hero"><canvas></canvas><small>'+(last?'继续阅读':'今日荐读')+'</small><h1>'+esc(b.title.slice(0,16))+'</h1><p>'+esc(b.author)+'　·　'+esc(last?progress[b.id].name:'第一回　灵根育孕源流出　心性修持大道生')+'</p><button class="primary" id="resume">'+(last?'继续阅读':'开始阅读')+'　→</button></div>'
  window.resumeBook=b
 }
 if(term)html+=external(term)
 if(page===1||home||(term&&!src&&('星痕之门'.includes(term)||term.includes('星痕之门')||term==='伪戒')))html+=starCard()
 let total=page===1?list.length:data.count+files.length
 html+='<div class="row"><h2>'+ (home?'书库精选':term?'搜索结果':page===0?src:tabs[page])+'</h2><small>'+total.toLocaleString()+' 本</small></div>'
 if(page===0&&!home)html+='<div class="tools">'+['',...sources].map((s,i)=>'<button class="'+(src===s?'on':'')+'" onclick="choose(this.dataset.src)" data-src="'+s+'">'+(s||'全部书源')+'</button>').join('')+'</div>'
 html+='<div class="grid">'+results.map((b,i)=>'<button class="card" onclick="details('+i+')"><div class="cover"><canvas></canvas><strong class="'+(b.title.length>5?'long':'')+'">'+esc(b.title.slice(0,36))+'</strong><i>薇信</i></div><b>'+esc(b.title)+'</b><small>'+esc(b.author)+(b.cached?' · 离线':'')+'</small></button>').join('')+'</div>'
 if(!results.length&&!html.includes('id="star"'))html+='<div class="empty">'+(page===1?'打开一本本地书，或从右上角导入 TXT。':'当前书源没有匹配的书籍。')+'</div>'
 if(results.length<total)html+='<div class="row"><button onclick="offset+=48;render()">加载更多 ↓</button></div>'
 out.innerHTML=html
 if(home){landscape($('.hero canvas'),0,true);$('#resume').onclick=()=>read(resumeBook)}
 document.querySelectorAll('.cover canvas').forEach((el,i)=>landscape(el,i))
}
function details(i){
 let b=results[i],p=progress[b.id],url=/^\d+$/.test(b.id)?'https://www.gutenberg.org/ebooks/'+b.id:'https://github.com/chinese-poetry/chinese-poetry'
 let note={'24032':'此版本有缺回、重回和排版问题。','23863':'此版本为七十回本，含楔子。','25192':'此版本收录现存四卷。'}[b.id]||''
 popup(b.title,(note?'<p>'+note+'</p>':'')+'<p>'+esc(b.author)+' · '+b.source+'</p><p>'+(b.cached?'已保存在本机':'首次阅读将下载并缓存完整正文')+'</p>'+(p?'<p>上次读到 '+esc(p.name)+'</p>':'')+'<div class="tools"><button class="primary" id="open">'+(p?'继续阅读':'开始阅读')+'</button><button id="save">'+(shelf[b.id]?'移出书架':'加入书架')+'</button>'+(local[b.id]?'<button id="remove">删除本地书</button>':'<a target="_blank" rel="noreferrer" href="'+url+'">原站 ↗</a>')+'</div>')
 $('#open').onclick=()=>{dialog.close();read(b)}
 $('#save').onclick=()=>{if(shelf[b.id])delete shelf[b.id];else shelf[b.id]=b;set('shelf',shelf);dialog.close();render()}
 if($('#remove'))$('#remove').onclick=async()=>{if(!confirm('从浏览器删除这本书及其进度？'))return;await fileDB('delete',b.id);delete local[b.id];delete shelf[b.id];delete progress[b.id];set('files',local);set('shelf',shelf);set('progress',progress);dialog.close();render()}
}
function split(s,b){
 let re=/^(?:§ .+|第[０-９0-9一二三四五六七八九十百千零〇○两兩廿]+[章回卷节節篇部].{0,65}|卷[一二三四五六七八九十百]+|〈.{1,30}〉|楔子.{0,35}|(?:chapter|book)\s+[\divxlc]+\b.{0,60})$/i
 if(b.id==='24032')s=s.replace(/^(第.{1,5}回.{8,24}?)([话話]说|話說)/gm,'$1\n$2')
 let arr=[],part={name:'序言',body:[]}
 for(let raw of s.replace(/\r/g,'').split('\n')){
  let line=raw.trim()
  if(!line||/^-{6,}$/.test(line))continue
  if((re.test(line)&&!(b.id==='24264'&&/^第.+?回[中了]/.test(line))&&!(b.id==='27166'&&line.startsWith('第')))||(b.id==='27166'&&/^([头頭][发發]的故事|狂人日[记記]|孔乙己|[药藥]|明天|一件小事|[风風]波|故[乡鄉]|阿[QＱ]正[传傳]|端午[节節]|白光|兔和[猫貓]|[鸭鴨]的喜[剧劇]|社[戏戲])$/.test(line))){
   if(part.body.length)arr.push(part)
   part={name:line.replace(/^§ /,''),body:[]}
  }else part.body.push(line)
 }
 if(part.body.length||!arr.length)arr.push(part)
 if(arr.length===1){let body=arr[0].body.join('\n');arr=[];for(let i=0;i<body.length||i===0;i+=9000)arr.push({name:i?'第 '+(arr.length+1)+' 节':b.title,body:body.slice(i,i+9000).split('\n')})}
 return arr
}
async function read(b){
 let ticket=++turn
 try{
  let text
  if(local[b.id])text=await fileDB('get',b.id)
  else{
   if(!b.cached){toast('正在下载并校验正文…');clearTimeout(timer)}
   let r=await fetch('/api/book?id='+b.id+(settings.original?'&original=1':'')),data=await r.json()
   if(data.error)throw Error(data.error)
   text=data.text;b=data.book
  }
  if(ticket!==turn)return
  if(!text)throw Error('未找到正文')
  $('#toast').hidden=true
  if(!active)previousY=scrollY
  chapters=split(text,b);active=b;shelf[b.id]=b;set('shelf',shelf)
  document.body.classList.add('reading');$('#reader').hidden=false;$('.bar b').textContent=b.title
  theme();let p=progress[b.id];show(Math.min(p?.index||0,chapters.length-1),p?.pos||0)
 }catch(e){toast(e.message)}
}
function mark(){
 if(!active)return
 progress[active.id]={index,name:chapters[index].name,pos:scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight),time:Date.now()};set('progress',progress)
}
function show(i,pos=0){
 if(i<0||i>=chapters.length)return
 index=i;let c=chapters[i]
 let body=c.body.join('\n')
 if(/^\d+$/.test(active.id)&&active.lang==='zh')body=body.replace(/([^。！？：”」．…])\n(?=[^“「])/g,'$1')
 $('article').innerHTML='<h2>'+esc(c.name)+'</h2>'+body.split('\n').map(p=>'<p>'+esc(p)+'</p>').join('')
 $('footer').innerHTML='<button onclick="show(index-1)" '+(i?'':'disabled')+'>← 上一章</button><span>'+(i+1)+' / '+chapters.length+'</span><button onclick="show(index+1)" '+(i===chapters.length-1?'disabled':'')+'>next →</button>'
 scrollTo(0,pos*Math.max(0,document.documentElement.scrollHeight-innerHeight));mark()
}
window.addEventListener('scroll',mark);window.addEventListener('pagehide',mark)
$('#back').onclick=async()=>{mark();active=null;$('#reader').hidden=true;document.body.classList.remove('reading');let n=offset;offset=0;await render();while(offset<n){offset+=48;await render()}scrollTo(0,previousY)}
$('#toc').onclick=()=>{
 popup('目录 · '+chapters.length+' 章',chapters.map((c,i)=>'<button class="chapter '+(index===i?'primary':'')+'" onclick="dialog.close();show('+i+')">'+esc(c.name)+'</button>').join(''))
 $('dialog .primary').scrollIntoView({block:'center'})
}
function theme(){
 let s=$('#reader').style;s.setProperty('--size',settings.size+'px');s.setProperty('--ink',settings.night?'#d7d9cf':'#302f2a');s.setProperty('--paper',settings.night?'#1f2926':'#faf8f0');set('settings',settings)
}
function adjust(delta){let pos=progress[active.id].pos;settings.size=Math.min(36,Math.max(14,settings.size+delta));theme();show(index,pos);$('#size').textContent=settings.size}
$('#settings').onclick=()=>popup('阅读设置','<div class="tools"><button onclick="adjust(-1)">字号 −</button><span id="size">'+settings.size+'</span><button onclick="adjust(1)">字号 ＋</button><button onclick="settings.night=!settings.night;theme();dialog.close()">切换日间 / 夜间</button>'+(local[active.id]?'':'<button onclick="settings.original=!settings.original;theme();dialog.close();read(active)">'+(settings.original?'转为简体':'显示原文')+'</button>')+'</div>')
document.onkeydown=e=>{if(!active||dialog.open)return;if(e.key==='ArrowRight')show(index+1);if(e.key==='ArrowLeft')show(index-1);if(e.key==='Escape')$('#back').click()}
render()
