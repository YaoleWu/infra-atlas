import { $, $$, courses, db, esc, getJSON, icon, readLink, routeLink,
  row, sectionTitle, source, sourceURL, splitBy, storage, tool } from './ui.js'
import { readDoc, viewerURL } from './library.js'
import { chip } from './chip.js'
import { viewDoc, showSection } from './reader.js'
import { setupSearch, openSearch, searchPosition } from './search.js'

const main = $('main')
history.scrollRestoration='manual'
const narrow = matchMedia('(max-width: 850px)')
const saved = new Set(storage('saved') || [])
let recent = storage('recent') || []
let pending, current, activeSource, activeGroup
const pages = {home:'学习总览', paths:'学习路径', articles:'在线文章', notebooks:'Notebook',
  models:'模型架构', viewer:'3D 模型对比', recent:'最近阅读', saved:'我的收藏'}
const books = () => db.items.filter(d => d.kind === 'notebook')
const bySource = id => db.items.filter(d => d.source === id)
const nav = (route, symbol, n = '') => `<a class="nav-row" href="#${route}">${icon(symbol)}
  ${pages[route]}${n ? `<span class="number">${n}</span>` : ''}</a>`
const crumb = (label, href) => href ? `<a href="${href}">${esc(label)}</a>` : `<span>${esc(label)}</span>`
const empty = (title, sub = '') => `<div class="empty">${icon('book-open',30)}<h2>${title}</h2>${sub}<a href="#home">返回学习总览</a></div>`
const courseIcon = id => `<span class="symbol ${courses[id].color}">${icon(courses[id].icon,23)}</span>`

function branch(label, href, content, symbol = '') {
  return `<div class="branch">
    <a class="nav-row" href="${href}">${symbol}<span>${esc(label)}</span></a>
    <details><summary aria-label="展开或收起${esc(label)}">${icon('chevron-right',15)}</summary>
    <div class="nested">${content}</div></details></div>`
}

function buildNav() {
  const coursesNav = Object.entries(courses).map(([id, c]) => {
    const body = [...splitBy(bySource(id),'group')].map(([group]) =>
      branch(group, routeLink(id,group), `<div data-group="${esc(group)}" data-source="${id}"></div>`)
    ).join('')
    return body ? branch(c.name, routeLink(id), body, icon(c.icon)) :
      `<a class="nav-row" href="${routeLink(id)}">${icon(c.icon)}${c.name}</a>`
  }).join('')
  $('#sidebar').innerHTML = `<div class="brand"><a href="#home"><img src="./logo.svg" alt="" width="31" height="31">Infra Atlas</a>
    <form method="dialog"><button class="tool" aria-label="关闭导航">${icon('x')}</button></form></div>
    <nav aria-label="学习导航">
      ${nav('home','layout-grid')}${nav('paths','route')}
      <h2>课程目录</h2>${coursesNav}
      <h2>专题资源</h2>${nav('articles','book-open-text',db.articles.length)}${nav('notebooks','notebook-text',books().length)}
      ${nav('models','workflow')}${nav('viewer','box')}
      <h2>个人空间</h2>${nav('saved','bookmark')}${nav('recent','history')}
    </nav>
    <a class="status" href="https://github.com/YaoleWu/infra-atlas" target="_blank" rel="noopener noreferrer">${icon('git-branch',16)} GitHub 仓库 ${icon('arrow-up-right',15)}</a>`
  // Only insert the chapter links when a branch is needed.
  for (const el of $$('[data-group]')) {
    const render = () => {
      if(el.childElementCount) return
      el.innerHTML = bySource(el.dataset.source).filter(d => d.group === el.dataset.group)
        .map(d => `<a href="${readLink(d.id)}" title="${esc(d.title)}">${esc(d.title)}</a>`).join('')
    }
    el.closest('details').addEventListener('toggle', () => { if(el.closest('details').open) render() })
    el.populate = render
  }
  function switchNav() {
    const drawer = $('#drawer')
    drawer.close()
    if(narrow.matches) drawer.append($('#sidebar'))
    else document.body.prepend($('#sidebar'))
  }
  narrow.addEventListener('change', switchNav)
  switchNav()
}

