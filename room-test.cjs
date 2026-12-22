// Run only from the isolated build directory with stage/ and runs/.
const assert=require('node:assert/strict')
const fs=require('fs'),{spawn}=require('child_process')
const folder=process.cwd()+'/runs/'+Date.now()
fs.mkdirSync(folder)
const log=fs.openSync(folder+'/electron.log','w')
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE
const proc=spawn(process.env.PRO_TEST_EXE || (process.platform==='win32'?'./stage/Element Pro.exe':'./stage/element-pro'),['--profile-dir',folder,'--remote-debugging-port=0','--host-resolver-rules=MAP * ~NOTFOUND','--disable-gpu'],{env,stdio:['ignore',log,log]})
const wait=t=>new Promise(r=>setTimeout(r,t))
const stop=setTimeout(()=>{proc.kill();process.exit(2)},50000)
;(async()=>{
let port
for(let j=0;j<150&&!port;j++){try{port=fs.readFileSync(folder+'/DevToolsActivePort','utf8').split('\n')[0]}catch{await wait(100)}}
if(!port)throw Error('No isolated target')
await wait(400);const pages=async()=>await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()
let page
for(let j=0;j<145&&!page;j++){page=(await pages()).find(p=>p.url.startsWith('vector:'));await wait(100)}
if(!page)console.log((await pages()).map(p=>p.url.slice(0,60)))
const ws=new WebSocket(page.webSocketDebuggerUrl)
let id=0, pending={}
ws.onmessage=e=>{let v=JSON.parse(e.data);if(v.method==="Fetch.requestPaused"){cmd("Fetch.fulfillRequest",{requestId:v.params.requestId,responseCode:200,responseHeaders:[{name:"Access-Control-Allow-Origin",value:"*"},{name:"Access-Control-Allow-Headers",value:"authorization,content-type"},{name:"Content-Type",value:"application/json"}],body:Buffer.from(JSON.stringify({content_uri:"mxc://example.test/sample"})).toString("base64")});return}if(v.id)pending[v.id](v.result);else if(v.method==='Runtime.exceptionThrown')console.log('ERROR',v.params.exceptionDetails.exception?.description?.slice(0,76))}
await new Promise(r=>ws.onopen=r)
function cmd(method,params={}){return new Promise(r=>{pending[++id]=r;ws.send(JSON.stringify({id,method,params}))})}
await cmd('Runtime.enable')
await cmd("Fetch.enable",{patterns:[{urlPattern:"https://example.test/*upload*"}]})
const run=async expression=>{const x=await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description);return x.result.value}
for(let i=0;i<95;i++){if(await run("document.body.innerText.includes(\"Sign in\")"))break;await wait(100)}
console.log(await run('[location.origin,typeof roomDesktop,typeof roomWindows,document.body.innerText.slice(0,80)]'))
await exercise({run,wait,cmd,pages})
ws.close()
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{clearTimeout(stop);proc.kill();setTimeout(()=>process.exit(process.exitCode||0),300)})

