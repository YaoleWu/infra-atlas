import { asset, db, getJSON } from './ui.js'

export const viewerURL='https://calvinxky.github.io/InfraTech/3d_models/'

function notebook(text) {
  const join = v => Array.isArray(v) ? v.join('') : (v || '')
  return JSON.parse(text).cells.map(c=>{
    const outputs=[]
    for(const output of c.outputs || []) {
      const data=output.data || {}
      const picture=['image/png','image/jpeg','image/svg+xml'].find(key=>data[key])
      if(picture) outputs.push({type:picture,text:join(data[picture])})
      else if(data['text/html'] && !/<script/i.test(join(data['text/html']))) {
        outputs.push({type:'html',text:join(data['text/html'])})
      } else {
        const saved=join(output.text || data['text/plain'] || output.traceback)
        const fallback=data['text/html'] ? '此输出含脚本。可在可信的 Notebook 环境中查看原始交互内容。' : ''
        if(saved || fallback) outputs.push({type:'text',text:saved.replace(/\x1b\[[\d;]*m/g,'') || fallback})
      }
    }
    return {kind:c.cell_type,text:join(c.source),count:c.execution_count,outputs}
  })
}

export async function readDoc(doc, signal) {
  const related = [...new Set(db.topics.filter(t=>t.ids.includes(doc.id))
    .flatMap(t=>t.ids).filter(k=>k!==doc.id))]
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),25000)
  signal.addEventListener('abort',()=>controller.abort(),{once:true})
  try {
    const response=await fetch(asset(doc.id),{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
    if(!response.ok) throw new Error('Upstream HTTP '+response.status)
    const text=await response.text()
    if(doc.kind==='notebook') return {related,cells:notebook(text)}
    const lang={py:'python',cpp:'cpp',cu:'cpp',c:'c',h:'c',hpp:'cpp',sh:'bash'}
    return {related,text,language:lang[doc.id.split('.').pop()]}
  } finally {
    clearTimeout(timer)
  }
}

const flat=s=>s.toLowerCase().replace(/[\s_-]+/g,'')
function keywords(q) {
  const terms=q.toLowerCase().match(/[a-z][a-z0-9+#]{1,31}|[\u4e00-\u9fff]+/g)||[]
  return terms.flatMap(t=>/^[a-z]/.test(t) ? [t] : Array.from(t.slice(1),(_,i)=>t.slice(i,i+2)))
}

let index
export async function searchDocs(query, signal) {
  // Load the inverted index only on first search. The document list works without it.
  if(!index) index=getJSON('data/keywords.json').catch(()=>{index=null;return null})
  const postings=await index
  if(signal.aborted) return []
  const words=query.split(/\s+/).map(flat).filter(Boolean).slice(0,10)
  if(!words.length) return []
  const lookup=words.map(w=>keywords(w).map(token=>new Set(postings?.[token] instanceof Array?postings[token]:[])))
  const results=[]
  for(const [i,doc] of db.items.entries()) {
    const name=flat(doc.title)
    const path=flat(doc.id+' '+doc.group+' '+doc.section)
    const titleMatch=words.every(w=>name.includes(w))
    if(!words.every((w,k)=>name.includes(w)||path.includes(w)||(lookup[k].length && lookup[k].every(set=>set.has(i))))) continue
    const score=(name.includes(flat(query))?90:titleMatch?60:0)+
      words.reduce((s,w)=>s+(name.includes(w)?15:0)+(path.includes(w)?5:0),0)
    const snippet=[doc.section,doc.id.slice(doc.source.length+1)].filter(Boolean).join(' · ')
    results.push({id:doc.id,snippet,score})
  }
  return results.sort((a,b)=>b.score-a.score)
}