function highlightNav(route) {
  const nav = $('#sidebar nav')
  $$('[aria-current]',nav).forEach(e=>e.removeAttribute('aria-current'))
  if(current) $$('[data-group]',nav).find(e=>e.dataset.source===current.source && e.dataset.group===current.group)?.populate()
  const link = current ? readLink(current.id) :
    route === 'course' ? routeLink(activeSource,activeGroup) : '#' + route
  const active = $$('a',nav).find(a=>a.getAttribute('href')===link)
  if(!active) return
  active.setAttribute('aria-current','page')
  if(route==='course' && active.nextElementSibling?.tagName==='DETAILS') active.nextElementSibling.open=true
  let node = active
  while(node && node !== nav) {
    if(node.tagName === 'DETAILS') node.open = true
    node = node.parentElement
  }
  if(route === 'home') nav.scrollTop = 0
  else if(!narrow.matches) active.scrollIntoView({block:'nearest'})
}

function searchButton(full) {
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
  return `<button class="search-open ${full ? 'hero-search' : ''}" data-search>${icon('search',full ? 21 : 17)}
    <span>${full ? '搜索课程、Notebook、模型架构…' : '搜索资料'}</span><kbd>${shortcut}</kbd></button>`
}

function header(route, crumbs) {
  const dark = document.documentElement.dataset.theme === 'dark'
  $('#bar').innerHTML = `${tool('panel-left','显示或隐藏导航','data-menu')}
    <div class="crumbs">${crumbs.join(icon('chevron-right',14))}</div>
    <div class="bar-tools">${route === 'home' ? '' : searchButton(false)}
    ${route === 'viewer' ? `<a class="viewer-btn" href="${viewerURL}" target="_blank" rel="noopener">${icon('external-link',16)} 独立窗口</a>` :
    `<a class="viewer-btn" href="#viewer">${icon('box',17)} 3D 模型对比</a>`}
    ${tool(dark?'sun':'moon',dark?'切换到浅色':'切换到深色','data-theme-switch')}</div>`
  document.title = (current?.title || activeGroup || courses[activeSource]?.name || pages[route] || '学习站') + ' · Infra Atlas'
}

function home() {
  const cards = Object.entries(courses).map(([id,c]) => {
    const docs = bySource(id)
    const count = new Set(docs.map(d=>d.group).filter(g=>g!=='课程概览')).size
    return `<a class="course-card" href="${routeLink(id)}">
      <div>${courseIcon(id)}${icon('arrow-up-right',18)}</div>
      <h3>${c.name}</h3><p>${c.intro}</p>
      <small>${docs.length ? `${count} 个专题<span>·</span>${docs.length} 份资料` : '课程资料未加载'}</small>
    </a>`
  }).join('')
  const featured = ['sglang_radix_attention','vllm_basic_scheduler','kv_cache_transfer_vs_recomputation',
    'parallel_strategies','speculative_decoding'].map(s=>db.byId.get('InfraTech/llm_infer/'+s+'.ipynb')).filter(Boolean)
  return `<div class="home">
    <section class="hero">
      ${chip()}
      <div class="hero-copy"><div class="eyebrow">AI INFRASTRUCTURE</div>
      <h1>AI Infra 学习站<span>.</span></h1>
      <p>从 GPU 硬件到大模型推理，串联原理、代码与工程实践。</p>
      ${searchButton(true)}</div>
    </section>
    <section class="courses">${sectionTitle('课程目录')}<div class="cards">${cards}</div></section>
    <div class="columns">
      <section>${sectionTitle('学习路径','#paths')}
        ${db.topics.slice(0,5).map((t,i)=>pathLink(t,i)).join('')}</section>
      <section>${sectionTitle('精选练习','#notebooks')}
        ${featured.map(d=>`<a class="compact" href="${readLink(d.id)}"><span class="code-tag">${icon('notebook-text',16)}</span>
          <span>${esc(d.title)}</span>${icon('chevron-right',15)}</a>`).join('')}</section>
    </div>
  </div>`
}

function pathLink(topic, i) {
  return `<a class="compact" href="#paths/${i+1}"><b>${String(i+1).padStart(2,'0')}</b><span>${esc(topic.title)}</span>${icon('chevron-right',15)}</a>`
}

