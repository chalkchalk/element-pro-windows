const fs=require('fs'),as=require('@electron/asar'),es=require('esbuild'),crypto=require('crypto')
const b=fs.readFileSync('webapp.asar'),start=8+b.readUInt32LE(4),tree=JSON.parse(b.subarray(16,16+b.readUInt32LE(12)))
let chunks=[],offset=b.length-start
function add(path,data){
 let d=tree,parts=path.split('/'),name=parts.pop()
 for(let p of parts)d=d.files[p]
 data=Buffer.from(data)
 let hash=crypto.createHash('sha256').update(data).digest('hex')
 d.files[name]={size:data.length,offset:String(offset),integrity:{algorithm:'SHA256',hash,blockSize:4194304,blocks:[hash]}}
 chunks.push(data);offset+=data.length
}
function patch(path,from,to){
 let s=as.extractFile('webapp.asar',path).toString()
 if(s.split(from).length!==2)throw Error(path)
 add(path,windowsPatch(path.split("/").pop(),s.replace(from,()=>to)))
}
// Pinned webpack entry points: fail closed when an upstream anchor changes.
function windowsPatch(name,text) {
  function replace(marker,code) {
    if (text.split(marker).length!==2) throw Error("Room anchor: "+marker)
    text=text.replace(marker,()=>code)
  }
  if(name==='init.js'){
    replace('C.getOrCreateRoot().render(n)}}}', 'C.getOrCreateRoot().render(window.roomWindows.modal(e,n))}}}')
    replace('onClick:e.onOpenRoom,onFocus:e=>','onClick:ev=>window.roomWindows.click(ev,m.id,e.onOpenRoom),onFocus:e=>')
    replace('t.canCopyRoomLink&&(0,i.jsx)(d.D,{Icon:gg,',
      'window.roomDesktop&&!t.notification?.invited&&(0,i.jsx)(d.D,{Icon:gg,label:window.roomWindows.label(),onSelect:()=>window.roomWindows.open(t.id),onClick:e=>e.stopPropagation(),hideChevron:!0}),t.canCopyRoomLink&&(0,i.jsx)(d.D,{Icon:gg,')
  }
  if(name==='element-web-app.js'){
    replace('function QA(e){const t=', 'function QA(e){if(e==="pro-persona")return "房间人设";const t=')
    replace('o.push(new Ue.oz(Wi.v.Help,','o.push(new Ue.oz("pro-persona","房间人设",s.createElement(vd.A,null),s.createElement(window.proPersona.Settings,{react:s}),"ProPersona")),o.push(new Ue.oz(Wi.v.Help,')
    replace('sender:{member:(0,ii.VL)(this.props.useEventSenderSnapshot?', 'sender:{member:(0,ii.VL)(window.proPersona.member(this.props.useEventSenderSnapshot?')
    replace('})),hideSender:this.props.hideSender','}))),hideSender:this.props.hideSender')
    replace('getSenderSnapshot(){var e;const t=this.props.mxEvent.sender,','getSenderSnapshot(){var e;const t=window.proPersona.member(this.props.mxEvent.sender),')
    replace('Y.A,{member:e,size:i,viewUserOnClick:t.viewUserOnClick','Y.A,{member:window.proPersona.member(e),size:i,viewUserOnClick:t.viewUserOnClick')
    // Store pop-out drafts separately even if the same room is selected in the main pane.
    for (const prefix of ['fh','Hh']) {
      const anchor='get editorStateKey(){var e;let t='+prefix+'+this.props.room.roomId;'
      replace(anchor,anchor+'if(this.context?.roomViewStore?.lockedToRoomId)t="pro-window:"+t;')
    }
    replace('s.createElement(tf,null),s.createElement(ja,null),r)}}','s.createElement(tf,null),s.createElement(ja,null),r,window.roomWindows.host(s,b_,this._matrixClient))}}')
    replace('if(this.context.client)switch(e.action){case"message_sent":',
      'if(["post_sticker_message","picture_snapshot","reply_to_event",K.r.EditEvent,K.r.ComposerInsert,K.r.FocusAComposer,"scroll_to_bottom",K.r.FocusMessageSearch].includes(e.action)&&!window.roomWindows.accepts(this.props.roomId))return;if(this.context.client)switch(e.action){case"message_sent":')
    replace('if(!this.props.disabled)switch(e.action){case"reply_to_event":','if(!this.props.disabled&&window.roomWindows.accepts(this.context.roomViewStore?.lockedToRoomId))switch(e.action){case"reply_to_event":')
    replace('switch(e.action){case"reply_to_event":e.context===','if(!window.roomWindows.accepts(this.context.roomViewStore?.lockedToRoomId))return;switch(e.action){case"reply_to_event":e.context===')
  }
  if(name==='4806.js'){
    replace('C=(0,u.s)({userId:null==w?void 0:w.userId,member:w,forceHistorical:_}),I=',
      'current=(0,u.s)({userId:null==w?void 0:w.userId,member:w,forceHistorical:_}),C=w&&window.proPersona.isView(w)?w:current,I=')
    replace('M=(0,Ce.IW)(d),U=', 'M=(0,Ce.IW)(d).map(m=>window.proPersona.member(m,c)),U=')
    replace('F=g.createElement("span",null,T):M.length','F=g.createElement("span",null,M.find(m=>m.userId===T&&window.proPersona.isView(m))?.name||T):M.length')
    replace('let s=null;e.sender&&!c.A.getValue("lowBandwidth")&&(s=oe._V(e.sender,',
      'const persona=window.proPersona.member(e.sender,t);if(persona!==e.sender&&e.getType()!=="m.room.member")o=persona.name;let s=null;e.sender&&!c.A.getValue("lowBandwidth")&&(s=oe._V(persona,')
    replace('onDispatch(e){if(!this.lockedToRoomId||','onDispatch(e){if(this.lockedToRoomId&&([S.r.ViewHomePage,"view_welcome_page"].includes(e.action)||e.action===S.r.ViewRoom&&!e.room_id))return;if(!this.lockedToRoomId||')
    replace('case"reply_to_event":if(I.Ae.Thread!==e.context)','case"reply_to_event":if(window.roomWindows.accepts(this.lockedToRoomId)&&I.Ae.Thread!==e.context)')
    replace('this.initialFocus=document.activeElement}componentDidMount(){v.Ay.on(v.XM.Opened', 'this.initialFocus=window.roomWindows.doc().activeElement}componentDidMount(){v.Ay.on(v.XM.Opened')
    replace('let e=document.getElementById(k);return e||(e=document.createElement("div"),e.id=k,document.body.appendChild(e)),e',
      'const doc=window.roomWindows.doc();let e=doc.getElementById(k);return e||(e=doc.createElement("div"),e.id=k,doc.body.appendChild(e)),e')
    text=text.replaceAll('document.getSelection()', 'window.roomWindows.doc().getSelection()')
      .replaceAll('document.createRange()', 'window.roomWindows.doc().createRange()')
      .replaceAll(/document\.(add|remove)EventListener\("selectionchange",this.onSelectionChange\)/g,
        '(this.editorRef.current?.ownerDocument||window.roomWindows.doc()).$1EventListener("selectionchange",this.onSelectionChange)')
  }
  return text
}
for(const name of ['init.js','element-web-app.js']) {
  const file='bundles/32abfc3b1829f05b0efc/'+name
  add(file,windowsPatch(name,as.extractFile('webapp.asar',file).toString()))
}
es.buildSync({entryPoints:['pro.js','node_modules/katex/dist/katex.min.css'],bundle:true,minify:true,outdir:'dist',outbase:'.',loader:{'.woff2':'dataurl','.woff':'dataurl','.ttf':'dataurl'}})
const persona=fs.readFileSync('persona.js','utf8')
add('pro.js',persona+fs.readFileSync('dist/pro.js','utf8')+'\n'+fs.readFileSync('room-windows.js','utf8'))
add('pro.css',fs.readFileSync('dist/node_modules/katex/dist/katex.min.css')+' .mx_EventTile_body .katex-display{overflow-x:auto;padding:4px 0}')
patch('index.html','<title>Element</title>','<title>Element Pro</title><link rel="stylesheet" href="pro.css"><script src="pro.js"></script>')
patch('bundles/32abfc3b1829f05b0efc/4806.js','let c,d=i.safeBody;return i.bodyHasEmoji','let c,d=i.safeBody;d=window.proMath(d,i.strippedBody);if(d!==i.safeBody)i.safeBody=d;return i.bodyHasEmoji')
// Keep call hooks pinned to the verified upstream archive.
const widget = 'widgets/element-call/assets/index-DOlN1N3W.js'
let call = as.extractFile('webapp.asar', widget).toString()
function hook(marker, replacement) {
  if (call.split(marker).length !== 2) throw Error('Unexpected Element Call version: '+marker)
  call = call.replace(marker, () => replacement)
}
// 1.12.37 already publishes the legacy user:device identity and destroys room stores.
// Expose only the current LiveKit track to the local meter, across track replacements.
hook('p={source:o$e[n.source],kind:n.kind=', 'p={proTrack:()=>n.track?.mediaStreamTrack,source:o$e[n.source],kind:n.kind=')
hook('F5(e,w,i.audioInput,`microphone`,d),','proMic.observe(e,i,w,a.audio.enabled$),F5(e,w,i.audioInput,`microphone`,d),')
hook('F5(e,c,r.audioInput,`microphone`,o),','proMic.observe(e,r,c,n.audio.enabled$),F5(e,c,r.audioInput,`microphone`,o),')
hook('function Z$e(e){return e.getMembersWithMembership(nE.Join).concat(e.getMembersWithMembership(nE.Invite)).reduce(',
  'function Z$e(e){return e.getMembersWithMembership(nE.Join).concat(e.getMembersWithMembership(nE.Invite)).map(m=>window.proPersona.member(m,e)).reduce(')
add(widget, persona+fs.readFileSync('microphone.js','utf8')+';\n'+call)
let config=JSON.parse(as.extractFile('webapp.asar','config.json'))
config.brand='Element Pro';config.update_base_url=null;config.show_labs_settings=true;config.features={...config.features,feature_latex_maths:true}
add('config.json',JSON.stringify(config))
let j=Buffer.from(JSON.stringify(tree)),h=Buffer.alloc(16+Math.ceil(j.length/4)*4)
;[4,h.length-8,h.length-12,j.length].forEach((v,i)=>h.writeUInt32LE(v,4*i));j.copy(h,16)
fs.mkdirSync('release',{recursive:true});fs.writeFileSync('release/webapp.asar',Buffer.concat([h,b.subarray(start),...chunks]))
console.log(start,crypto.createHash('sha256').update(Buffer.concat([h,b.subarray(start),...chunks])).digest('hex'))
