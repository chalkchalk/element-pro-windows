import MarkdownIt from 'markdown-it'
import katex from 'katex'
import purifier from 'dompurify'
const md=new MarkdownIt({html:false,linkify:true}).disable('image')
const pairs={'$$':'$$','\\[':'\\]','\\(':'\\)','$':'$'}
// Protect math before block parsing (tables, Setext headings, lists).
function protect(src,env){
 const tag=env.tag
 let last=0,out=''
 const starts=/^ {0,3}(?:\x60{3,}|~{3,})[^\n]*|\x60+|\\[([]|\$\$?/gm
 for(let m;(m=starts.exec(src));){
  const at=m.index,open=m[0],a=starts.lastIndex
  if((src.slice(0,at).match(/\\+$/)?.[0].length||0)%2)continue
  const fence=/^ {0,3}(\x60{3,}|~{3,})/.exec(open)
  if(fence){
   const end=new RegExp('^ {0,3}'+fence[1][0]+'{'+fence[1].length+',}[ \\t]*$','gm')
   end.lastIndex=a
   if(!end.exec(src))break
   starts.lastIndex=end.lastIndex;continue
  }
  if(open[0]==='\x60'){
   const end=src.indexOf(open,a)
   if(end>=0)starts.lastIndex=end+open.length
   continue
  }
  if(open==='$'&&/\s/.test(src[a]))continue
  const close=pairs[open]
  let b=src.indexOf(close,a)
  while(b>=0&&src[b-1]==='\\'&&src[b-2]!=='\\')b=src.indexOf(close,b+1)
  if(b<=a||b-a>6000)continue
  const content=src.slice(a,b)
  if(open==='$'&&(/\s/.test(src[b-1])||/\d/.test(src[b+1])||content.includes('\n')))continue
  if(content.includes('\x60'))continue
  out+=src.slice(last,at)+tag+env.list.length+'!'
  env.list.push({content,markup:open})
  last=starts.lastIndex=b+close.length
 }
 return out+src.slice(last)
}
md.inline.ruler.before('text','protectedMath',(s,silent)=>{
 if(!s.src.startsWith(s.env.tag,s.pos))return false
 const id=/^(\d+)!/.exec(s.src.slice(s.pos+s.env.tag.length))
 if(!id)return false
 if(!silent)s.push('formula','',0).content=id[1]
 s.pos+=s.env.tag.length+id[0].length
 return true
})
md.renderer.rules.formula=(ts,i)=>'<span data-pro-index="'+ts[i].content+'"></span>'
// Bound retained output and drop it when the account session changes.
const mathCache=new Map()
let mathSize=0, mathSession
window.proMath=(html,raw)=>{
 try{
 if(!raw||raw.length>70000||!/\$|\\[([]/.test(raw)||html?.includes('data-mx-maths'))return html
 const session=window.mxMatrixClientPeg?.get()?.getUserId?.()
 if(session!==mathSession){mathCache.clear();mathSize=0;mathSession=session}
 if(mathCache.has(raw))return mathCache.get(raw)
 const env={list:[],tag:"!EP"+crypto.randomUUID()+"!"},str=md.render(protect(raw,env),env)
 if(!env.list.length||env.list.length>100)return html
 if(str.includes(env.tag))return html
 const box=document.createElement('div')
 box.innerHTML=purifier.sanitize(str,{USE_PROFILES:{html:true},FORBID_TAGS:['img','style']})
 let count=0
 for(const span of box.querySelectorAll('[data-pro-index]')){
 const t=env.list[Number(span.dataset.proIndex)]
 span.removeAttribute('data-pro-index')
 try{
 katex.render(t.content,span,{displayMode:['$$','\\['].includes(t.markup),trust:false,maxExpand:500,maxSize:20,strict:'ignore'})
 count++
 }catch{span.textContent=t.markup+t.content+pairs[t.markup]}
 }
 if(!count)return html
 const output=box.innerHTML
 const size=raw.length+output.length
 if(size<=128000){
  while(mathCache.size>=64 || mathSize+size>1000000){
   const first=mathCache.keys().next().value
   mathSize-=first.length+mathCache.get(first).length
   mathCache.delete(first)
  }
  mathCache.set(raw,output)
  mathSize+=size
 }
 return output
 }catch{return html}
}
document.title='Element Pro'

// A widget can close before its delayed leave reaches the homeserver.
function watchCallExit() {
  const type = 'org.matrix.msc3401.call.member'
  const callFrames = () => Array.from(document.querySelectorAll('iframe')).filter(frame =>
    frame.src.startsWith('vector://vector/webapp/widgets/element-call/'))
  const pending = new Set()
  window.addEventListener('message', event => {
    const message = event.data
    if (message?.api !== 'fromWidget') return
    const frame = callFrames().find(item => item.contentWindow === event.source)
    if (!frame) return
    if (!watched.has(frame)) watch(frame)
    if (['im.vector.hangup', 'io.element.close'].includes(message.action)) scheduleCleanup(frame)
  })

  // Observe direct children along the widget path only while a call exists.
  const watched = new WeakMap()
  function watch(frame) {
    if (frame?.tagName !== 'IFRAME' || !frame.src.startsWith('vector://vector/webapp/widgets/element-call/')) return
    watched.get(frame)?.disconnect()
    const observer = new MutationObserver(() => {
      observer.disconnect()
      if (frame.isConnected) track()
      else { watched.delete(frame); scheduleCleanup(frame) }
    })
    function track() {
      for (let parent=frame.parentNode;parent;parent=parent.parentNode)
        observer.observe(parent,{childList:true})
    }
    watched.set(frame,observer)
    track()
  }
  document.addEventListener('load', event=>watch(event.target), true)
  callFrames().forEach(watch)

  function scheduleCleanup(frame) {
    const url = new URL(frame.src)
    const hash = new URLSearchParams(url.hash.slice(1).replace(/^.*?\?/, ''))
    const roomId = url.searchParams.get('roomId') || hash.get('roomId')
    if (roomId) cleanupRoom(roomId)
  }

  function cleanupRoom(roomId, before = Infinity) {
    const client = window.mxMatrixClientPeg?.get()
    const room = roomId && client?.getRoom(roomId)
    if (!room) return
    for (const member of room.currentState.getStateEvents(type)) {
      const data = member.getContent()
      const id = member.getId()
      if (!id || (before !== Infinity && !(member.getTs() < before)) || pending.has(id) || member.getSender() !== client.getUserId() ||
          !data.device_id || data.device_id !== client.getDeviceId() || data.application !== 'm.call') continue
      pending.add(id)
      setTimeout(async () => {
        pending.delete(id)
        if (callFrames().length || window.mxMatrixClientPeg?.get() !== client) return
        const key = member.getStateKey()
        if (room.currentState.getStateEvents(type, key)?.getId() !== id) return
        try {
          await client.sendStateEvent(roomId, type, {}, key)
        } catch {
          console.warn('Element Pro could not clear the expired call membership')
        }
      }, 3500)
    }
  }

  // Recover only this desktop device's pre-launch memberships after a full restart.
  if (location.protocol === 'vector:') {
    const launched = performance.timeOrigin
    let attempts = 0
    const check = setInterval(() => {
      const client = window.mxMatrixClientPeg?.get()
      if (++attempts >= 60) clearInterval(check)
      if (client?.getSyncState() !== 'SYNCING' || callFrames().length) return
      clearInterval(check)
      for (const room of client.getRooms()) cleanupRoom(room.roomId, launched)
    }, 1000)
  }
}
watchCallExit()