function paths(index) {
  if(!index) return `<h1>学习路径</h1><p class="sub">从一个具体问题出发，读原理、看实现，再动手验证。</p>
    <section class="paths">${db.topics.map((t,i)=>pathLink(t,i)).join('')}</section>`
  const t = db.topics[Number(index)-1]
  if(!t) return empty('没有找到这条路径')
  const docs = t.ids.map(k=>db.byId.get(k))
  return `<div class="eyebrow">学习路径 / ${String(index).padStart(2,'0')}</div><h1>${esc(t.title)}</h1>
    <p class="sub guide">${esc(t.guide)}</p>
    ${sectionTitle('原理与实现')}${docs.map(d=>row(d,true)).join('')}
    <div class="exercise"><strong>${icon('lightbulb')} 动手验证</strong>${esc(t.task)}</div>
    <a class="text-link" href="#paths">${icon('arrow-left',16)} 全部学习路径</a>`
}

function articles() {
  return [...splitBy(db.articles,'group')].map(([group,items],i)=>`<details class="chapter" ${i===0?'open':''}>
    <summary>${icon('chevron-right',17)}${esc(group)}<small>${items.length} 篇</small></summary>
    ${items.map(item=>`<div class="row article-row"><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"
         class="row-title">${esc(item.title)} ${icon('external-link',14)}</a>
      <small>${esc(item.tag)}</small>${item.lesson?`<a class="text-link" href="${readLink(item.lesson)}">配套练习</a>`:''}
    </div>`).join('')}</details>`).join('')
}

function course(id, group, online=false) {
  const course = courses[id]
  if(!course) return empty('没有找到这套课程')
  const docs = bySource(id)
  const head = `<div class="course-header">${courseIcon(id)}<h1>${esc(group || course.name)}</h1></div>`
  if (!docs.length) return head + empty('课程资料未加载',id==='aisystem-docs'?
    '<a href="https://infrasys-ai.github.io/aisystem-docs/" target="_blank" rel="noopener">打开在线课程</a>':'')
  const overview = docs.find(d=>d.group==='课程概览' && d.title==='课程总目录')
  const {repo,rev} = db.sources[id]
  const groups = [...splitBy(docs.filter(d=>group?d.group===group:d!==overview),'group')]
  const menu = groups.map(([name,items],i)=>{
    const sections = [...splitBy(items,'section')].map(([label,docs]) =>
      `${label ? `<h3>${esc(label)}</h3>` : ''}${docs.map(d=>row(d)).join('')}`).join('')
    if (group) return sections
    return `<details class="chapter" ${i===0 && items.length<=4 ? 'open':''}><summary>${icon('chevron-right',17)}
      ${esc(name)}<small>${items.length} 份资料</small></summary>${sections}</details>`
  }).join('')
  const tabs = id==='InfraTech' && !group && db.articles.length ? `<nav class="tabs" aria-label="InfraTech 资料类型">
    <a href="#course/InfraTech" ${online?'':'aria-current="page"'}>课程资料 · ${docs.length}</a>
    <a href="#articles" ${online?'aria-current="page"':''}>在线文章 · ${db.articles.length}</a>
    </nav>` : ''
  const subtitle=online ? '按原目录的主题整理。文章在知乎打开，配套练习可直接在本站阅读。' :
    group ? course.name+' · '+(groups[0]?.[1].length || 0)+' 份资料' : course.intro
  return `${head}<p class="sub">${esc(subtitle)}</p>
    <div class="actions">
    ${overview ? `<a class="primary" href="${readLink(overview.id)}">${icon('book-open',16)} 阅读原始目录</a>` : ''}
    <a class="btn" href="https://github.com/${repo}/tree/${rev}" target="_blank" rel="noopener noreferrer">${icon('external-link',15)} 原仓库</a>
    ${id === 'InfraTech' ? '<a class="btn" href="#viewer">3D 模型对比</a><a class="btn" href="#models">模型图集</a>' : ''}
    ${group ? `<a class="btn" href="${routeLink(id)}">全部章节</a>` : ''}
    <button class="btn" data-search="${online?'articles':id}">${icon('search',16)} ${online?'搜文章标题':'搜本课程'}</button>
    </div>
    <div class="chapters">${!group ? `<div class="chapter-tools">${tabs}<button data-expand>展开全部</button></div>`:''}${online?articles():menu}</div>`
}

