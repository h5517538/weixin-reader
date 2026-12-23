const $=s=>document.querySelector(s),dlg=$('dialog'),thread=$('#thread'),desktop=navigator.userAgent.includes('SongjianDesktop/')
const get=(k,d)=>JSON.parse(localStorage.getItem(k)??JSON.stringify(d)),set=(k,v)=>localStorage.setItem(k,JSON.stringify(v))
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
 chat:'M21 11a9 8 0 1 1-18 0 9 8 0 0 1 18 0M6 17l-1 4 5-2',
 books:'M3 4h5v16H3zM9 4h4v16H9zM14 5l4-1 4 15-4 1z',
 bookmark:'M5 4q0-1 1-1h12q1 0 1 1v17l-7-5-7 5z',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
 folder:'M2 6q0-1 1-1h6l2 2h10q1 0 1 1v11H2zM2 10h20',
 settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 plus:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M7 12h10M12 7v10',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 history:'M14 18H9l-5 3 1-5A8 8 0 0 1 3 10a9 8 0 0 1 18 0M7 10h.4m3.6 0h.4m3.6 0h.4M20 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M19 19l3 3',
 more:'M4 12h.5M11.75 12h.5M19.5 12h.5',list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
 font:'M2 19L8 4l6 15M4.5 13h7M21 19v-8m0 4a3 4 0 1 1-6 0 3 4 0 1 1 6 0',close:'M5 5l14 14M5 19L19 5'}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='more'?3:1.6)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML=icon(e.dataset.icon);if(e.title)e.setAttribute('aria-label',e.title)})
