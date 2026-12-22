const assert=require('node:assert/strict')
const w=new(require('jsdom').JSDOM)('<!doctype html><body></body>',{runScripts:'outside-only'}).window
w.eval(require('fs').readFileSync('dist/pro.js','utf8'))
const samples=[
 ['$x^2$',1],['$$E=mc^2$$',1],['\\(x\\)',1],['\\[x\\]',1],
 ['\\[\nx\n=\ny\n-\nz\n\\]',1],
 ['|a|b|\n|---|---|\n|\\(\\|x\\|\\)|1|',1],
 ['`$x$`\n\n```\n$x$\n```\n\n$x$',1],['$10 and $20',0]
]
for(const [s,n] of samples){
 w.document.body.innerHTML=w.proMath('',s)
 assert.equal(w.document.querySelectorAll('.katex-html').length,n,s)
}

const cached=w.proMath('', '$x^2$')
assert.equal(w.proMath('', '$x^2$'),cached)
assert.equal(w.proMath('data-mx-maths', '$x^2$'),'data-mx-maths')

async function checkCallCleanup() {
  const jobs = [], cleared = []
  const frame = w.document.createElement('iframe')
  frame.src = 'vector://vector/webapp/widgets/element-call/#?roomId=fixture'
  w.document.body.append(frame)
  const member = device => ({
    getContent: () => ({device_id:device,application:'m.call'}),
    getSender: () => 'me', getId: () => device, getStateKey: () => device
  })
  let current = member('desktop')
  const room = {currentState:{getStateEvents:(_,key)=>key?current:[current,member('phone')]}}
  const client = {getUserId:()=> 'me',getDeviceId:()=> 'desktop',getRoom:id=>id==='fixture'&&room,
    sendStateEvent:async (...args)=>cleared.push(args)}
  w.mxMatrixClientPeg = {get:()=>client}
  w.setTimeout = callback => jobs.push(callback)
  const close = () => w.dispatchEvent(new w.MessageEvent('message',{
    source:frame.contentWindow,data:{api:'fromWidget',action:'io.element.close'}}))
  close()
  assert.equal(jobs.length,1)
  await jobs.shift()()
  assert.equal(cleared.length,0)
  close()
  frame.remove()
  await Promise.resolve()
  current = member('replacement')
  await jobs.shift()()
  assert.equal(cleared.length,0)
  current = member('desktop')
  w.document.body.append(frame)
  close()
  frame.remove()
  await Promise.resolve()
  await jobs.shift()()
  assert.equal(cleared.length,1)
  assert.equal(cleared[0][3],'desktop')
  await Promise.resolve()
  jobs.length=0
  const parent=w.document.createElement('div')
  w.document.body.append(parent)
  parent.append(frame)
  frame.dispatchEvent(new w.Event('load'))
  parent.remove()
  await Promise.resolve()
  assert.equal(jobs.length,1)
  await jobs.shift()()
  assert.equal(cleared.length,2)
  console.log('call cleanup passed')
}
checkCallCleanup().catch(error=>{console.error(error);process.exitCode=1})

// Exercise the exact meter script included in the embedded call bundle.
{
  const win = new (require('jsdom').JSDOM)('<body></body>', {runScripts:'outside-only'}).window
  let tick, ended, selected, now = 0, amplitude = .1, connected
  win.setInterval = fn => { tick = fn; return 1 }
  win.performance.now = () => now
  win.MediaStream = class { constructor([track]) { this.track = track } }
  win.AudioContext = class {
    state = 'running'
    resume() { return Promise.resolve() }
    close() { return Promise.resolve() }
    createMediaStreamSource(stream) {
      connected = stream.track
      return { connect(){}, disconnect(){} }
    }
    createAnalyser() {
      return {disconnect(){},getFloatTimeDomainData(buffer){buffer.fill(amplitude)}}
    }
  }
  const meter = win.eval(require('fs').readFileSync('microphone.js','utf8')+';proMic')
  const input = {
    available$:{value:new Map([['a',{name:'USB'}],['b',{name:'Line'}]])},
    selected$:{value:{id:'a'}},
    select(id){selected=id;this.selected$.value={id}}
  }
  const makeTrack = deviceId => ({kind:'audio',mediaStreamTrack:{enabled:true,readyState:'live',getSettings:()=>({deviceId})}})
  const preview = makeTrack('a')
  const leave = meter.lobby({audioInput:input},[preview],true)
  tick()
  const panel = win.document.querySelector('#pro-microphone')
  const select = panel.querySelector('select')
  const status = () => panel.querySelector('small').textContent
  assert.equal(select.length,2)
  assert.equal(connected,preview.mediaStreamTrack)
  select.value='b'
  select.onchange()
  tick()
  assert.equal(selected,'b')
  assert.equal(status(),'设备未切换')
  const pub={track:makeTrack('b'),isMuted:false}
  meter.call({onEnd(fn){ended=fn}}, {audioInput:input}, {localParticipant:{getTrackPublication:()=>pub}})
  leave()
  tick()
  assert.equal(connected,pub.track.mediaStreamTrack)
  assert.equal(status(),'输入音量')
  amplitude=0
  now=5500
  tick()
  assert.equal(status(),'未检测到声音')
  pub.isMuted=true
  tick()
  assert.equal(status(),'已静音')
  ended()
  assert.equal(panel.hidden,true)
  const on={value:true}, live={value:{proTrack:()=>pub.track.mediaStreamTrack}}
  meter.observe({onEnd(fn){ended=fn}}, {audioInput:input}, live,on)
  tick()
  assert.equal(connected,pub.track.mediaStreamTrack)
  on.value=false
  tick()
  assert.equal(status(),"已静音")
  ended()
  assert.equal(panel.hidden,true)
  win.close()
  console.log('mic preview, switch, live track, silence, mute and cleanup passed')
}

function checkRoomPersona(){
 const store=new Map()
 const window={addEventListener:(_,fn)=>window.invalidate=fn,localStorage:{getItem:key=>store.get(key)??null}}
 require('node:vm').runInNewContext(require('fs').readFileSync('persona.js','utf8'),{window})
 const {member}=window.proPersona
 const room={roomId:'!r:x',name:'🟢 💬 Echo （GPT-5.4-mini）',client:{getUserId:()=>'@agent-self:x'},getMxcAvatarUrl:()=> 'mxc://x/room'}
 const m={roomId:room.roomId,userId:'@AGENT:x',name:'Bot',getMxcAvatarUrl:()=> 'mxc://x/bot'}
 const view=member(m,room)
 assert.equal(view.name,'Echo')
 assert.equal(view.getMxcAvatarUrl(),'mxc://x/room')
 assert.equal(view.userId,m.userId)
 assert.equal(m.getMxcAvatarUrl(),'mxc://x/bot')
 assert.equal(m.name,'Bot')
 assert.equal(member({...m,userId:'@agent-self:x'},room).name,'Bot')
 assert.equal(member({...m,userId:'@test:agent'},room).name,'Bot')
 assert.equal(member(m,{...room,getMxcAvatarUrl:()=>null}).getMxcAvatarUrl(),null)
 for(const [rules,enabled,expected] of [['@ag?nt:*',true,room.name],['bo*',true,room.name],['agent',false,'Bot'],['',true,'Bot']]){
   store.set('elementPro.roomPersona.v1',JSON.stringify({rules,enabled,simplify:false}))
   window.invalidate({key:null})
   assert.equal(member(m,room).name,expected)
 }
 console.log('room persona passed')
}
checkRoomPersona()
