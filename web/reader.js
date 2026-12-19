import {$, $$, termPattern, sourceURL, db, esc, icon, kinds, readLink, row, sectionTitle, source, tool, uniqueHeading} from './ui.js'
import {historicalSection, historicalSlide, localLink, sectionKey} from './links.js'

let parser, observer
const main = $('main')
const textBlock = text => `<pre><code>${esc(text)}</code></pre>`
function highlight(code,lang) {
  return lang && window.hljs.getLanguage(lang) ?
    window.hljs.highlight(code, {language:lang, ignoreIllegals:true}).value : esc(code)
}

function markdown(text, doc) {
  if(!parser) {
    parser = window.markdownit({html:true, highlight})
      .use(window.texmath,{engine:window.katex,delimiters:['dollars','brackets'],katexOptions:{strict:'ignore'}})
  }
  // These citations have multiline definitions. Markdown otherwise treats a
  // one-word citation title as a relative URL and hides the title itself.
  if(doc.id==='AIInfra/01AICluster/03SuperPod/02Solution.md') {
    text=text.replace(/\[\^(\d+)\](?::[ \t]+(.+(?:\r?\n[ \t]+.+)*))?/g,(_,n,description)=>{
      if(!description) return '[['+n+']](#note-'+n+')'
      const entry=description.replace(/\r?\n[ \t]+/g,' ').replace(/(^|\s)(https?:\/\/\S+)$/,'$1<$2>')
      return '<a name="note-'+n+'"></a>**['+n+']** '+entry
    })
  }
  // Sphinx navigation directives have a real counterpart in the library sidebar.
  const body = text.replace(/^---\r?\n[\s\S]*?\n---\r?\n/,'')
    .replace(/^\x60{3}\{toctree\}[\s\S]*?^\x60{3}\s*$/gm,'')
    .replace(/^\x60{3}\{image\} (.+)\n[\s\S]*?^\x60{3}/gm, '![]($1)')
    .replace(/^:{3,}.*$|^:(columns|reverse|gutter|margin):.*$/gm,'')
    .replace(/:white_check_mark:/g,'✓')
  // Escape FastVLM's literal token after Markdown has escaped the code blocks.
  const html=parser.render(body)
  return /^AIInfra\/05Infer\/06CompDistill\/Code02Quant\.(md|ipynb)$/.test(doc.id)
    ? html.replaceAll('<image>', '&lt;image&gt;') : html
}

