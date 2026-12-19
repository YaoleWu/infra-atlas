import {$, $$, termPattern, asset, sourceURL, db, esc, icon, kinds, readLink, row, sectionTitle, source, tool, uniqueHeading} from './ui.js'

let parser, lower, observer
const main = $('main')
const textBlock = text => `<pre><code>${esc(text)}</code></pre>`
function highlight(code,lang) {
  return lang && window.hljs.getLanguage(lang) ?
    window.hljs.highlight(code, {language:lang, ignoreIllegals:true}).value : esc(code)
}

function markdown(text) {
  if(!parser) {
    parser = window.markdownit({html:true, highlight})
      .use(window.texmath,{engine:window.katex,delimiters:['dollars','brackets'],katexOptions:{strict:'ignore'}})
  }
  // Sphinx navigation directives have a real counterpart in the library sidebar.
  const body = text.replace(/^---\r?\n[\s\S]*?\n---\r?\n/,'')
    .replace(/^\x60{3}\{toctree\}[\s\S]*?^\x60{3}\s*$/gm,'')
    .replace(/^\x60{3}\{image\} (.+)\n[\s\S]*?^\x60{3}/gm, '![]($1)')
    .replace(/^:{3,}.*$|^:(columns|reverse|gutter|margin):.*$/gm,'')
    .replace(/:white_check_mark:/g,'✓')
  return parser.render(body)
}

function sanitize(html) {
  // Resolve imported image sources before the browser tries to load them.
  const pending = html.replace(/(<img\b[^>]*?\s)src\s*=/gi, '$1data-atlas-src=')
  const fragment = window.DOMPurify.sanitize(pending, {
    RETURN_DOM_FRAGMENT:true, USE_PROFILES:{html:true,mathMl:true,svg:true},
    FORBID_TAGS:['form','input','style','textarea','button','video','audio','iframe','object','embed','link','use'],
    FORBID_ATTR:['srcset','autofocus','id','name','target','form','tabindex'],
    ALLOW_DATA_ATTR:false, ADD_ATTR:['data-atlas-src']
  })
  for (const el of $$('[style]',fragment)) {
    if (!el.closest('.katex')) el.removeAttribute('style')
  }
  return fragment
}

function notebook(doc, cells) {
  const root = document.createDocumentFragment()
  for (const [i,cell] of cells.entries()) {
    const part = document.createElement('div')
    if(cell.kind==='markdown') part.append(sanitize(markdown(cell.text)))
    else if(cell.kind==='code') {
      part.className='cell'
      part.innerHTML=`<div class="cell-head"><b>In [${esc(cell.count ?? ' ')}]</b>Python
        <button data-copy aria-label="复制代码">${icon('copy',15)} 复制</button></div>
        <pre><code>${highlight(cell.text,'python')}</code></pre>`
      for (const out of cell.outputs) {
        const el = document.createElement('div')
        el.className='output'
        if(out.type==='html') el.append(sanitize(out.text))
        else if(out.type.startsWith('image/')) {
          const image = document.createElement('img')
          image.alt='单元格 '+ (i+1) +' 的图表'
          image.src=out.type==='image/svg+xml' ? 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(out.text) :
            'data:'+out.type+';base64,'+out.text.trim()
          el.append(image)
        } else el.innerHTML=textBlock(out.text)
        part.append(el)
      }
    } else part.innerHTML=textBlock(cell.text)
    root.append(part)
  }
  return root
}