function collection(route, filter) {
  const library = books()
  const field = 'source'
  const options = [...splitBy(library,field)]
  const list = filter ? library.filter(d=>d[field]===filter) : library
  return `<div class="collection-head"><h1>${pages[route]}<small>${library.length}</small></h1>
    <button class="btn" data-search="notebook">${icon('search',16)} 搜索${pages[route]}</button></div>
    <p class="sub">按单元格阅读原文、代码与已保存的输出。阅读时不会执行代码。</p>
    <div class="filters"><a href="#${route}" class="${!filter?'selected':''}">全部</a>${options.map(([v,ds])=>
      `<a href="#${route}/${encodeURIComponent(v)}" class="${filter===v?'selected':''}">${esc(courses[v]?.name || v)} <small>${ds.length}</small></a>`).join('')}</div>
    <div class="results-list">${[...splitBy(list,field)].map(([v,ds])=>`${sectionTitle(courses[v]?.name || v)}
    ${ds.map(d=>row(d,true)).join('')}`).join('')}</div>`
}

function models() {
  const docs = db.items.filter(d => d.kind==='model')
  return `<div class="collection-head"><h1>模型架构</h1><a href="#viewer" class="primary">${icon('box',16)} 3D 模型对比</a></div>
    <p class="sub">${docs.length} 份模型介绍，打开模型可放大查看架构图和模块说明。</p>
    ${docs.map(d=>row(d)).join('') || empty('未找到模型资料')}`
}

function personalize(route) {
  const list = (route==='saved' ? [...saved].reverse() : recent).map(k=>db.byId.get(k)).filter(Boolean)
  return `<h1>${pages[route]}</h1><p class="sub">仅保存在当前浏览器。</p>${list.map(d=>row(d,true)).join('') ||
    empty(route==='saved'?'还没有收藏':'还没有阅读记录',route==='saved'?'<p>在文章标题旁点击书签即可收藏。</p>':'')}`
}

function theme(dark) {
  document.documentElement.dataset.theme = dark?'dark':'light'
  storage('theme',dark?'dark':'light')
}
function parseHash() {
  const [path, query] = location.hash.slice(1).split('?')
  const [name, ...parts] = path.split('/').map(part=>{
    try { return decodeURIComponent(part) } catch { return part }
  })
  return [name || 'home',parts,new URLSearchParams(query)]
}

// Attach transient view state to the entry being left, including repeated visits to the same URL.
function rememberView(link) {
  const search=searchPosition()
  if(search) search.link=link
  history.replaceState({
    y:window.scrollY,
    chapters:$$('.chapter',main).map(el=>el.open),
    search
  },'')
}

function restoreView(state) {
  if(!state) return
  if(state.chapters?.length) {
    const chapters=$$('.chapter',main)
    chapters.forEach((el,i)=>el.open=state.chapters[i])
    const expand=$('[data-expand]',main)
    if(expand) expand.textContent=chapters.every(el=>el.open)?'收起全部':'展开全部'
  }
  window.scrollTo(0,state.y)
  if(state.search) openSearch(state.search.category,state.search)
}