function sanitize(html) {
  // Resolve imported image sources before the browser tries to load them.
  const pending = html.replace(/(<a\b[^>]*?\s)(?:name|id)\s*=/gi,'$1data-atlas-anchor=')
    .replace(/(<img\b[^>]*?\s)src\s*=/gi, '$1data-atlas-src=')
  const fragment = window.DOMPurify.sanitize(pending, {
    RETURN_DOM_FRAGMENT:true, USE_PROFILES:{html:true,mathMl:true,svg:true},
    FORBID_TAGS:['form','input','style','textarea','button','video','audio','iframe','object','embed','link','use'],
    FORBID_ATTR:['srcset','autofocus','id','name','target','form','tabindex'],
    ALLOW_DATA_ATTR:false, ADD_ATTR:['data-atlas-src','data-atlas-anchor']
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
    if(cell.kind==='markdown') part.append(sanitize(markdown(cell.text,doc)))
    else if(cell.kind==='code') {
      part.className='cell'
      part.innerHTML=`<div class="cell-head"><b>In [${esc(cell.count ?? ' ')}]</b>Python
        <button data-copy aria-label="复制代码">${icon('copy',15)} 复制</button></div>
        <pre><code>${highlight(cell.text,'python')}</code></pre>`
      for (const [j,out] of cell.outputs.entries()) {
        const el = document.createElement('div')
        el.className='output'
        if(out.type==='html') el.append(sanitize(out.text))
        else if(out.type.startsWith('image/')) {
          el.id='sec-output-'+i+'-'+j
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

function externalLink(url,label) {
  const link=document.createElement('a')
  link.href=url
  link.textContent=label
  link.target='_blank'
  link.rel='noopener noreferrer'
  return link
}

function prepareLinks(body, doc) {
  // Scope named anchors and paired footnotes to the article, never import raw DOM IDs.
  function anchor(el, key) {
    if(!el || !key || document.getElementById('sec-'+key)) return
    el.id='sec-'+key
  }
  // The CUDA course gives its memory diagram a bold label instead of a heading.
  if(doc.id==='ai-infra-hpc/02hpc/05cuda/readme.md') {
    const diagram=$$('p > strong:only-child',body).find(el=>el.textContent==='层级关系示意图')
    anchor(diagram,'层级关系示意图')
  }
  for(const a of $$('a[data-atlas-anchor]',body)) {
    anchor(a,uniqueHeading(a.dataset.atlasAnchor))
    a.removeAttribute('data-atlas-anchor')
  }
  for(const a of $$('a[href^="#endnote-"]',body)) {
    const match=/^#endnote-(ref-)?(\d+)$/.exec(a.getAttribute('href'))
    if(match) anchor(match[1]?a.closest('li'):a, (match[1]?'endnote-':'endnote-ref-')+match[2])
  }
  for(const a of $$('a[href]',body)) {
    const raw=a.getAttribute('href')
    let resolved,slide
    try {
      resolved=localLink(raw,doc,a.textContent)
      if(!resolved && /\.md$/i.test(raw)) slide=localLink(raw.replace(/\.md$/i,'.pdf'),doc,'')
    } catch {
      // A malformed upstream URL must not interrupt the rest of the chapter.
    }
    if(slide?.startsWith('https://raw.githubusercontent.com/')) {
      a.textContent='查看同名课件（PDF）'
      resolved=slide
    }
    if(!resolved) {
      if(!raw.trim()) {
        const span=document.createElement('span')
        span.textContent=a.textContent+'（未提供）'
        span.className='muted'
        a.replaceWith(span)
        continue
      }
      const button=document.createElement('button')
      const label=a.textContent.trim() || '附件'
      const subject=label==='文章' || label==='PPT' ? a.closest('tr')?.cells[1]?.textContent.trim() || label : label
      const previous=historicalSlide(doc.id,raw)
      button.className='missing'
      button.dataset.search=doc.source
      button.dataset.query=subject.replace(/^\d+[.、\s]*/,'').slice(0,50)
      button.title='此版本未提供该链接，搜索相关资料'
      button.innerHTML=(previous?'PPT 缺失':esc(label))+' '+icon('search',13)
      button.setAttribute('aria-label',label+'链接缺失，搜索相关资料')
      a.replaceWith(button)
      if(previous) button.closest('td')?.append(document.createElement('br'),externalLink(previous,'历史版本 PDF'))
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
      if(src?.startsWith('#read/') && src.includes('.ipynb?section=output-')) {
        const link=document.createElement('a')
        link.href=src
        link.textContent='在配套 Notebook 查看原图'
        img.replaceWith(link)
        continue
      }
      // Two missing local diagrams have the source URL as their literal alt text.
      if(!src && doc.id==='AIInfra/01AICluster/03SuperPod/01Challenge.md' && name.startsWith('https://')) {
        img.replaceWith(externalLink(name,'打开原文标注的图片来源'))
        continue
      }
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
    // Full-resolution architecture diagrams may take a while to decode on a phone.
    let waiting
    if(doc.kind==='model' && src.startsWith('https://raw.githubusercontent.com/')) {
      waiting=document.createElement('span')
      waiting.className='image-wait'
      waiting.innerHTML=`<span role="status">正在加载架构图…</span>
        <a href="${esc(src)}" target="_blank" rel="noopener noreferrer">单独打开原图</a>`
      const target=img.closest('a') || img
      target.before(waiting)
      img.addEventListener('load',()=>waiting.remove())
    }
    img.referrerPolicy='no-referrer'
    img.addEventListener('error',()=>{
      waiting?.remove()
      const figure=img.closest('.figure') || img.closest('a') || img
      const notice=document.createElement('span')
      notice.className='image-error'
      notice.innerHTML=`${esc(name)}加载失败 <button class="btn">重试</button>
        <a href="${sourceURL(doc.id)}" target="_blank" rel="noopener noreferrer">查看上游原文</a>`
      notice.querySelector('button').addEventListener('click',()=>{
        notice.replaceWith(figure)
        if(waiting) figure.before(waiting)
        img.src=src
      })
      figure.replaceWith(notice)
    })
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
  const used = new Set($$('[id^="sec-"]',main).map(el=>el.id.slice(4)))
  for(const h of $$('h1,h2,h3,h4',el)) {
    if(h.tagName==='H1') {
      const replacement=document.createElement('h2')
      replacement.append(...h.childNodes)
      h.replaceWith(replacement)
    }
  }
  for(const h of $$('h2,h3,h4,h5,h6',el)) {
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
  $('#unavailable')?.remove()
  if(!name) return scrollTo(0,0)
  const id=$('#article')?.dataset.doc
  const key=sectionKey(id,name)
  const target=document.getElementById('sec-'+key) || document.getElementById('sec-'+key.replace(/-{2,}/g,'-'))
  if(target) return target.scrollIntoView()
  const notice=document.createElement('div')
  notice.id='unavailable'
  notice.className='reader-note'
  notice.setAttribute('role','status')
  notice.textContent='这个版本未找到对应小节。'
  const previous=historicalSection(id,key)
  if(previous) notice.append(externalLink(previous.url,'历史版本 · '+previous.title+' ↗'))
  if($('#outline a')) {
    const details=document.createElement('details')
    details.innerHTML='<summary>查看本页目录</summary>'
    for(const a of $$('#outline a')) details.append(a.cloneNode(true))
    notice.append(details)
  }
  $('#article')?.before(notice)
  scrollTo(0,0)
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
  body.dataset.doc=doc.id
  if(data.cells) body.append(notebook(doc,data.cells))
  else if(data.language) body.innerHTML=`<pre><code>${highlight(data.text,data.language)}</code></pre>`
  else body.append(sanitize(markdown(data.text,doc)))
  const first=$('h1',body)
  if(first && !first.previousElementSibling && doc.title!=='课程总目录') {
    const key=uniqueHeading(first.textContent.trim())
    if(key) $('article>h1',main).id='sec-'+key
    first.remove()
  }
  if(!body.textContent.trim() && !$('img',body)) {
    body.innerHTML='<p class="reader-note">当前版本暂未提供正文。可以查看原文，或从下方继续阅读相邻章节。</p>'
  }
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