let shelf=get('shelf',{}),files=get('files',{}),progress=get('progress',{}),marks=get('chatMarks',{}),prefs=get('chatPrefs',{size:17}),current=null,parts=[],idx=0,loadID=0,searchID=0,toastID,saveID,results=[],scope='',scrollReady=false
const star={id:'star',title:'星痕之门',author:'伪戒',source:'书旗小说',url:'https://fanqienovel.com/reader/7345812905738112024'}
const webBooks=()=>[star,...get('onlineBooks',[]).map(b=>({...b,id:'web-'+b.url,author:new URL(b.url).hostname,source:'网站'}))]
function link(url,name,id=''){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return '';return '<a target="_blank" rel="noreferrer" id="'+id+'" href="'+esc(u.href)+'">'+esc(name)+'</a>'}catch{return ''}}
const custom=get('chatCovers',{})
const portraits={star:0,'23962':5,'23863':3,'23950':4,'24264':2,'25192':6,'27166':7,'51828':10,tang:8,shi:11,lun:12,'24032':9,'11':15,'23910':14,'23818':13}
function avatar(b){
 const k=String(b.id)
 if(custom[k])return '<span class="avatar"><img alt="" src="'+esc(custom[k])+'"></span>'
 const slot=portraits[k]??Array.from(b.sq||b.lookup?b.title+'|'+b.author:k).reduce((v,c)=>(v*31+c.codePointAt(0))%16,0)
 return '<span class="avatar portrait" aria-hidden="true" style="--x:'+((slot%4)*100/3)+'%;--y:'+(Math.floor(slot/4)*100/3)+'%"></span>'
}
if(desktop)document.body.classList.add('mac')
function toast(t){clearTimeout(toastID);$('#toast').textContent=t;$('#toast').hidden=false;toastID=setTimeout(()=>$('#toast').hidden=true,2400)}
function modal(t,html){dlg.innerHTML='<div class="line modalHead"><b>'+esc(t)+'</b><button aria-label="关闭" onclick="dlg.close()">'+icon('close')+'</button></div>'+html;if(!dlg.open)dlg.showModal()}
dlg.addEventListener('click',e=>{if(e.target===dlg){let r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}})
function clock(t){if(!t)return '';let d=new Date(t);return d.toDateString()===new Date().toDateString()?d.toTimeString().slice(0,5):(d.getMonth()+1)+'/'+d.getDate()}
const bookMenu=document.createElement('div')
bookMenu.id='bookMenu'
bookMenu.hidden=true
bookMenu.setAttribute('role','menu')
bookMenu.innerHTML='<button role="menuitem">删除图书</button>'
document.body.append(bookMenu)
function closeBookMenu(){bookMenu.hidden=true;bookMenu.querySelector('button').onclick=null}
function openBookMenu(e,book){
 e.preventDefault()
 const rect=e.currentTarget.getBoundingClientRect()
 bookMenu.hidden=false
 bookMenu.style.left=Math.max(6,Math.min(e.clientX||rect.right,innerWidth-bookMenu.offsetWidth-6))+'px'
 bookMenu.style.top=Math.max(6,Math.min(e.clientY||rect.top,innerHeight-bookMenu.offsetHeight-6))+'px'
 const button=bookMenu.querySelector('button')
 button.onclick=()=>{closeBookMenu();removeBook(book)}
 button.focus({preventScroll:true})
}
document.addEventListener('pointerdown',e=>{if(!bookMenu.contains(e.target))closeBookMenu()},true)
document.addEventListener('keydown',e=>{if(!bookMenu.hidden&&e.key==='Escape'){e.stopPropagation();closeBookMenu()}},true)
window.addEventListener('blur',closeBookMenu)
window.addEventListener('resize',closeBookMenu)
$('#list').addEventListener('scroll',closeBookMenu)
function removeBook(book){
 if(!shelf[book.id])return
 const selected=current?.id===book.id
 if(selected){save();scrollReady=false;$('#drawer').hidden=true}
 const oldIndex=order.indexOf(String(book.id))
 order=order.filter(k=>k!==String(book.id))
 set('shelfOrder',order)
 delete shelf[book.id];set('shelf',shelf)
 if(selected){
  const next=shelf[order[Math.min(oldIndex,order.length-1)]]
  openBook(next)
 }else contacts()
 const notice=$('#toast')
 clearTimeout(toastID)
 notice.textContent='已从书架移除《'+book.title+'》'
 const undo=document.createElement('button')
 undo.textContent='撤销'
 undo.onclick=()=>{
  notice.hidden=true
  if(!shelf[book.id]){order.splice(Math.max(0,oldIndex),0,String(book.id));set('shelfOrder',order);shelf[book.id]=book;set('shelf',shelf)}
  if(selected||!current)openBook(book);else contacts()
 }
 notice.append(undo);notice.hidden=false
 toastID=setTimeout(()=>notice.hidden=true,5500)
}
const list=$('#list')
let order=get('shelfOrder',[]),moving=null
function contacts(){
 if(moving)return
 const top=list.scrollTop
 const known=new Set(order)
 const added=Object.values(shelf).filter(b=>!known.has(String(b.id)))
 added.sort((a,b)=>(progress[b.id]?.time||b.added||0)-(progress[a.id]?.time||a.added||0))
 const next=[...added.map(b=>String(b.id)),...order.filter(k=>Object.hasOwn(shelf,k))]
 if(next.join('\n')!==order.join('\n'))set('shelfOrder',next)
 order=next
 const books=order.map(k=>shelf[k])
 $('#list').innerHTML=books.map((b,i)=>{let p=progress[b.id];return '<button class="contact '+(current?.id===b.id?'selected':'')+'" data-n="'+i+'">'+avatar(b)+'<span class="info"><span class="line"><b>'+esc(b.title)+'</b><time>'+clock(p?.time||b.added)+'</time></span><small>'+esc(p?.name||(b.url?'[在线] ':'')+b.author)+'</small></span></button>'}).join('')||'<div class="empty">搜索小说，加入书架</div>'
 list.scrollTop=top
 list.querySelectorAll('.contact').forEach(row=>{
  const book=books[row.dataset.n]
  row.title=book.title+' · 拖动调整位置'
  row.draggable=true
  row.oncontextmenu=e=>openBookMenu(e,book)
  row.onclick=()=>{if(!moving&&current?.id!==book.id)openBook(book);else document.body.classList.add('opened')}
 })
}
function clearDrop(){
 list.querySelector('.dropBefore,.dropAfter')?.classList.remove('dropBefore','dropAfter')
}
list.ondragstart=e=>{
 const row=e.target.closest('.contact')
 if(!row||e.target.closest('img')){e.preventDefault();return}
 moving=row
 e.dataTransfer.effectAllowed='move'
 e.dataTransfer.setData('text/plain',row.title)
 row.classList.add('moving')
}
function dropIndex(e){
 const row=e.target.closest('.contact')
 if(!row)return order.length
 const rect=row.getBoundingClientRect()
 return Number(row.dataset.n)+(e.clientY>rect.top+rect.height/2?1:0)
}
list.ondragover=e=>{
 if(!moving)return
 e.preventDefault()
 e.dataTransfer.dropEffect='move'
 clearDrop()
 const i=dropIndex(e)
 const row=list.children[i]||list.lastElementChild
 row.classList.add(i===order.length?'dropAfter':'dropBefore')
}
list.ondragleave=e=>{if(!list.contains(e.relatedTarget))clearDrop()}
function finishMove(){
 if(!moving)return
 moving=null
 contacts()
}
list.ondragend=finishMove
list.ondrop=e=>{
 if(!moving)return
 e.preventDefault()
 const from=Number(moving.dataset.n),to=dropIndex(e)
 const [key]=order.splice(from,1)
 order.splice(to>from?to-1:to,0,key)
 set('shelfOrder',order)
 finishMove()
}
function save(){
 clearTimeout(saveID)
 if(!scrollReady||!current||!parts.length)return
 const block=$('#activeMessage')?.closest('.chapterBlock')
 if(!block)return
 const offset=thread.getBoundingClientRect().top-block.getBoundingClientRect().top
 const pos=Math.max(0,Math.min(1,offset/Math.max(1,block.offsetHeight)))
 progress[current.id]={name:parts[idx].name,index:idx,pos,unit:'chapter',time:Date.now()}
 set('progress',progress)
}
thread.onscroll=()=>{trackChapter();clearTimeout(saveID);saveID=setTimeout(save,150)}
window.addEventListener('pagehide',()=>{save();set('shelfScroll',list.scrollTop)})
function rememberChapter(info){
 set('lastOnline',info)
 if(current?.id==='star'&&info.title.includes('星痕之门'))set('starLast',info)
}
function website(b){
 const last=get('starLast',get('lastOnline',null))
 let links=link(b.url,b.id==='star'?'番茄第一章':'打开原站','star')
 if(b.id==='star'){
  links=link('https://t.shuqi.com/catalog/8954616/','书旗目录','shuqi')+link('https://t.shuqi.com/reader/8954616?forceChapterIndex=0&forceChapterId=2063828','书旗第一章')+links
  if(last?.title.includes('星痕之门'))links=link(last.url,'继续阅读')+links
  links+=link('https://fanqienovel.com/page/7345415053828426777','番茄目录')+link('https://wenxue.iqiyi.com/book/reader-1qg9r0e6g0h-12fphoskekv.html','爱奇艺试读')
 }
 thread.innerHTML='<div class="stamp">在线阅读</div><div class="incoming">'+avatar(b)+'<div class="bubble"><h2>'+esc(b.title)+'</h2><p>'+esc(b.author)+' · '+esc(b.id==='star'?star.source:b.source)+'</p><p>'+(desktop?'在薇信窗口中打开原站。':'网页版将在新标签页打开原站。')+'此书仅保存链接，暂无本地章节消息。</p><div class="actions">'+links+'</div></div></div>'
}
function empty(){
 current=null;parts=[];loadID++;scrollReady=false;contacts();$('#title').textContent='薇信';$('#subtitle').textContent='';thread.innerHTML='<div class="empty">书架还是空的<br><button class="green" onclick="searchBooks()">查找小说</button></div>';$('#composer').hidden=true;$('#history').disabled=$('#more').disabled=true
}
async function openBook(b,target){
 if(!b)return empty()
 save();scrollReady=false;let id=++loadID
 current=b;parts=[];set('chatLast',b.id);$('#drawer').hidden=true;$('#composer').hidden=true;$('#history').disabled=true;$('#more').disabled=false
 $('#title').textContent=b.title;$('#subtitle').textContent=b.author;$('#message').value='';document.body.classList.add('opened');contacts()
 if(fromShuqi())return openShuqi(id,target)
 if(b.url){website(b);return}
 thread.innerHTML='<div class="empty loading" role="status">'+(b.cached?'正在整理章节…':'正在下载并校验正文…')+'</div>'
 try{
  let text
  if(files[b.id])text=await fileDB('get',b.id)
  else{
   let r=await fetch('/api/book?id='+encodeURIComponent(b.id)+(prefs.original?'&original=1':'')),data=await r.json()
   if(data.error)throw Error(data.error)
   text=data.text
  }
  if(id!==loadID)return
  if(!text?.trim())throw Error('没有可显示的正文')
  parts=split(text,b)
  b.cached=true;set('shelf',shelf)
  $('#composer').hidden=false;$('#history').disabled=false
  let p=progress[b.id];show(Math.min(target??p?.index??0,parts.length-1),target===undefined?p?.pos||0:0)
 }catch(e){if(id===loadID)thread.innerHTML='<div class="empty">'+esc(e.message)+'<br><button onclick="openBook(current)">重试</button> '+(/^\d+$/.test(b.id)?link('https://www.gutenberg.org/ebooks/'+b.id,'原站 ↗'):'')+'</div>'}
}
function paragraphs(c){
 let s=c.body.join('\n')
 if(current.lang==='zh'&&/^\d+$/.test(current.id))s=s.replace(/([^。！？：”」．…])\n(?=[^“「])/g,'$1')
 return s.split('\n')
}
function highlight(s,q){if(!q)return esc(s);let n=s.toLowerCase().indexOf(q.toLowerCase());return n<0?esc(s):esc(s.slice(0,n))+'<mark>'+esc(s.slice(n,n+q.length))+'</mark>'+esc(s.slice(n+q.length))}
function chapterHTML(i,q='',request=''){
 const c=parts[i]
 return '<div class="chapterBlock" data-chapter="'+i+'"><div class="stamp">'+esc(current.source)+'　·　第 '+(i+1)+' / '+parts.length+' 条</div>'+
  (request?'<div class="mine">'+esc(request)+'</div>':'')+
  '<div class="incoming">'+avatar(current)+'<div class="bubble"><h2>'+highlight(c.name,q)+'</h2>'+
  paragraphs(c).map(s=>'<p>'+highlight(s,q)+'</p>').join('')+'</div></div></div>'
}
function syncControls(i){
 idx=i
 thread.querySelector('#activeMessage')?.removeAttribute('id')
 thread.querySelector('[data-chapter="'+i+'"] .incoming').id='activeMessage'
 $('#counter').textContent=(i+1)+' / '+parts.length
 $('#prev').disabled=!i;$('#next').disabled=i===parts.length-1
 sendState();favState()
}
function setTail(i){
 const tail=$('#chapterTail')
 tail.dataset.next=String(i+1)
 tail.innerHTML=i+1===parts.length?'已读到最后一章':'本章完　·　<button>next →</button>'
 if(tail.firstElementChild)tail.firstElementChild.onclick=()=>show(i+1,0,'','next')
}
function trackChapter(){
 if(!scrollReady||!parts.length)return
 const area=thread.getBoundingClientRect()
 const blocks=thread.querySelectorAll('.chapterBlock')
 let visible=blocks[0]
 for(const block of blocks){
  if(block.getBoundingClientRect().top>area.top+area.height*.28)break
  visible=block
 }
 if(visible&&+visible.dataset.chapter!==idx){
  syncControls(+visible.dataset.chapter);save();contacts()
 }
 const tail=$('#chapterTail')
 if(!tail||tail.dataset.busy||tail.dataset.failed)return
 const last=tail.previousElementSibling
 const bubble=last.querySelector('.bubble').getBoundingClientRect()
 if(bubble.bottom-area.bottom<=bubble.height*.2&&bubble.top<area.bottom)appendNext(tail)
}
async function appendNext(tail){
 const i=+tail.dataset.next
 if(i>=parts.length||tail.dataset.busy||!tail.isConnected)return
 const list=parts,ticket=loadID
 tail.dataset.busy='1'
 const valid=()=>tail.isConnected&&ticket===loadID&&list===parts&&scrollReady
 try{
  if(list[i].remote){
   tail.textContent='正在加载下一章…'
   await readShuqiPart(list,i)
  }
  if(!valid())return
  tail.insertAdjacentHTML('beforebegin',chapterHTML(i))
  delete tail.dataset.failed
  setTail(i)
  // A short chapter may fit entirely within the viewport. Fill only the visible space.
  if(thread.scrollHeight<=thread.clientHeight+1)requestAnimationFrame(trackChapter)
  const blocks=thread.querySelectorAll('.chapterBlock')
  if(blocks.length>10&&+blocks[1].dataset.chapter<idx&&blocks[0].getBoundingClientRect().bottom<thread.getBoundingClientRect().top){
   const before=blocks[1].getBoundingClientRect().top
   const previous=blocks[0].dataset.chapter
   blocks[0].remove()
   if(!$('#older'))thread.insertAdjacentHTML('afterbegin','<div id="older"></div>')
   $('#older').innerHTML='<div class="stamp"><button onclick="older('+previous+')">↑ 查看上一条消息</button></div>'
   thread.scrollTop+=blocks[1].getBoundingClientRect().top-before
  }
 }catch(error){
  if(!valid())return
  tail.dataset.failed='1'
  tail.innerHTML='加载失败　<button>重试</button>'
  tail.title=error.message
  tail.firstElementChild.onclick=()=>appendNext(tail)
 }finally{delete tail.dataset.busy}
}
function show(i,pos=0,q='',request=''){
 if(i<0||i>=parts.length)return
 if(parts[i].remote)return loadShuqi(i,pos,q,request)
 pendingChapter++;$('#composer').hidden=false
 scrollReady=false;$('#drawer').hidden=true
 thread.innerHTML=(i?'<div id="older"><div class="stamp"><button onclick="older('+(i-1)+')">↑ 查看上一条消息</button></div></div>':'')+
  chapterHTML(i,q,request)+'<div class="stamp" id="chapterTail"></div>'
 setTail(i)
 $('#message').value='';syncControls(i)
 const block=thread.querySelector('.chapterBlock')
 const restore=pos&&progress[current.id]?.unit==='chapter'
 const target=restore?block.getBoundingClientRect().top-thread.getBoundingClientRect().top+thread.scrollTop+pos*block.offsetHeight:pos*Math.max(0,thread.scrollHeight-thread.clientHeight)
 thread.scrollTop=target
 scrollReady=true
 if(restore&&target>thread.scrollTop+1&&i+1<parts.length){
  const start=thread.scrollTop
  appendNext($('#chapterTail')).then(()=>{
   if(block.isConnected&&Math.abs(thread.scrollTop-start)<2)thread.scrollTop=target
  })
 }
 const hit=thread.querySelector('mark');if(hit)hit.scrollIntoView({block:'center'})
 save();contacts()
 requestAnimationFrame(trackChapter)
 return true
}
function older(n){
 if(parts[n].remote)return loadShuqi(n,0,'','',true)
 const area=$('#older')
 if(!area)return
 const old=thread.scrollHeight
 area.innerHTML=n?'<div class="stamp"><button onclick="older('+(n-1)+')">↑ 查看上一条消息</button></div>':'<div class="stamp">已到第一章</div>'
 area.insertAdjacentHTML('afterend',chapterHTML(n))
 thread.scrollTop=Math.max(0,thread.scrollHeight-old-220)
}
function step(n){show(idx+n,0,'',n>0?'next':'上一章')}
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1)
function sendState(){let s=$('#message').value.trim();$('#sendBtn').disabled=!s&&idx===parts.length-1}
$('#message').oninput=sendState
function chapterNumber(title){
 const match=title.match(/^第\s*([0-9零〇○一二两三四五六七八九十百千]+)\s*[章回]/)
 if(!match)return -1
 const n=match[1].replace(/[〇○]/g,'零').replace(/两/g,'二')
 if(/^\d+$/.test(n))return Number(n)
 let total=0,part=0
 for(const ch of n){
  const unit={十:10,百:100,千:1000}[ch]
  if(unit){total+=(part||1)*unit;part=0}
  else part=part*10+'零一二三四五六七八九'.indexOf(ch)
 }
 return total+part
}
function promoteBook(book){
 const key=String(book.id)
 order=[key,...order.filter(id=>id!==key)]
 set('shelfOrder',order)
 contacts()
 list.scrollTop=0
 set('shelfScroll',0)
}
$('#send').onsubmit=async e=>{
 e.preventDefault()
 if(!current||!parts.length||$('#composer').hidden)return
 const book=current, ticket=loadID, s=$('#message').value.trim()
 if(s&&!/^\d+$/.test(s)){
  historyPanel(s)
  promoteBook(book)
  return
 }
 const dest=!s?idx+1:fromShuqi()?parts.findIndex(c=>chapterNumber(c.name)===Number(s)):+s-1
 if(dest<0||dest>=parts.length){
  if(s)toast('目录中未找到该章节')
  return
 }
 const sent=await show(dest,0,'',s?'第 '+s+' 章':'next')
 if(sent&&ticket===loadID&&current===book)promoteBook(book)
}
function historyPanel(q=''){
 if(!parts.length)return
 $('#filter').placeholder=fromShuqi()?'搜索全部章名或已读正文':'搜索章节或正文'
 $('#drawer').hidden=false;$('#filter').value=q;filterHistory();$('#filter').focus()
 if(!q)$('#matches .current')?.scrollIntoView({block:'center'})
}
function filterHistory(){
 let q=$('#filter').value.trim(),key=q.toLowerCase(),rows=[]
 parts.forEach((c,i)=>{
  let text=''
  if(q&&!c.name.toLowerCase().includes(key)&&(fromShuqi()||String(i+1)!==q)){
   let s=c.body.join(''),n=s.toLowerCase().indexOf(key);if(n<0)return
   text=s.slice(Math.max(0,n-16),n+q.length+28)
  }
  rows.push('<button data-i="'+i+'" class="match '+(idx===i?'current':'')+'"><small>第 '+(i+1)+' 条'+(idx===i?' · 当前':fromShuqi()&&!c.remote?' · 已缓存':'')+'</small><b>'+esc(c.name)+'</b>'+(text?'<small>'+esc(text)+'</small>':'')+'</button>')
 })
 $('#matches').innerHTML=rows.join('')||'<div class="empty">没有匹配的章节</div>';$('#matches').scrollTop=0
 $('#matches').querySelectorAll('button').forEach(b=>b.onclick=()=>show(+b.dataset.i,0,q))
}
$('#filter').oninput=filterHistory;$('#history').onclick=$('#toc').onclick=()=>historyPanel();$('#closeDrawer').onclick=()=>$('#drawer').hidden=true
function favState(){$('#fav').classList.toggle('active',!!marks[current.id+':'+idx])}
$('#fav').onclick=()=>{let k=current.id+':'+idx;if(marks[k])delete marks[k];else marks[k]={b:current,i:idx,name:parts[idx].name};set('chatMarks',marks);favState();toast(marks[k]?'已收藏本章':'已取消收藏')}
$('#marks').onclick=()=>{
 let a=Object.values(marks).reverse()
 modal('我的收藏','<div class="results">'+(a.map((v,i)=>'<button class="match" data-i="'+i+'"><small>'+esc(v.b.title)+'</small>'+esc(v.name)+'</button>').join('')||'<div class="empty">点击消息下方的书签，收藏当前章节</div>')+'</div>')
 dlg.querySelectorAll('.match').forEach(x=>x.onclick=()=>{let v=a[x.dataset.i];dlg.close();addBook(v.b,v.i)})
}
function addBook(b,target){
 const fresh=!order.includes(String(b.id))
 if(!shelf[b.id])shelf[b.id]={...b,added:Date.now()}
 set('shelf',shelf);openBook(shelf[b.id],target);if(fresh)list.scrollTop=0
}
const channels=['全部','书旗小说','古登堡计划','中文诗词库','本地 TXT','在线网站']
let findTimer,lookupTicket=0
function searchBooks(q='',channel='全部'){
 scope=channel
 modal('搜索小说','<form id="lookup" class="line"><label class="field">'+icon('search')+'<input aria-label="搜索书库" id="keyword" autocomplete="off" maxlength="200" placeholder="输入书名或作者" value="'+esc(q)+'"></label><button class="green">搜索</button></form><div class="tabs" id="channels"></div><div class="results" id="found"></div><div id="outside"></div>')
 $('#lookup').onsubmit=e=>{e.preventDefault();findBooks()}
 $('#keyword').oninput=e=>{clearTimeout(findTimer);searchID++;if(!e.isComposing)findTimer=setTimeout(()=>findBooks(),650)}
 $('#keyword').focus();findBooks()
}
function sqEntry(book,title,author){
 if(book==='8954616')return star
 return {id:'sq-'+book,sq:book,title,author,source:'书旗小说',url:'https://t.shuqi.com/book/'+book}
}
async function sqQuery(params){
 const resp=await fetch('/api/shuqi?'+new URLSearchParams(params),{headers:{'X-Songjian':'reader'}})
 if(!resp.headers.get('content-type')?.includes('application/json'))throw Error('请重新启动薇信服务。')
 const data=await resp.json()
 if(!resp.ok||data.error)throw Error(data.error||'书旗搜索失败，请重试。')
 return data
}
async function selectResult(b,btn){
 const ticket=++lookupTicket,search=searchID
 if(b.lookup){
  const old=btn.textContent;btn.disabled=true;btn.textContent='正在加入…'
  try{
   const data=await sqQuery({id:'resolve',q:b.lookup,title:b.title,author:b.author})
   if(!dlg.open||ticket!==lookupTicket||search!==searchID||!btn.isConnected)return
   b=sqEntry(data.book,b.title,b.author)
  }catch(e){btn.disabled=false;btn.textContent=old;btn.closest('.result').querySelector('.desc').textContent=e.message;return}
 }
 dlg.close();$('#query').value='';addBook(b)
}
function resultNode(b){
 let row=document.createElement('div');row.className='result'
 const saved=!!shelf[b.id]
 row.innerHTML=avatar(b)+'<div class="info"><b>'+esc(b.title)+'</b><small>'+esc(b.author||'佚名')+' · '+esc(b.source)+'</small><small class="desc">'+esc(b.desc||(b.sq||b.id==='star'?'按章阅读':b.url?'原站链接':b.cached?'已离线':'首次打开下载'))+'</small></div><button class="'+(saved?'':'green')+'">'+(saved?'打开会话':'加入书架')+'</button>'
 let btn=row.querySelector('button');btn.onclick=()=>selectResult(b,btn)
 return row
}
async function findBooks(){
 clearTimeout(findTimer)
 if(!$('#keyword')||!dlg.open)return
 const q=$('#keyword').value.trim(),id=++searchID,source=scope
 const valid=()=>id===searchID&&dlg.open&&$('#keyword')?.value.trim()===q
 $('#channels').innerHTML=channels.map((s,i)=>'<button class="'+(scope===s?'active':'')+'" data-i="'+i+'">'+s+'</button>').join('')
 $('#channels').querySelectorAll('button').forEach(b=>b.onclick=()=>{scope=channels[b.dataset.i];findBooks()})
 $('#outside').innerHTML='<div class="actions">'+link('https://t.shuqi.com/search?history=%2F','书旗官网 ↗')+(q?[['番茄','https://fanqienovel.com/search/'],['起点','https://www.qidian.com/search?kw='],['全网','https://www.bing.com/search?q=']].map(([name,url])=>link(url+encodeURIComponent(q),name+' ↗')).join(''):'')+'<button onclick="addURL()">＋ 添加网址</button></div>'
 $('#found').innerHTML='<div id="sqResults"></div><div id="localResults"></div>'
 $('#found').scrollTop=0
 const sq=$('#sqResults'),local=$('#localResults')
 const match=b=>(b.title+' '+b.author).toLowerCase().includes(q.toLowerCase())
 const saved=[star,...Object.values(shelf).filter(b=>b.sq)]
 const key=b=>b.title.trim()+'|'+b.author.trim()
 const known=new Map(saved.map(b=>[key(b),b]))
 if(source==='全部'||source==='书旗小说'){
  const status=document.createElement('div');status.className='sqStatus';sq.append(status)
  const seen=new Set()
  function append(b){if(!seen.has(key(b))){seen.add(key(b));sq.append(resultNode(b))}}
  saved.filter(match).forEach(append)
  status.textContent=q?'正在搜索书旗小说…':'输入书名或作者，搜索书旗小说'
  if(q)sqQuery({id:'search',q}).then(({books})=>{
   if(!valid())return
   for(let b of books){
    const book=known.get(key(b))||{...b,id:'lookup-'+key(b),source:'书旗小说',lookup:q}
    append(book)
   }
   status.textContent=seen.size?'书旗小说 · '+seen.size+' 本':'书旗没有匹配的书籍'
  }).catch(e=>{if(valid()){status.textContent=e.message;let retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>findBooks();status.append(retry)}})
 }
 const extras=[...webBooks().slice(1),...Object.values(files)].filter(b=>(source==='全部'||source===(b.url?'在线网站':'本地 TXT'))&&match(b))
 extras.forEach(b=>local.append(resultNode(b)))
 if(['在线网站','本地 TXT'].includes(source)&&!extras.length)local.innerHTML='<div class="empty">当前书源没有匹配的书籍</div>'
 if(['在线网站','本地 TXT','书旗小说'].includes(source))return
 const more=document.createElement('button')
 async function load(start){
  more.disabled=true;more.textContent='加载中…';local.append(more)
  try{
   let data=await (await fetch('/api/search?'+new URLSearchParams({q,src:source==='全部'?'':source,start}))).json()
   if(!valid())return
   more.remove()
   if(!start&&(data.count||source!=='全部')){let label=document.createElement('div');label.className='sqStatus';label.textContent=(source==='全部'?'本地书目':source)+' · '+data.count.toLocaleString()+' 本';local.append(label)}
   data.books.forEach(b=>local.append(resultNode(b)))
   if(data.count>start+48){more.textContent='加载更多';more.disabled=false;more.onclick=()=>load(start+48);local.append(more)}
  }catch{more.disabled=false;more.textContent='本地书库加载失败，点击重试';more.onclick=()=>load(start)}
 }
 load(0)
}
$('#search').onsubmit=e=>{e.preventDefault();searchBooks($('#query').value.trim())}
$('#query').maxLength=200
$('#query').oninput=e=>{clearTimeout(findTimer);if(!e.isComposing&&e.target.value.trim())findTimer=setTimeout(()=>{if(!dlg.open&&document.activeElement===$('#query'))searchBooks($('#query').value.trim())},750)}
$('#query').onkeydown=e=>{if(e.key==='Escape'){clearTimeout(findTimer);e.target.value=''}}
$('#library').onclick=()=>searchBooks();$('#sites').onclick=()=>searchBooks('','书旗小说')
$('#all').onclick=()=>{$('#drawer').hidden=true;$('#list').scrollTop=0;document.body.classList.remove('opened')}
$('#mobile').onclick=()=>document.body.classList.remove('opened')
function addURL(){
 let q=$('#keyword')?.value||''
 modal('添加在线小说','<p class="muted">粘贴书旗详情页、目录或阅读网址可按章阅读。其他网站保留原站链接。</p><form id="newSite"><label class="field"><input id="webTitle" placeholder="书名" required maxlength="100" value="'+esc(q)+'"></label><p></p><label class="field"><input type="url" required placeholder="https://…" id="url"></label><p id="warning"></p><button class="green">加入书架</button></form>')
 $('#url').oninput=e=>{
  const input=$('#webTitle')
  try{const u=new URL(e.target.value);input.required=!(u.hostname==='t.shuqi.com'&&/^\/(book|reader|catalog|cover)\/\d+/.test(u.pathname))}catch{input.required=true}
 }
 $('#newSite').onsubmit=e=>{e.preventDefault();try{
  let u=new URL($('#url').value);if(u.protocol!=='https:'||u.username||u.password)throw Error()
  const sqID=['t.shuqi.com','m.shuqi.com','www.shuqi.com'].includes(u.hostname)&&u.pathname.match(/^\/(?:book|cover|catalog|reader|v2\/query)\/(\d{1,14})(?:[./]|$)/)?.[1]
  if(sqID){dlg.close();addBook(sqEntry(sqID,$('#webTitle').value.trim()||'书旗小说','书旗小说'));return}
  let b={title:$('#webTitle').value.trim()||u.hostname,url:u.href},all=get('onlineBooks',[]).filter(x=>x.url!==u.href)
  set('onlineBooks',[b,...all]);dlg.close();addBook(webBooks()[1])
 }catch{$('#warning').textContent='请使用不含账号密码的 HTTPS 地址。'}}
}
$('#add').onclick=()=>modal('添加书籍','<button class="match" onclick="searchBooks()">搜索多渠道书库</button><button class="match" onclick="dlg.close();document.querySelector(\'#file\').click()">导入本地 TXT</button><button class="match" onclick="addURL()">添加在线小说网址</button>')
$('#import').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 let last
 for(let f of e.target.files)try{
  if(!/\.txt$/i.test(f.name)||f.size>30e6)throw Error('请选择 30 MB 以内的 TXT')
  let buf=await f.arrayBuffer(),s
  try{s=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{s=new TextDecoder('gb18030').decode(buf)}
  if(!s.trim())throw Error('文件为空')
  let b={id:crypto.randomUUID(),title:f.name.slice(0,-4),author:'本地导入',source:'本地 TXT',cached:true,added:Date.now()}
  await fileDB('put',b.id,s);files[b.id]=shelf[b.id]=last=b;set('files',files);set('shelf',shelf)
 }catch(err){toast(err.message)}
 e.target.value='';if(last)addBook(last)
}
$('#more').onclick=()=>{
 let b=current
 modal('书籍信息','<div class="result">'+avatar(b)+'<div class="info"><b>'+esc(b.title)+'</b><small>'+esc(b.author)+' · '+esc(b.id==='star'?star.source:b.source)+'</small></div></div><p class="muted">'+(fromShuqi()?'按需读取书旗章节，已缓存 '+parts.filter(c=>!c.remote).length+' 条。'+sourceLinks():b.url?'在线阅读，仅保存网站链接。':(parts.length?parts.length+' 条章节消息。':'')+(b.id==='24032'?'此版本存在缺回和重回。':b.id==='23863'?'七十回本，含楔子。':''))+'</p><div class="actions">'+(fromShuqi()?(parts[idx]?.url?link(parts[idx].url,'书旗本章'):''):b.url?link(b.url,'打开原站'):files[b.id]?'':link(/^\d+$/.test(b.id)?'https://www.gutenberg.org/ebooks/'+b.id:'https://github.com/chinese-poetry/chinese-poetry','来源网站'))+'<button id="coverButton">更换头像</button><input type="file" accept="image/png,image/jpeg,image/webp" id="coverFile" hidden><button id="drop">移出书架</button></div><small>移出后保留阅读进度和本地文件，可通过搜索重新加入。</small>')
 $('#coverButton').onclick=()=>$('#coverFile').click()
 $('#coverFile').onchange=async e=>{
  let f=e.target.files[0];if(!f)return
  const url=URL.createObjectURL(f)
  try{
   let im=new Image();im.src=url;await im.decode()
   let c=document.createElement('canvas');c.width=c.height=160
   let size=Math.min(im.width,im.height)
   c.getContext('2d').drawImage(im,(im.width-size)/2,(im.height-size)/2,size,size,0,0,160,160)
   custom[b.id]=c.toDataURL('image/jpeg',.86);set('chatCovers',custom);dlg.close();contacts()
   thread.querySelectorAll('.avatar').forEach(el=>el.outerHTML=avatar(b))
  }catch{dlg.close();toast('保存失败，请换一张较小的图片')}finally{URL.revokeObjectURL(url)}
 }
 $('#drop').onclick=()=>{dlg.close();removeBook(b)}
}
function applyPrefs(){
 document.body.style.setProperty('--size',prefs.size+'px')
 for(let k of ['wide','serif'])document.body.classList.toggle(k,!!prefs[k])
 set('chatPrefs',prefs)
}
$('#type').onclick=$('#settings').onclick=()=>{
 modal('阅读设置','<label class="setting">字号<input id="fontSize" type="range" min="13" max="30" value="'+prefs.size+'"><span id="px">'+prefs.size+' px</span></label>'+[['serif','宋体正文'],['wide','加宽消息气泡'],['original','显示书源原文（关闭自动转简体）']].map(([k,t])=>'<label class="setting">'+t+'<input type="checkbox" data-k="'+k+'" '+(prefs[k]?'checked':'')+'></label>').join('')+'<div class="actions"><a href="classic.html">切换到经典书库</a></div>')
 $('#fontSize').oninput=e=>{prefs.size=+e.target.value;$('#px').textContent=prefs.size+' px';applyPrefs()}
 dlg.querySelectorAll('[data-k]').forEach(x=>x.onchange=()=>{prefs[x.dataset.k]=x.checked;applyPrefs();if(x.dataset.k==='original'&&current&&!current.url)openBook(current)})
}
document.onkeydown=e=>{
 if(dlg.open)return
 if(e.key==='Escape'){$('#drawer').hidden=true;return}
 if(e.target.tagName==='INPUT'||!parts.length||$('#composer').hidden)return
 if(e.key==='ArrowLeft')step(-1)
 if(e.key==='ArrowRight')step(1)
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='f'){e.preventDefault();historyPanel()}
}
async function start(){
 applyPrefs()
 if(!get('chatReady',false)){
  const data=await (await fetch('/api/search?offline=1')).json()
  let initial=Object.keys(shelf).length?[]:data.books.filter(x=>['23962','24264','23950','25192','51828','23863','27166','tang','shi'].includes(x.id))
  for(let b of [...initial,...webBooks()])if(!shelf[b.id])shelf[b.id]=b
  set('shelf',shelf);set('chatReady',true)
 }
 if(shelf.star)shelf.star.source=star.source
 let first=(location.hash==='#shuqi'&&shelf.star)||shelf[get('chatLast','')]||(!Object.keys(progress).length&&shelf['23962'])||Object.values(shelf).sort((a,b)=>(progress[b.id]?.time||0)-(progress[a.id]?.time||0))[0]
 contacts();list.scrollTop=get('shelfScroll',0);await openBook(first)
 if(innerWidth<=620)document.body.classList.remove('opened')
}
start().catch(e=>{thread.textContent='无法打开书架，请重新启动薇信。';console.error(e)})

