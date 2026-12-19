import {searchDocs} from './library.js'
import {$, $$, termPattern, courses, db, esc, icon, kinds, readLink, source, typeIcon} from './ui.js'

const dialog = $('#search'), input = $('#search input'), matches = $('#matches')
const filters = { '':'全部', ...Object.fromEntries(Object.entries(courses).map(([id,c])=>[id,c.name])),
  notebook:'Notebook', articles:'在线文章' }
let timer, request, category = '', results = [], pageSize = 30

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
  matches.innerHTML = `<p role="status">${filtered.length ? `找到 ${filtered.length} 项资料` : '没有匹配的内容，试试其他关键词或切换分类。'}</p>` +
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

function search() {
  clearTimeout(timer)
  request?.abort()
  pageSize = 30
  $('#search .tool').hidden = !input.value
  matches.scrollTop = 0
  if(!input.value.trim()) return draw()
  matches.innerHTML = '<p role="status">正在搜索…</p>'
  timer = setTimeout(async () => {
    request = new AbortController()
    try {
      const {signal}=request
      const next=await searchDocs(input.value.trim(),signal)
      if(signal.aborted) return
      results=next
      draw()
    } catch(e) {
      if(e.name!=='AbortError') matches.innerHTML = '<p>搜索失败，请检查网络后重试。</p>'
    }
  },100)
}
export function openSearch(scope='') {
  category = scope
  input.value = ''
  results = []
  search()
  dialog.showModal()
  input.focus()
}
export function setupSearch() {
  input.addEventListener('input',search)
  $('#search .tool').addEventListener('click',()=>{
    input.value=''
    search()
    input.focus()
  })
  dialog.addEventListener('close',()=>{ clearTimeout(timer); request?.abort() })
  dialog.addEventListener('click',e=>{
    if(e.target.hasAttribute('data-filter')) {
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
