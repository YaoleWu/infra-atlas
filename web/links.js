import {asset, db, readLink, uniqueHeading} from './ui.js'

// Old links in the pinned course indexes. Resolve exact paths first, and only use
// a replacement when the target exists in the same course snapshot.
const renamed = new Map(Object.entries({
  'AIInfra/01AICluster/01Roadmap/03TrendSoft.md':'03TrendBaseSoft.md',
  'AIInfra/01AICluster/01Roadmap/04Develop1.md':'05Develop1.md',
  'AIInfra/01AICluster/02L0L1Base/06Others.md':'06Power.md',
  'AIInfra/01AICluster/02L0L1Base/06Others.pdf':'06Power.pdf',
  'AIInfra/03DockCloud/01Roadmap/images/00outline.png':'../images_src/00outline.png',
  'AIInfra/02StorComm/01Storage':'05StorforAI',
  'AIInfra/02StorComm/02Communicate':'03CollectComm',
  'AIInfra/02StorComm/03CommLibrary':'04CommLibrary',
  'AIInfra/05Infer/02SpeedUp':'02InferSpeedUp',
  'AIInfra/05Infer/03SchedSpeedUp':'03Dispatch',
  'AIInfra/05Infer/04LongSeq':'04LongInfer',
  'AIInfra/05Infer/05OutputSamp':'05Sampling',
  'AIInfra/05Infer/06Quantize':'06CompDistill',
  'AIInfra/06AlgoData/04VectorDB':'09VectorDB',
  'AIInfra/06AlgoData/05DataEngine':'07DataEngineer',
  'AIInfra/06AlgoData/06ChatGPT':'08Special/README_副本.md',
  'AIInfra/06AlgoData/07DeepSeek':'08Special',
  'AIInfra/06AlgoData/08NewModel':'../07Application/10NewModel',
  'AIInfra/06AlgoData/02MoE/07MOEGLaM_STMOE.pdf':'07GLaM_STMOE.pdf',
  'AIInfra/06AlgoData/08Special/20250203DeepSeekJanus.pdf':'20250203DS-Janus.pdf',
  'AIInfra/07Application/01Sample':'01AIAgent',
  'AIInfra/07Application/02AIAgent':'02MCP',
  'AIInfra/07News/06History':'../07Application/08History',
  'aisystem-docs/02Hardware06Domestic/07AscendBase.md':'09AscendSOC.md',
  'aisystem-docs/02Hardware06Domestic/08AscendCube.md':'10AscendCube.md',
  'aisystem-docs/images/01Introduction/01Present06.jpg':'01Present06.png',
  'aisystem-docs/images/03Compiler03Frontend/introduction03.png':'01Introduction03.png',
  'aisystem-docs/images/04Inference02Mobilenet/04Transformer03.png':'04Transformer03 .png',
  'AIInfra/06AlgoData/04ImageTextGenerat/images/06SD02.png':'04SD02.png'
}))

