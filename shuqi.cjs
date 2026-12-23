// Read one requested chapter via the public reading page in an isolated browser.
const {chromium}=require('playwright-core')
const bookID=process.argv[3]||'8954616'
const catalog='https://t.shuqi.com/catalog/'+bookID+'/'
const arg=process.argv[2]
async function search(page){
 const [, , ,q,title,author]=process.argv
 await page.goto('https://t.shuqi.com/search?history=%2F',{waitUntil:'domcontentloaded'})
 const field=page.locator('input[type=search]:visible').first()
 await field.fill(q)
 await field.press('Enter')
 const items=page.locator('.search-list .search-item')
 await page.waitForFunction(()=>document.querySelector('.search-list .search-item .book-title')||/未找到|暂无搜索结果|没有搜到|没有找到/.test(document.body.innerText))
 const books=await items.evaluateAll(els=>els.map(el=>({
  title:el.querySelector('.book-title')?.innerText.trim()||'',
  author:el.querySelector('.book-author')?.innerText.trim()||'',
  desc:el.querySelector('.book-desc')?.innerText.trim().slice(0,96)||''
 })))
 if(arg==='search')return {books:books.filter(b=>b.title)}
 const n=books.findIndex(b=>b.title===title&&b.author===author)
 if(n<0)throw Error('请重新搜索')
 await items.nth(n).locator('.book-title').click()
 await page.waitForURL(u=>u.hostname==='t.shuqi.com'&&/^\/(book|cover)\/\d+/.test(u.pathname),{waitUntil:'commit'})
 return {book:new URL(page.url()).pathname.split('/')[2].match(/^\d+/)[0]}
}
async function run(page){
 page.setDefaultTimeout(15000)
 if(arg==="search"||arg==="resolve")return search(page)
 await page.goto(catalog,{waitUntil:'domcontentloaded'})
 const rows=page.locator('.catalog_list li[data-index]')
 await rows.first().waitFor()
 const {count,h}=await page.evaluate(()=>{
  const row=document.querySelector('.catalog_list li[data-index]')
  return {count:Math.round(document.querySelector('.catalog_list').scrollHeight/row.offsetHeight),h:row.offsetHeight}
 })
 if(count<1||count>15000)throw Error('目录格式已变更')
 async function scroll(i){
  await page.locator('.catalog_list').evaluate((el,top)=>el.scrollTop=top,i*h)
  const row=page.locator('.catalog_list li[data-index="'+i+'"]')
  await row.waitFor({state:'attached'})
  return row
 }
 if(arg==='catalog'){
  const titles=[]
  for(let i=0;i<count;){
   await scroll(i)
   const visible=await rows.evaluateAll(list=>list.map(row=>[Number(row.dataset.index),row.innerText.trim().replace(/\s+/g,' ')]))
   for(const [j,name] of visible)titles[j]=name
   if(!titles[i])throw Error('目录不完整')
   while(titles[i])i++
  }
  const [title,author]=await page.evaluate(()=>document.body.innerText.split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0,2))
  return {titles,title,author}
 }
 const i=Number(arg)
 if(!Number.isInteger(i)||i<0||i>=count)throw Error('章节不存在')
 const row=await scroll(i)
 const expected=(await row.innerText()).trim().replace(/\s+/g,' ')
 await row.click()
 await page.waitForURL('https://t.shuqi.com/reader/'+bookID+'**',{waitUntil:'domcontentloaded'})
 const url=new URL(page.url())
 if(url.searchParams.get('forceChapterIndex')!==String(i))throw Error('书旗章节序号不符')
 await page.waitForFunction(()=>document.querySelector('.sand-content iframe')?.contentDocument?.body.innerText.trim().length>12)
 const read=()=>page.evaluate(()=>{
  const frame=document.querySelector('.sand-content iframe')
  const doc=frame?.contentDocument
  if(!doc?.querySelector('h1.sq-title')||!frame.getClientRects().length)return ''
  return doc.body.innerText.trim()
 })
 const first=await read()
 await page.waitForFunction(n=>document.querySelector('.sand-content iframe')?.contentDocument?.body.innerText.trim().length>=n,first.length)
 const [name,...lines]=(await read()).split(/\n+/).map(s=>s.trim()).filter(Boolean)
 if(!name||!lines.length||name.replace(/\s/g,'')!==expected.replace(/\s/g,''))throw Error('未能核对章节标题')
 if(/付费章节|订阅本章|解锁本章|购买本章|本章为VIP|登录后阅读|试读结束/.test(lines.join('')))throw Error('此章需要原站授权')
 return {name,body:lines,url:url.origin+url.pathname+'?forceChapterId='+encodeURIComponent(url.searchParams.get("forceChapterId")||"")}
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{console.log(JSON.stringify(await run(await browser.newPage())))}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,250));process.exitCode=1})
