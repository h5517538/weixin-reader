const desktop=navigator.userAgent.includes('SongjianDesktop/')
const starURL='https://fanqienovel.com/reader/7345812905738112024'
const webBooks=JSON.parse(localStorage.getItem('onlineBooks')||'[]')
function onlineLink(url,title,id=''){
 const u=new URL(url)
 if(u.protocol!=='https:'||u.username||u.password)return ''
 return '<a id="'+esc(id)+'" target="_blank" rel="noreferrer" href="'+esc(u.href)+'">'+esc(title)+(desktop?'':' ↗')+'</a>'
}
function rememberChapter(info){
 if(!desktop)return
 set('lastOnline',info)
 let section=$('#lastOnline')
 if(section)section.innerHTML=continueLink()
}
function continueLink(){
 const last=get('lastOnline',null)
 return last?'<div class="tools"><small>上次打开</small>'+onlineLink(last.url,last.title||'继续在线阅读')+'</div>':''
}
function starCard(){
 return '<section class="source star"><div><b>星痕之门</b><p>伪戒 · 在线阅读</p></div><div class="tools">'+onlineLink('https://t.shuqi.com/catalog/8954616/','书旗目录')+onlineLink(starURL,'番茄第一章','star')+onlineLink('https://fanqienovel.com/page/7345415053828426777','番茄目录')+onlineLink('https://wenxue.iqiyi.com/book/reader-1qg9r0e6g0h-12fphoskekv.html','爱奇艺试读')+ '</div></section><div id="lastOnline">'+continueLink()+'</div>'
}
function onlinePanel(){
 return '<div class="row"><h2>在线阅读</h2><button class="primary" onclick="addSite()">＋ 添加网址</button></div><p class="sub">'+(desktop?'网站在薇信窗口内打开。点击左上角「返回薇信」回到书架。':'当前是网页版，链接将在新标签页打开。使用同目录下的「薇信.app」可在窗口内阅读。')+' 正文、登录和付费由原站提供。</p>'+starCard()+webBooks.map((b,i)=>'<section class="source star"><div><b>'+esc(b.title)+'</b><p>'+esc(new URL(b.url).hostname)+'</p></div><div class="tools">'+onlineLink(b.url,'打开网页')+'<button onclick="removeSite('+i+')">移除</button></div></section>').join('')
}
function addSite(){
 popup('添加阅读网址','<div class="siteFields"><label>书名或网站名<input id="siteTitle" maxlength="90" placeholder="例如 星痕之门"></label><label>网页地址<input id="siteURL" type="url" placeholder="https://…"></label><small id="siteHint">请粘贴公开的 HTTPS 网址，避免包含个人凭证。</small><button class="primary" id="addURL">保存网址</button></div>')
 $('#addURL').onclick=()=>{
  try{
   const u=new URL($('#siteURL').value.trim())
   if(u.protocol!=='https:'||u.username||u.password)throw Error()
   webBooks.unshift({title:$('#siteTitle').value.trim()||u.hostname,url:u.href})
   set('onlineBooks',webBooks);dialog.close();render()
  }catch{$('#siteHint').textContent='请检查网址，需要以 https:// 开头。'}
 }
}
function removeSite(i){webBooks.splice(i,1);set('onlineBooks',webBooks);render()}