async function exercise({run,wait,pages,cmd}){
 console.log(await run('('+async function demo(){
 const me='@demo:example.test', peer='@agent:example.test'
 window.logs=[];for(let k of ["error","warn"])console[k]=(...a)=>logs.push(a.map(String).join(" ").slice(0,145));window.sent=[];window.err=[];window.mockPaths=[]
 const orig=window.fetch
 let pub={},changed=false;let n=0, seq=0, echo={}
 function ev(type,content,state_key,sender=peer){
   return {type,content,state_key,sender,origin_server_ts:Date.now(),event_id:'$event'+ ++n}
 }
 function room(id){
   const state=[ev('m.room.create',{creator:me,room_version:'10'},'',me),ev('m.room.name',{name:id},''),ev('m.room.member',{membership:'join',displayname:'Demo'},me,me),ev('m.room.member',{membership:'join',displayname:'Bot'},peer)]
   return {state:{events:state},timeline:{events:[ev('m.room.message',{msgtype:'m.text',body:'Hello '+id})],limited:false,prev_batch:'zero'},account_data:{events:[]},ephemeral:{events:[]},unread_notifications:{}}
 }
 const oldOpen=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(method,url,...args){if(String(url).includes("/upload"))logs.push("fixture upload xhr");return oldOpen.call(this,method,url,...args)}
 window.fetch=async (url,opts={})=>{
   const raw=url.url||String(url)
   if(!/^https?:/.test(raw))return orig(url,opts)
   let u=decodeURIComponent(new URL(raw).pathname)
   mockPaths.push(u)
   let body={},status=200
   if(u.endsWith('/versions'))body={versions:['v1.11','v1.12','v1.13'],unstable_features:{}}
   else if(u.endsWith('/sync')){
     if(seq)await new Promise(r=>setTimeout(r,320))
     let join=seq?echo:{'!one:example.test':room('Alpha'),'!two:example.test':room('Bravo')}
     echo={}
     body={next_batch:'s'+ ++seq,rooms:{join,leave:{},invite:{}},presence:{events:[]},account_data:{events:[]},to_device:{events:[]},device_lists:{changed:changed?[me]:[],left:[]},device_one_time_keys_count:{signed_curve25519:50}}
   }else if(u.endsWith("/upload")&&u.includes("/media/"))body={content_uri:"mxc://example.test/synthetic"}
   else if(u.endsWith("/filter"))body={filter_id:'1'}
   else if(u.includes('/send/')){
     let id=u.split('/rooms/')[1].split('/')[0],data=JSON.parse(opts.body||await url.clone().text())
     sent.push([id,data.body])
     let event=ev('m.room.message',data,undefined,me)
     event.unsigned={transaction_id:u.split('/').pop()}
     body={event_id:event.event_id}
     echo[id]={timeline:{events:[event,ev('m.room.message',{msgtype:'m.text',body:'Ack '+data.body})]}}
   }else if(u.endsWith('/messages'))body={chunk:[],start:'zero'}
   else if(u.endsWith('/members'))body={chunk:[]}
   else if(u.endsWith('/devices'))body={devices:[{device_id:'DEMO'}]}
   else if(u.endsWith('/capabilities'))body={capabilities:{}}
   else if(u.endsWith('/keys/query'))body={device_keys:{},...pub,failures:{}}
   else if(u.endsWith('/keys/upload')){
     const req=JSON.parse(opts.body||'{}')
     if(req.device_keys)pub.device_keys={[me]:{DEMO:req.device_keys}}
     body={one_time_key_counts:{signed_curve25519:50}}
   }else if(u.endsWith('/keys/device_signing/upload')){
     const req=JSON.parse(opts.body||'{}')
     for(const k of ['master_key','self_signing_key','user_signing_key'])if(req[k])pub[k+'s']={[me]:req[k]}
     changed=true
   }else if(u.endsWith('/keys/signatures/upload'))body={failures:{}}
   else if(u.endsWith('/whoami'))body={user_id:me,device_id:'DEMO'}
   else if(u.endsWith('/login'))body={flows:[{type:'m.login.password'}]}
   else if(u.includes("account_data"))body={}
   else if(u.endsWith("room_keys/version")&&opts.method==="POST")body={version:"1"}
   else if(u.includes("auth_metadata")||u.includes('dehydrated_device')||u.includes('room_keys')||u.includes('account_data')||u.includes('.well-known')){status=404;body={errcode:'M_NOT_FOUND',error:'not found'}}
   const rsp=Response.json(body,{status});Object.defineProperty(rsp,"url",{value:raw});return rsp
 }
 let el=document.querySelector('#matrixchat *')||document.body.firstElementChild
 let node=el?.[Object.keys(el).find(k=>k.startsWith('__reactFiber'))]
 while(node && !node.stateNode?.onRegisterFlowComplete)node=node.return
 if(!node)return [document.body.innerHTML.slice(0,380),el?.outerHTML.slice(0,100),Object.keys(el||{})]
 node.stateNode.onRegisterFlowComplete({userId:me,deviceId:'DEMO',homeserverUrl:'https://example.test',accessToken:'test-only',guest:false}).catch(e=>err.push(e.message))
 return 'started'
}.toString()+')()'))
for(let i=0;i<90;i++){if(await run('document.querySelectorAll(".mx_RoomListItemView").length===2'))break;await wait(100)}
await run("window.wins=[];window.open=new Proxy(window.open,{apply(t,ctx,args){let w=Reflect.apply(t,ctx,args);wins.push(w);return w}});true")
console.log(await run(`window.rows=()=>Array.from(document.querySelectorAll('.mx_RoomListItemView'));window.dbl=n=>{const el=rows().find(e=>e.innerText.includes(n));for(const detail of [1,2])el.dispatchEvent(new MouseEvent('click',{bubbles:true,detail}))};dbl('Alpha');rows().map(x=>x.innerText.slice(0,30))`))
await wait(580)
console.log(await run(`dbl('Alpha');rows().find(e=>e.innerText.includes('Bravo')).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,button:2,clientX:170,clientY:246}));wins.length`))
await wait(350)
console.log(await run(`[...document.querySelectorAll('[role=menuitem]')].map(i=>i.innerText)`))
console.log(await run(`(()=>{const el=Array.from(document.querySelectorAll('[role=menuitem]')).find(i=>/Open in new window|在独立窗口打开/.test(i.innerText));el?.click();return Boolean(el)})()`))
await wait(680)
assert.deepEqual(await run("wins.map(w=>w.document.title)"),['Alpha — Element Pro','Bravo — Element Pro'])
assert.deepEqual(await run("wins.map(w=>w.document.querySelector('[data-testid=event-tile-slot-avatar]')?.textContent)"),['A','B'])
assert.deepEqual(await run("wins.map(w=>w.document.querySelector('.mx_DisambiguatedProfile_displayName')?.textContent)"),['Alpha','Bravo'])
async function checkPlaceholder(){
    for(let attempt=0;attempt<10;attempt++){
        const visible=await run(`wins.filter(w=>!w.closed).map(w=>{
            const input=w.document.querySelector('.mx_SendMessageComposer [contenteditable=true]')
            const hint=w.getComputedStyle(input.firstElementChild,'::before')
            const line=parseFloat(w.getComputedStyle(input).lineHeight)
            return input.offsetHeight >= line && parseFloat(hint.height)>=line &&
                hint.content.includes(input.getAttribute('aria-label')) && input.scrollHeight<=input.clientHeight+1
        })`)
        if(visible.every(Boolean)||attempt===9){
            assert.deepEqual(visible,[true,true])
            return
        }
        await wait(100)
    }
}
await checkPlaceholder()
const talk=async (title,body)=>{
 const page=(await pages()).find(p=>p.title.startsWith(title))
 const socket=new WebSocket(page.webSocketDebuggerUrl)
 await new Promise(r=>socket.onopen=r)
 let i=0
 const send=(method,params)=>new Promise(r=>{socket.onmessage=e=>{let v=JSON.parse(e.data);if(v.id===i)r(v.result)};socket.send(JSON.stringify({id:++i,method,params}))})
 await send('Page.bringToFront',{})
 await send('Runtime.evaluate',{expression:'document.querySelector("[contenteditable=true]").focus()'})
 await wait(130)
 await send('Input.insertText',{text:body})
 await wait(160)
 assert.equal(await run(`wins.find(w=>!w.closed&&w.document.title.startsWith('${title}')).document.querySelector('[contenteditable=true]').innerText`),body)
 if(!body.startsWith('draft'))for(let type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13})
 await wait(850)
 socket.close()
}
await talk('Alpha','red-001')
await talk('Bravo','blue-002')
await checkPlaceholder()