function resolveFile(path, label, doc) {
  if(!lower) {
    lower = new Map()
    for (const key of [...db.byId.keys(),...db.media]) {
      const keyLower = key.toLowerCase()
      lower.set(keyLower, lower.has(keyLower) ? null : key)
    }
  }
  // Try the exact file first. On the case-sensitive course image two spellings can coexist.
  const candidates = [path]
  if(label.endsWith('.ipynb')) candidates.unshift(path+'/'+label,path.slice(0,path.lastIndexOf('/')+1)+label)
  if(path.startsWith('aisystem-docs/')) {
    candidates.push(path.replace(/^(aisystem-docs\/\d{2}[a-z]+)\/(\d{2})/i,'$1$2'))
    candidates.push(path.replace(/\.html$/,'.md'))
  }
  for (const candidate of candidates) {
    for(const key of [candidate, candidate+'/README.md',candidate+'.md']) {
      if(db.byId.has(key)) return key
      if(lower.get(key.toLowerCase())) return lower.get(key.toLowerCase())
    }
  }
  if(label.endsWith('.ipynb')) return db.items.find(d=>d.source===doc.source && d.id.endsWith('/'+label))?.id
}

function localLink(url, doc, label) {
  let raw=url.trim()
  if(raw.startsWith('#')) return readLink(doc.id) + '?section=' + encodeURIComponent(decodeURIComponent(raw.slice(1)))
  if(/^https?:\/\/calvinxky\.github\.io\/InfraTech\/3d_models\/?$/i.test(raw)) return '#viewer'
  if(doc.source==='aisystem-docs') raw=raw.replace(/^https:\/\/infrasys-ai\.github\.io\/aisystem-docs\//i,'/aisystem-docs/').replace(/\.html(?=#|$)/,'.md')
  if(doc.source==='ai-infra-hpc') raw=raw.replace(/^https:\/\/github.com\/jinbooooom\/ai-infra-hpc\/(tree|blob)\/(main|master)\//i,'/ai-infra-hpc/')
  if(doc.source==='AIInfra') raw=raw.replace(/^https:\/\/infrasys-ai.github.io\/aiinfra-docs\//i,'/AIInfra/').replace(/\.html(?=#|$)/,'.md')
  if(/^(https?:|mailto:|\/\/)/i.test(raw)) return raw
  const target=new URL(raw,'https://local.invalid/'+doc.id)
  const path=decodeURIComponent(target.pathname).slice(1).replace(/\/$/,'')
  const key=resolveFile(path,label.trim(),doc)
  if(!key) return /^https?:/i.test(url) ? url : null
  if(!db.byId.has(key)) return asset(key)
  return readLink(key) + (target.hash ? '?section='+encodeURIComponent(decodeURIComponent(target.hash.slice(1))) : '')
}

function prepareLinks(body, doc) {
  for(const a of $$('a[href]',body)) {
    const raw=a.getAttribute('href')
    let resolved
    try { resolved=localLink(raw,doc,a.textContent) } catch {}
    if(!resolved) {
      a.removeAttribute('href')
      a.className='missing'
      a.title='此版本未收录该附件'
    } else {
      a.setAttribute('href',resolved)
      if(!resolved.startsWith('#')) {
        a.target='_blank'
        a.rel='noopener noreferrer'
      }
    }
  }
  for(const img of $$('img',body)) {
    let src=img.getAttribute('data-atlas-src') || img.getAttribute('src') || ''
    img.removeAttribute('data-atlas-src')
    const name=img.alt || '插图'
    if(!src.startsWith('data:image/')) {
      try { src=localLink(src,doc,'') } catch { src=null }
      if(!src || !src.startsWith('https://raw.githubusercontent.com/')) {
        const link=img.closest('a[href]')
        if (link) {
          img.replaceWith(document.createTextNode(name))
          continue
        }
        const note=document.createElement(src?'a':'span')
        note.className='missing'
        note.textContent=src?'在原站查看'+name:name+'（上游未附图）'
        if(src) {note.href=src;note.target='_blank';note.rel='noopener noreferrer'}
        img.replaceWith(note)
        continue
      }
    }
    img.referrerPolicy='no-referrer'
    img.addEventListener('error',()=>{
      const link=document.createElement('a')
      link.href=sourceURL(doc.id)
      link.target='_blank'
      link.rel='noopener noreferrer'
      link.textContent='在上游查看'+name
      ;(img.closest('.figure') || img).replaceWith(link)
    },{once:true})
    img.loading='lazy'
    img.decoding='async'
    if(img.getAttribute('src')!==src) img.src=src
    if(img.closest('a[href]')) continue
    const btn=document.createElement('button')
    btn.className='figure'
    btn.setAttribute('aria-label','放大查看'+name)
    btn.addEventListener('click',()=>openImage(img.src,name))
    img.replaceWith(btn)
    btn.append(img)
  }
  for(const pre of $$('pre',body)) {
    pre.tabIndex=0
    pre.setAttribute('role','region')
    pre.setAttribute('aria-label',pre.closest('.output')?'单元格输出':'代码')
  }
  for(const table of $$('table',body)) {
    const wrap=document.createElement('div')
    wrap.className='table-scroll'
    table.replaceWith(wrap)
    wrap.append(table)
  }
}

function toc(el,doc) {
  const nav=$('#outline')
  const anchors=[]
  const used = new Set()
  for(const h of $$('h1,h2,h3,h4',el)) {
    if(h.tagName==='H1') {
      const replacement=document.createElement('h2')
      replacement.append(...h.childNodes)
      h.replaceWith(replacement)
    }
  }
  for(const h of $$('h2,h3,h4',el)) {
    const name=h.textContent.trim()
    if(!name) continue
    const slug=uniqueHeading(name)||'section'
    let key=slug, num=0
    while(used.has(key)) key=slug+'-'+(++num)
    used.add(key)
    h.id='sec-'+key
    const a=document.createElement('a')
    a.textContent=name
    a.href=readLink(doc.id)+'?section='+encodeURIComponent(key)
    a.className=h.tagName.toLowerCase()
    nav.append(a)
    anchors.push([a,h])
  }
  if(!anchors.length) nav.parentElement.hidden=true
  observer?.disconnect()
  let active
  observer=new IntersectionObserver(()=>{
    const item=anchors.filter(([,h])=>h.getBoundingClientRect().top<=165).pop() || anchors[0]
    if(!item || active===item[0]) return
    active?.removeAttribute('aria-current')
    active=item[0]
    active.setAttribute('aria-current','location')
    if(active.offsetTop < nav.scrollTop || active.offsetTop+active.offsetHeight>nav.scrollTop+nav.clientHeight)
      nav.scrollTop=active.offsetTop-nav.clientHeight/3
  },{rootMargin:'-65px 0px -60% 0px'})
  for(const [,h] of anchors) observer.observe(h)
}

export function showSection(name) {
  const target=name && document.getElementById('sec-'+uniqueHeading(name))
  if(target) target.scrollIntoView()
  else scrollTo(0,0)
}

function highlightMatch(body, q) {
  const pattern=termPattern(q)
  if(!pattern) return
  const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT)
  const re=new RegExp(pattern,'ig')
  const nodes=[]
  while(walker.nextNode()) {
    const t=walker.currentNode
    if(!t.parentElement.closest('.katex,button,svg') && t.data.match(re)) nodes.push(t)
    if(nodes.length>=120) break
  }
  for(const node of nodes) {
    let index=0
    const dest=document.createDocumentFragment()
    for(const match of node.data.matchAll(re)) {
      const mark=document.createElement('mark')
      mark.textContent=match[0]
      dest.append(node.data.substring(index,match.index),mark)
      index=match.index+match[0].length
    }
    dest.append(node.data.slice(index))
    node.replaceWith(dest)
  }
}

export function viewDoc(doc,data,isSaved,params) {
  const title=doc.title
  const books=data.related.map(id=>db.byId.get(id)).filter(Boolean)
  const bridge = (name,items,id) => items.length ? `<section id="${id}">${sectionTitle(name)}${items.map(d=>row(d,true)).join('')}</section>` : ''
  const other=db.items.filter(d=>d.group===doc.group && d.source===doc.source)
  const pos=other.indexOf(doc)
  const move = (d,label) => d ? `<a href="${readLink(d.id)}"><small>${label}</small>${esc(d.title)}</a>` : '<span></span>'
  main.innerHTML=`<div class="reading"><article>
    <div class="meta">${esc(source(doc.source))} <span>·</span> ${kinds[doc.kind][0]}
      ${data.cells?`<span>·</span> ${data.cells.length} 个单元格`:''}
      <div><a class="source" href="${sourceURL(doc.id)}" target="_blank" rel="noopener noreferrer">${icon('external-link',15)} 查看原文</a>
      ${tool(isSaved?'bookmark-check':'bookmark',isSaved?'取消收藏':'收藏',`aria-pressed="${isSaved}" data-save`)}</div>
    </div>
    <h1>${esc(title)}</h1>
    ${doc.kind==='model'?'<a href="#viewer" class="text-link">打开 3D 对比工具 ↗</a>':''}
    <div class="prose" id="article"></div>
    ${bridge('关联课程',books,'lessons')}
    <nav class="paging" aria-label="章节翻页">${move(other[pos-1],'上一篇')}${move(other[pos+1],'下一篇')}</nav>
    </article>
    <aside class="toc"><div><h2>本页目录</h2><nav id="outline" aria-label="本页目录"></nav></div>
      ${books.length?'<button data-jump="lessons">关联课程</button>':''}
      <button data-jump="top">${icon('arrow-up',14)} 返回顶部</button></aside></div>`
  const body=$('#article')
  if(data.cells) body.append(notebook(doc,data.cells))
  else if(data.language) body.innerHTML=`<pre><code>${highlight(data.text,data.language)}</code></pre>`
  else body.append(sanitize(markdown(data.text)))
  const first=$('h1',body)
  if(first && !first.previousElementSibling && doc.title!=='课程总目录') first.remove()
  prepareLinks(body,doc)
  toc(body,doc)
  const q=params.get('q')
  if(q) highlightMatch(body,q)
  main.focus({preventScroll:true})
  showSection(params.get('section'))
  if(q && $('mark',body) && !title.toLowerCase().includes(q.toLowerCase())) $('mark',body).scrollIntoView({block:'center'})
}

main.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b) return
  if(b.dataset.jump) {
    if(b.dataset.jump==='top') scrollTo(0,0)
    else document.getElementById(b.dataset.jump).scrollIntoView()
  }
  if(b.hasAttribute('data-copy')) {
    try {
      await navigator.clipboard.writeText($('pre',b.closest('.cell')).textContent)
      b.textContent='已复制'
    } catch { b.textContent='请手动选择复制' }
    setTimeout(()=>b.innerHTML=icon('copy',15)+' 复制',1800)
  }
})