let lower
function resolveFile(path, label, doc) {
  if(!lower) {
    lower = new Map()
    for(const key of [...db.byId.keys(),...db.media]) {
      const folded=key.toLowerCase()
      lower.set(folded,lower.has(folded)?null:key)
    }
  }
  const dir=path.slice(0,path.lastIndexOf('/')+1)
  const candidates=[path]
  if(label.endsWith('.ipynb')) candidates.unshift(path+'/'+label,dir+label)
  if(renamed.has(path)) candidates.push(decodeURIComponent(new URL(renamed.get(path),'https://local.invalid/'+path).pathname.slice(1)))
  if(doc.source==='aisystem-docs') {
    candidates.push(path.replace(/^(aisystem-docs\/\d{2}[a-z]+)\/(\d{2})/i,'$1$2')
      .replace(/\.html$/,'.md')
      .replace(/images\/\d{2}[a-z]+\/(Architecture0\d\.png)$/i,'images/00Xmind/$1')
      .replace('/02cnn/02Cnn03.png','/02Cnn03.png')
      .replace(/03Compiler07CANN\/paradigm([1-4])\.png$/,'03Compiler07CANN/05Paradigm0$1.png'))
  }
  if(doc.source==='AIInfra') {
    // Published chapter URLs flatten the two leading directory components.
    const fixed=path.replace(/^(AIInfra\/\d\d[A-Za-z]+)(\d\d[^/]+\/)/,'$1/$2')
      .replace(/^AIInfra\/\.?01Basic\//,'AIInfra/06AlgoData/01Basic/')
      .replace('/notebook/','/').replace(/\/Practice(?=\d)/,'/CODE')
      .replace('/Code01Qwen3SFT.','/Code01DataRealtion.')
      .replace(/\/\.images\/|\/images\.\/|\/images\\/,'/images/')
      .replace('/02ParallelAdv/images/05.ZeRO','/01ParallelBegin/images/05.ZeRO')
    candidates.push(fixed)
    if(fixed.endsWith('.pdf')) candidates.push(dir+'origin/'+path.slice(dir.length))
  }
  for(const candidate of candidates) {
    for(const key of [candidate,candidate+'/README.md',candidate+'.md']) {
      if(db.byId.has(key)) return key
      if(db.downloads?.[key]) return db.downloads[key]
      const actual=lower.get(key.toLowerCase())
      if(actual) return actual
    }
  }
  // A few exercise links point to an old folder. Never guess between multiple matches.
  const file=label.endsWith('.ipynb') ? label : candidates.at(-1).split('/').pop()
  if(/^(?:code\d.+\.(?:md|ipynb)|.+\.(?:ipynb|cu))$/i.test(file)) {
    const matches=db.items.filter(d=>d.source===doc.source && d.id.endsWith('/'+file))
    if(matches.length===1) return matches[0].id
  }
}

const movedSections={
  'AIInfra/README.md':{
    '04-大模型训练':'04-分布式训练','05-大模型推理':'05-分布式推理'
  },
  'ai-infra-hpc/02hpc/05cuda/readme.md':{
    'gpu中的内存架构是什么':'内存模型','gpu与cpu的同步与内存屏障机制':'栅栏与屏障',
    '1-sp流处理器与寄存器文件register-file':'层级关系示意图','2-sm流式多处理器独享资源':'层级关系示意图',
    '1-l1缓存':'层级关系示意图','2-共享内存shared-memory':'共享内存shared-memory',
    '3-全局共享资源':'层级关系示意图','1-l2缓存':'层级关系示意图','2-全局内存global-memory':'全局内存global-memory'
  },
  'ai-infra-hpc/03link/08infiniband/rdma.md':{doorbell:'ib-doorbell'}
}

export function sectionKey(id,name) {
  const key=uniqueHeading(name)
  const moved=movedSections[id]
  return moved && Object.hasOwn(moved,key) ? moved[key] : key
}

// Show historical sources only as optional links after the pinned lookup fails.
const cudaRevision='1220c9ecddaf67faef6e164c9900efa2295faaf8'
const historicalSections=new Map([
  ['ai-infra-hpc/02hpc/05cuda/readme.md#4-其他内存类型补充',[cudaRevision,'4. 其他内存类型补充']],
  ['ai-infra-hpc/02hpc/05cuda/readme.md#总结与修正',[cudaRevision,'总结与修正']],
  ['ai-infra-hpc/03link/08infiniband/rdma.md#rocev1与rocev2性能的差异',
    ['9f95c58f950bcd8b6fbba29c05a3185b8642a137','RoCEv1 与 RoCEv2 性能的差异']]
])

export function historicalSection(id,key) {
  const entry=historicalSections.get(id+'#'+key)
  if(!entry) return
  const [rev,title]=entry
  const [course,...path]=id.split('/')
  return {title,url:'https://github.com/'+db.sources[course].repo+'/blob/'+rev+'/'+path.join('/')+'#'+encodeURIComponent(key)}
}

export function historicalSlide(id,raw) {
  if(id==='aisystem-docs/04Inference02Mobilenet/README.md' && raw==='./03Transform.pdf') {
    // Same Git blob as the former Sphinx download named 03Transform.pdf.
    return 'https://github.com/Infrasys-AI/aisystem-docs/blob/c91b3dbf94b8fcd7597e886d7890930ec45dbfda/04Inference02Mobilenet/03Transformer.pdf'
  }
}

export function localLink(url,doc,label) {
  let raw=url.trim()
  if(!raw) return null
  if(raw.startsWith('#')) return readLink(doc.id)+'?section='+encodeURIComponent(decodeURIComponent(raw.slice(1)))
  if(/^https?:\/\/calvinxky\.github\.io\/InfraTech\/3d_models\/?$/i.test(raw)) return '#viewer'
  if(doc.source==='aisystem-docs') raw=raw.replace(/^https:\/\/infrasys-ai\.github\.io\/aisystem-docs\//i,'/aisystem-docs/')
  if(doc.source==='ai-infra-hpc') raw=raw.replace(/^https:\/\/github\.com\/jinbooooom\/ai-infra-hpc\/(tree|blob)\/(main|master)\//i,'/ai-infra-hpc/')
  if(doc.source==='AIInfra') raw=raw.replace(/^https:\/\/infrasys-ai\.github\.io\/aiinfra-docs\//i,'/AIInfra/')
  if(/^(https?:|mailto:|\/\/)/i.test(raw)) return raw
  if(doc.source==='AIInfra' || doc.source==='aisystem-docs') raw=raw.replace(/\.html(?=#|$)/,'.md')
  if(raw.startsWith('/images/')) raw='.'+raw
  const target=new URL(raw,'https://local.invalid/'+doc.id)
  const path=decodeURIComponent(target.pathname).slice(1).replace(/\/$/,'')
  const key=resolveFile(path,label.trim(),doc)
  if(!key) {
    // The exported PNG is missing, but the matching code cell has its saved plot.
    if(doc.id==='AIInfra/05Infer/06CompDistill/Code01Precision.md' && path==='AIInfra/05Infer/06CompDistill/images/output_26_0.png') {
      const notebook='AIInfra/05Infer/06CompDistill/Code01Precision.ipynb'
      if(db.byId.has(notebook)) return readLink(notebook)+'?section=output-26-0'
    }
    if(path==='InfraTech/docs/Ascend_npu_910b_910c') {
      const {repo,rev}=db.sources.InfraTech
      return 'https://github.com/'+repo+'/tree/'+rev+'/'+path.slice('InfraTech/'.length)
    }
    return /^https?:/i.test(url) ? url : null
  }
  if(!db.byId.has(key)) return asset(key)
  return readLink(key) + (target.hash ? '?section='+encodeURIComponent(decodeURIComponent(target.hash.slice(1))) : '')
}
