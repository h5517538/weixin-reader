let pendingChapter=0
const fromShuqi=()=>current?.id==='star'||!!current?.sq
async function fetchShuqi(key){
 const response=await fetch('/api/shuqi?id='+key+'&book='+encodeURIComponent(current.sq||'8954616'),{headers:{'X-Songjian':'reader'}})
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('请重启薇信以更新本机服务。')
 const data=await response.json()
 if(data.error)throw Error(data.error)
 return data
}
function sourceLinks(){
 if(current.sq)return '<div class="actions">'+link('https://t.shuqi.com/catalog/'+current.sq+'/','书旗目录')+link(current.url,'书旗详情')+'</div>'
 return '<div class="actions">'+link('https://t.shuqi.com/catalog/8954616/','书旗目录','shuqi')+link('https://fanqienovel.com/reader/7345812905738112024','番茄第一章','star')+link('https://wenxue.iqiyi.com/book/reader-1qg9r0e6g0h-12fphoskekv.html','爱奇艺试读')+'</div>'
}
function shuqiFailure(error,i){
 thread.innerHTML='<div class="incoming">'+avatar(current)+'<div class="bubble"><h2>'+esc(parts[i]?.name||current.title)+'</h2><p>'+esc(error.message)+'</p><button class="green" id="retrySQ">重新加载</button>'+sourceLinks()+'</div></div>'
 $('#retrySQ').onclick=()=>openBook(current,i)
}
async function openShuqi(ticket,target){
 let p=progress[current.id]
 thread.innerHTML='<div class="empty loading" role="status">正在读取书旗目录…</div>'
 try{
  const data=await fetchShuqi('catalog')
  if(ticket!==loadID)return
  if(current.sq&&data.title&&current.title==='书旗小说'){
   current.title=data.title
   current.author=data.author||current.author
   $('#title').textContent=current.title;$('#subtitle').textContent=current.author
   shelf[current.id]=current;set('shelf',shelf);contacts()
  }
  parts=data.titles.map((name,i)=>data.cached[i]||{name,body:[],remote:true})
  let i=target??p?.index??0
  if(target===undefined&&p?.name&&parts[i]?.name!==p.name){
   const match=parts.findIndex(c=>c.name===p.name)
   if(match>=0)i=match
  }
  if(!parts[i])i=0
  $('#history').disabled=false
  show(i,target===undefined?p?.pos||0:0)
 }catch(error){if(ticket===loadID)shuqiFailure(error,target||0)}
}
const inFlight=new WeakMap()
function readShuqiPart(list,i){
 const item=list[i]
 if(!item.remote)return Promise.resolve(item)
 if(!inFlight.has(item)){
  inFlight.set(item,fetchShuqi(i).then(data=>{
   if(!data.body?.length||data.name.replace(/\s/g,'')!==item.name.replace(/\s/g,''))throw Error('本章与目录不一致，请重新加载。')
   list[i]=data
   return data
  }).finally(()=>inFlight.delete(item)))
 }
 return inFlight.get(item)
}
async function loadShuqi(i,pos,q,request,earlier=false){
 const ticket=loadID,n=++pendingChapter
 const list=parts
 if(!earlier){
  save();scrollReady=false;$('#drawer').hidden=true;$('#composer').hidden=true
  thread.innerHTML='<div class="stamp">书旗小说</div><div class="incoming">'+avatar(current)+'<div class="bubble"><h2>'+esc(parts[i].name)+'</h2>正在加载本章…</div></div>'
 }else toast('正在读取上一章…')
 try{
  await readShuqiPart(list,i)
  if(ticket!==loadID||list!==parts||n!==pendingChapter)return
  if(earlier)older(i)
  else return show(i,pos,q,request)
 }catch(e){
  if(ticket===loadID&&n===pendingChapter){if(earlier)toast(e.message);else shuqiFailure(e,i)}
 }
}
