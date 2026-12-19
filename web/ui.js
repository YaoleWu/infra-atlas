export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
export const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
export const icon = (name, size = 18) => `<svg width="${size}" height="${size}" class="icon" aria-hidden="true"><use href="./vendor/icons.svg#${name}"/></svg>`
export const readLink = id => '#read/' + encodeURI(id).replaceAll('#','%23').replaceAll('?','%3F')
export const routeLink = (id, group) => '#course/' + id + (group ? '/' + encodeURIComponent(group) : '')
export function sourceURL(id, raw=false) {
  const [source,...parts]=id.split('/')
  const {repo,rev,prefix}=db.sources[source]
  const path=(db.byId.has(id) ? prefix : '')+parts.map(encodeURIComponent).join('/')
  return raw ? 'https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+path :
    'https://github.com/'+repo+'/blob/'+rev+'/'+path
}
export const asset = id => sourceURL(id,true)
export const db = {items: [], byId: new Map(), topics: []}
export function termPattern(query) {
  return query.replace(/[_-]/g,'').trim().split(/\s+/).filter(Boolean).slice(0,10)
    .map(s=>Array.from(s, c=>c.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')).join('[ _-]*')).join('|')
}
export const courses = {
  InfraTech: {name:'InfraTech', icon:'boxes', color:'orange', intro:'推理框架、模型架构与代码实践'},
  AIInfra: {name:'AIInfra', icon:'server', color:'blue', intro:'集群、分布式训练与推理加速'},
  'aisystem-docs': {name:'AI System', icon:'cpu', color:'violet', intro:'AI 芯片、编译器与框架原理'},
  'ai-infra-hpc': {name:'ai-infra-hpc', icon:'network', color:'teal', intro:'CUDA 编程、互联与集合通信'},
}
export const kinds = {
  article:['图文', 'file-text'], model:['架构图','workflow'],
  notebook:['Notebook','notebook-text'], code:['源代码','file-code-2']
}
export const source = id => courses[id]?.name || id
export const splitBy = (items, key) => {
  const groups = new Map()
  for(const item of items) {
    if(!groups.has(item[key])) groups.set(item[key], [])
    groups.get(item[key]).push(item)
  }
  return groups
}
export async function getJSON(url) {
  const controller = new AbortController()
  const timer = setTimeout(()=>controller.abort(),18000)
  try {
    const r = await fetch(url, {signal:controller.signal})
    if (!r.ok) throw new Error('读取失败')
    return await r.json()
  } finally {
    clearTimeout(timer)
  }
}
export const tool = (name, label, attrs = '') => `<button class="tool" aria-label="${label}" title="${label}" ${attrs}>${icon(name)}</button>`
export const typeIcon = doc => icon(kinds[doc.kind][1], 17)
export function storage(key, value) {
  try {
    const id = 'infra-atlas:' + key
    if(value !== undefined) localStorage.setItem(id, JSON.stringify(value))
    return JSON.parse(localStorage.getItem(id))
  } catch { return null }
}
export const row = (d, meta = false) => `<a class="row" href="${readLink(d.id)}">
  ${typeIcon(d)}
  <span class="row-title">${esc(d.title)}${meta ? `<small>${esc(source(d.source))} · ${esc(d.group)}</small>` : ''}</span>
  <small>${kinds[d.kind][0]}</small>${icon('chevron-right',15)}
</a>`
export const sectionTitle = (title, href, text = '查看全部') => `<div class="section-title"><h2>${esc(title)}</h2>${href ? `<a href="${href}">${text} ${icon('arrow-right',15)}</a>` : ''}</div>`
export function uniqueHeading(text) {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}_\- ]/gu,'').replace(/ +/g,'-')
}