async function render() {
  const state=history.state
  $('#drawer').close()
  $('#search').close()
  $('#zoom').close()
  const [route,parts,params] = parseHash()
  const id = parts.join('/')
  if(current && route==='read' && current.id===id && $('#article') && !params.has('q')) {
    showSection(params.get('section'))
    if(state) restoreView(state)
    return
  }
  pending?.abort()
  pending = new AbortController()
  const {signal} = pending
  current = route==='read' ? db.byId.get(id) : null
  activeSource = current?.source || (route==='course'?parts[0]:route==='articles'?'InfraTech':'')
  activeGroup = current?.group || (route==='course'?parts[1]:'')
  const crumbs = []
  if(courses[activeSource]) {
    crumbs.push(crumb('课程目录','#home'),crumb(source(activeSource),routeLink(activeSource)))
    if(route==='articles') crumbs.push(crumb('在线文章'))
    if(activeGroup) crumbs.push(crumb(activeGroup,routeLink(activeSource,activeGroup)))
    if(current) crumbs.push(crumb(current.title))
  } else {
    crumbs.push(crumb(pages[route] || '资料',parts.length?'#'+route:null))
    if(route==='paths' && parts.length) crumbs.push(crumb(db.topics[Number(id)-1]?.title || ''))
  }
  header(route,crumbs)
  highlightNav(route)
  main.className = route === 'home' ? 'overview' : route === 'viewer' ? 'viewer' : 'page'
  let content
  switch(route) {
    case 'home': content = home(); break
    case 'course': content = course(activeSource,activeGroup); break
    case 'articles': content = course('InfraTech',null,true); break
    case 'paths': content = paths(id); break
    case 'notebooks': content = collection(route,id); break
    case 'models': content = models(); break
    case 'recent': case 'saved': content = personalize(route); break
    case 'viewer':
      content = `<iframe src="${viewerURL}" title="交互式三维模型架构对比" allowfullscreen></iframe>`
      break
    case 'read':
      if(current) {
        const actions=`<div class="actions">
          <button class="btn" data-retry>重试</button>
          <a class="text-link" href="${sourceURL(id)}" target="_blank" rel="noopener noreferrer">在 GitHub 上打开原文 ${icon('external-link',15)}</a>
        </div>`
        main.innerHTML = `<div class="pending"><p role="status">正在读取资料…</p>${actions}</div>`
        window.scrollTo(0,0)
        try {
          const data = await readDoc(current, signal)
          if(signal.aborted) return
          viewDoc(current, data, saved.has(id), params)
          recent = [id,...recent.filter(k=>k!==id)].slice(0,60)
          storage('recent', recent)
          restoreView(state)
          return
        } catch {
          if(signal.aborted) return
          content = empty('暂时无法读取这份资料',actions)
          break
        }
      }
      content = empty('没有找到这份资料',`<p>当前版本未收录这个路径。</p>
        <div class="actions"><button class="btn" data-search>搜索资料</button>
        ${Object.hasOwn(courses,parts[0]) ? `<a class="text-link" href="${routeLink(parts[0])}">返回 ${courses[parts[0]].name} 目录</a>` : ''}</div>`)
      break
    default: content = empty('没有找到这份资料')
  }
  main.innerHTML = content
  main.focus({preventScroll:true})
  if(state) restoreView(state)
  else window.scrollTo(0,0)
}

document.addEventListener('click', event => {
  const el = event.target.closest('a,button')
  if(!el) return
  if(el.matches('a[href^="#"]') && !event.metaKey && !event.ctrlKey) {
    if(el.hash!==location.hash) rememberView(el.hash)
    $('#drawer').close()
    $('#search').close()
    if(el.hash === location.hash) {
      if(el.hash.startsWith('#read/')) showSection(parseHash()[2].get('section'))
      else scrollTo(0,0)
    }
  } else if (el.hasAttribute('data-retry')) {
    render()
  } else if (el.hasAttribute('data-reload')) {
    location.reload()
  } else if (el.hasAttribute('data-menu')) {
    if(narrow.matches) $('#drawer').showModal()
    else document.body.classList.toggle('collapsed')
  } else if (el.hasAttribute('data-theme-switch')) {
    const dark = document.documentElement.dataset.theme !== 'dark'
    theme(dark)
    el.innerHTML = icon(dark ? 'sun' : 'moon')
    el.title = dark?'切换到浅色':'切换到深色'
    el.setAttribute('aria-label',el.title)
  } else if (el.hasAttribute('data-search')) openSearch(el.dataset.search,el.dataset.query?{query:el.dataset.query}:null)
  else if (el.hasAttribute('data-expand')) {
    const open = el.textContent === '展开全部'
    $$('.chapter').forEach(d=>d.open=open)
    el.textContent = open ? '收起全部' : '展开全部'
  } else if (el.hasAttribute('data-save')) {
    if(saved.has(current.id)) saved.delete(current.id)
    else saved.add(current.id)
    storage('saved',[...saved])
    el.setAttribute('aria-pressed',saved.has(current.id))
    el.title = saved.has(current.id)?'取消收藏':'收藏'
    el.setAttribute('aria-label',el.title)
    el.innerHTML = icon(saved.has(current.id)?'bookmark-check':'bookmark')
  }
})

async function boot() {
  theme(storage('theme') === 'dark')
  const [catalog,topics]=await Promise.all([getJSON('data/catalog.json'),getJSON('data/paths.json')])
  Object.assign(db,catalog,{topics})
  db.items = db.docs
  db.byId = new Map(db.items.map(d=>[d.id,d]))
  buildNav()
  setupSearch()
  window.addEventListener('hashchange',render)
  await render()
}
boot().catch(e=>{
  console.error(e)
  main.innerHTML = '<div class="pending"><p>资料库暂时不可用，请检查网络。</p><button class="btn" data-reload>重试</button></div>'
})
