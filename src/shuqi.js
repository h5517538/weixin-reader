async function read({id, book, q, title, author}) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  const wait = async fn => {
    for (let i = 0; i < 300; i++) {
      const value = fn()
      if (value) return value
      await sleep(45)
    }
    throw Error('Timed out waiting for page')
  }
  const select = s => document.querySelector(s)
  const compact = s => s.replace(/\s/g, '')
  if (q) {
    const selector = '.search-list .search-item'
    await wait(() => select(selector+' .book-title') || /未找到|暂无搜索结果|没有搜到|没有找到/.test(document.body.innerText))
    const rows = [...document.querySelectorAll(selector)]
    const books = rows.map(row => {
      const text = key => row.querySelector('.book-'+key)?.innerText.trim() || ''
      return {title:text('title'),author:text('author'),desc:text('desc').slice(0,96)}
    })
    if (id === 'search') return {books:books.filter(b=>b.title)}
    const n = books.findIndex(b => b.title===title && b.author===author)
    if (n < 0) throw Error('Book not found')
    setTimeout(() => rows[n].querySelector('.book-title').click(), 20)
    return {navigating:true}
  }
  const selector = '.catalog_list li[data-index]'
  const first = await wait(() => select(selector)?.offsetHeight && select(selector))
  const list = select('.catalog_list')
  const height = first.offsetHeight
  const count = Math.round(list.scrollHeight/height)
  if (!(count>=1 && count<=15000)) throw Error('Invalid catalog')
  async function scroll(i) {
    list.scrollTop = height*i
    return wait(() => select('.catalog_list li[data-index="'+i+'"]'))
  }
  const nameOf = row => row.innerText.trim().replace(/\s+/g,' ')
  if (id === 'catalog') {
    const titles = []
    for (let i=0; i<count;) {
      await scroll(i)
      document.querySelectorAll(selector).forEach(row => titles[+row.dataset.index]=nameOf(row))
      if (!titles[i]) throw Error('Missing title')
      while (titles[i]) i++
    }
    const [title,author] = document.body.innerText.split(/\n+/).map(s=>s.trim()).filter(Boolean)
    return {titles,title,author}
  }
  const row=await scroll(Number(id))
  const expected=nameOf(row)
  row.click()
  await wait(() => location.pathname.startsWith('/reader/'+book))
  const url=new URL(location.href)
  if (url.searchParams.get('forceChapterIndex')!==id) throw Error('Unexpected index')
  const body=await wait(() => {
    const frame=select('.sand-content iframe')
    const doc=frame?.contentDocument
    if (!doc?.querySelector('h1.sq-title') || !frame.getClientRects().length) return
    const text=doc.body.innerText.trim()
    return text.length>12 && text
  })
  const [name,...lines]=body.split(/\n+/).map(s=>s.trim()).filter(Boolean)
  if (!lines.length || compact(name)!==compact(expected) || /付费章节|订阅本章|解锁本章|购买本章|本章为VIP|登录后阅读|试读结束/.test(lines.join(''))) throw Error('Chapter unavailable')
  return {name,body:lines,url:url.origin+url.pathname+'?forceChapterId='+encodeURIComponent(url.searchParams.get('forceChapterId')||'')}
}
