import {loadIndex, searchDocs} from './library.js'
import {$, $$, termPattern, courses, db, esc, icon, kinds, readLink, source, typeIcon} from './ui.js'

const dialog = $('#search'), input = $('#search input'), matches = $('#matches')
const filters = { '':'全部', ...Object.fromEntries(Object.entries(courses).map(([id,c])=>[id,c.name])),
  notebook:'Notebook', articles:'在线文章' }
let timer, revision=0, category='', results=[], pageSize=30, indexState=''

function mark(text, q) {
  const pattern=termPattern(q)
  if(!pattern) return esc(text)
  return text.split(new RegExp('('+pattern+')','ig'))
    .map((s,i)=>i%2?`<mark>${esc(s)}</mark>`:esc(s)).join('')
}

function draw() {
  const q = input.value.trim()
  $('#filters').innerHTML = Object.entries(filters).map(([key,label]) =>
    `<button data-filter="${key}" aria-pressed="${key===category}">${label}</button>`).join('')
  if(!q) {
    matches.innerHTML = `<p>常用关键词</p><div class="suggest">${['KV Cache','RadixAttention','CUDA','RDMA','MoE','前缀命中','FlashAttention']
      .map(word=>`<button>${word}</button>`).join('')}</div>`
    return
  }
  const filtered = results.filter(({id})=>{
    const doc = db.byId.get(id)
    return doc && (!category || doc.source===category || doc.kind===category)
  })
  if(!category || category==='articles' || category==='InfraTech') {
    const words=q.toLowerCase().split(/\s+/)
    for(const item of db.articles) {
      const title=(item.title+' '+item.tag).toLowerCase()
      if(words.every(w=>title.includes(w))) filtered.push(item)
    }
  }
  let status = filtered.length ? `找到 ${filtered.length} 项资料` : '没有匹配的内容，试试其他关键词或切换分类。'
  if(category!=='articles' && indexState==='pending') status = '先显示标题和路径匹配，正在加载正文索引…'
  if(category!=='articles' && indexState==='failed')
    status = '正文索引加载失败，仅搜索标题和路径。<button class="text-link" data-retry-index>重试</button>'
  matches.innerHTML = `<p role="status">${status}</p>` +
    filtered.slice(0,pageSize).map(({id,snippet,url,title,group})=>{
      if(url) return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon('external-link',17)}
        <div><strong>${mark(title,q)}</strong><small>知乎 · ${esc(group)} · 在线文章</small></div></a>`
      const d = db.byId.get(id)
      return `<a href="${readLink(id)}?q=${encodeURIComponent(q)}">${typeIcon(d)}
        <div><strong>${mark(d.title,q)}</strong>
        <small>${source(d.source)} · ${esc(d.group)} · ${kinds[d.kind][0]}</small>
        <span>${mark(snippet,q)}</span></div></a>`
    }).join('') + (filtered.length > pageSize ? '<button class="more">显示更多</button>' : '')
}

function search(restore) {
  clearTimeout(timer)
  const version=++revision
  const query=input.value.trim()
  pageSize=restore?.pageSize || 30
  $('#search .tool').hidden = !input.value
  matches.scrollTop = 0
  indexState=''
  if(!query) return draw()

  function update(index, state) {
    results=searchDocs(query, index)
    indexState=state
    draw()
    if(restore) {
      $('#filters').scrollLeft=restore.filterX
      matches.scrollTop=restore.top
      const selected=$$('a',matches).find(a=>a.hash===restore.link)
      selected?.focus({preventScroll:true})
    }
  }

  const run=async()=>{
    update(null,'pending')
    const index=await loadIndex()
    if(version!==revision) return
    update(index,index?'':'failed')
  }
  if(restore) run()
  else {
    matches.innerHTML = '<p role="status">正在搜索…</p>'
    timer=setTimeout(run,100)
  }
}

export function searchPosition() {
  if(!dialog.open) return
  return {category, query:input.value, pageSize, top:matches.scrollTop, filterX:$('#filters').scrollLeft}
}

export function openSearch(scope='', restore) {
  category = scope
  input.value = restore?.query || ''
  results = []
  // On return, keep the keyboard out of the way of the result list.
  input.autofocus=!restore
  dialog.showModal()
  search(restore)
  if(!restore) input.focus()
}
export function setupSearch() {
  input.addEventListener('input',()=>search())
  $('#search .tool').addEventListener('click',()=>{
    input.value=''
    search()
    input.focus()
  })
  dialog.addEventListener('close',()=>{ if(!dialog.open) {clearTimeout(timer);revision++} })
  dialog.addEventListener('click',e=>{
    if(e.target.hasAttribute('data-retry-index')) search(searchPosition())
    else if(e.target.hasAttribute('data-filter')) {
      category = e.target.dataset.filter
      pageSize = 30
      draw()
      matches.scrollTop = 0
      input.focus()
    } else if(e.target.matches('.suggest button')) {
      input.value = e.target.textContent
      search()
      input.focus()
    } else if(e.target.matches('.more')) {
      pageSize += 30
      draw()
      $$('a',matches)[pageSize-30]?.focus()
    }
  })
  document.addEventListener('keydown',e=>{
    if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k' && !document.querySelector('dialog[open]')) {
      e.preventDefault()
      openSearch()
    }
    if(!dialog.open || e.isComposing) return
    if(e.key==='Enter' && e.target===input) {
      e.preventDefault()
      $('a',matches)?.click()
    }
    if(['ArrowUp','ArrowDown'].includes(e.key)) {
      const links = $$('a',matches)
      if(!links.length) return
      e.preventDefault()
      const next = links.indexOf(e.target) + (e.key==='ArrowDown'?1:-1)
      ;(links[next] || input).focus()
    }
  })
}