const zoom=$('#zoom'), picture=$('#picture')
let scale=1
export function openImage(src,name) {
  const img=new Image()
  img.alt=name
  $('.zoom-bar span').textContent=name
  scale=1
  picture.replaceChildren(img)
  zoom.showModal()
  img.onload=fit
  img.src=src
  if(img.complete) fit()
}
function fit() {
  const img=$('img',picture)
  if(!img?.naturalWidth) return
  img.style.width=Math.round(scale*Math.min(picture.clientWidth-6,(picture.clientHeight-6)*img.naturalWidth/img.naturalHeight))+'px'
}
zoom.addEventListener('click',e=>{
  const action=e.target.closest('[data-scale]')?.dataset.scale
  if(!action) return
  const x=(picture.scrollLeft+picture.clientWidth/2)/picture.scrollWidth
  const y=(picture.scrollTop+picture.clientHeight/2)/picture.scrollHeight
  scale=action==='fit'?1:Math.min(14,Math.max(1,scale*(action==='in'?1.55:1/1.55)))
  fit()
  picture.scrollTo(picture.scrollWidth*x-picture.clientWidth/2,picture.scrollHeight*y-picture.clientHeight/2)
})
zoom.addEventListener('close',()=>picture.replaceChildren())
new ResizeObserver(fit).observe(picture)