assert.deepEqual(await run('sent'),[['!one:example.test','red-001'],['!two:example.test','blue-002']])
assert.deepEqual(await run("wins.map(w=>w.document.body.innerText.match(/Ack [a-z]+-[0-9]+/g))"),[['Ack red-001'],['Ack blue-002']])
await run("wins[0].document.querySelector('#pro-pin').click();true")
assert.equal(await run("wins[0].document.querySelector('#pro-pin').getAttribute('aria-pressed')"),'true')
await run("wins[0].document.querySelector('#pro-pin').click();true")
await run(`let a=wins[0];a.focus();const target=a.document.querySelector('[contenteditable=true]');target.focus();const dt=new a.DataTransfer();dt.items.add(new a.File(['abc'],'room-demo.txt',{type:'text/plain'}));target.dispatchEvent(new a.ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt}));true`)
await wait(500)
assert.deepEqual(await run("wins.map(w=>!!w.document.querySelector('.mx_Dialog'))"),[true,false])
console.log(await run(`Array.from(wins[0].document.querySelectorAll('.mx_Dialog button,.mx_Dialog [role=button]')).find(e=>e.textContent=='Upload')?.click();true`))
await wait(900)
assert.deepEqual(await run("sent.at(-1)"),['!one:example.test','room-demo.txt'])
await talk('Alpha','draft-一')
await run("wins[0].close();true")
await wait(600)
assert.equal(await run("wins[0].closed && !wins[1].closed"),true)
await run("dbl('Alpha');true")
await wait(740)
assert.equal(await run("wins[2].document.querySelector('[contenteditable=true]').innerText"),'draft-一')
await run("rows().find(e=>e.innerText.includes('Bravo')).click();true")
await wait(600)
assert.equal(await run("document.querySelector('.mx_RoomView').innerText.includes('Bravo')"),true)
assert.equal(await run("wins[2].document.body.innerText.includes('Hello Alpha')"),true)
assert.equal(await run("document.querySelector('.mx_RoomView .mx_DisambiguatedProfile_displayName')?.textContent"),'Bravo')
console.log('PASS: two rooms, reuse, menu, independent send and echo, pin, upload, close, draft and main navigation')
}