// Let AppKit handle the original mouse-down, before WebKit starts selecting text.
if(desktop && window.webkit?.messageHandlers?.dragArea){
 const header=$('main header'), drawer=$('#drawer'), historyButton=$('#history')
 const updateDragArea=()=>{
  const bounds=header.getBoundingClientRect()
  const right=Math.min(historyButton.getBoundingClientRect().left-4,
    drawer.hidden?bounds.right:drawer.getBoundingClientRect().left)
  window.webkit.messageHandlers.dragArea.postMessage(dlg.open?[0,0,0,0]:
    [bounds.left,bounds.top,Math.max(0,right-bounds.left),bounds.height])
 }
 const sizeWatcher=new ResizeObserver(updateDragArea)
 for(const element of [header,drawer,historyButton])sizeWatcher.observe(element)
 const stateWatcher=new MutationObserver(updateDragArea)
 for(const element of [dlg,drawer])stateWatcher.observe(element,{attributes:true,attributeFilter:['open','hidden']})
 window.addEventListener('pageshow',updateDragArea)
 updateDragArea()
}

// Keep the divider separate from the list scrollbar and the native window drag area.
{
 const divider=$('#splitter'),root=document.body,wide=matchMedia('(min-width:621px)')
 let layout=get('contactsLayout',{width:0,compact:false}),drag=null
 const limit=()=>Math.min(460,innerWidth-66-6-350)
 const clamp=w=>Math.min(limit(),Math.max(198,Math.round(w)))
 const width=()=>$('#contacts').getBoundingClientRect().width
 function apply(layout,ratio){
  root.classList.toggle('compact',wide.matches&&layout.compact)
  if(!wide.matches){root.style.removeProperty('--contactsWidth');return}
  const w=layout.compact?64:clamp(layout.width||Math.min(325,Math.max(218,innerWidth*.24)))
  root.style.setProperty('--contactsWidth',w+'px')
  divider.title=layout.compact?'点击展开通讯录，向右拖动调整宽度':'点击收起通讯录，左右拖动调整宽度'
  divider.setAttribute('aria-valuemin','64')
  divider.setAttribute('aria-valuemax',limit())
  divider.setAttribute('aria-valuenow',w)
  divider.setAttribute('aria-valuetext',layout.compact?'仅显示头像':w+' 像素')
  if(ratio!==undefined)thread.scrollTop=ratio*Math.max(0,thread.scrollHeight-thread.clientHeight)
 }
 const position=()=>thread.scrollTop/Math.max(1,thread.scrollHeight-thread.clientHeight)
 function commit(next,ratio=position()){
  layout=next;apply(layout,ratio);set('contactsLayout',layout)
 }
 function toggle(){commit({...layout,compact:!layout.compact})}
 divider.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  divider.setPointerCapture(e.pointerId)
  drag={x:e.clientX,w:width(),ratio:position(),id:e.pointerId}
 }
 divider.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x
  if(!drag.next&&Math.abs(dx)<4)return
  root.classList.add('resizing')
  const target=drag.w+dx
  drag.next=target<138&&!(layout.compact&&dx>0)?{...layout,compact:true}:{width:clamp(target),compact:false}
  apply(drag.next,drag.ratio)
 }
 divider.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {next,ratio}=drag;drag=null
  root.classList.remove('resizing')
  if(next)commit(next,ratio);else toggle()
 }
 divider.onlostpointercapture=divider.onpointercancel=()=>{
  if(drag){apply(layout,drag.ratio);drag=null;root.classList.remove('resizing')}
 }
 divider.onkeydown=e=>{
  if(!['Enter',' ','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.stopPropagation();e.preventDefault()
  if(e.key==='Enter'||e.key===' ')return toggle()
  if(e.key==='Home'||(e.key==='ArrowLeft'&&width()<=198))return commit({...layout,compact:true})
  commit({width:e.key==='End'?limit():clamp(width()+(e.key==='ArrowLeft'?-16:16)),compact:false})
 }
 $('#search .field').addEventListener('click',e=>{
  if(!root.classList.contains('compact'))return
  e.preventDefault();toggle();$('#query').focus()
 })
 $('#all').addEventListener('click',()=>{if(root.classList.contains('compact'))toggle()})
 window.addEventListener('resize',()=>apply(layout))
 apply(layout)
}
