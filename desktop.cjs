const fs=require('fs'),as=require('@electron/asar'),crypto=require('crypto')
const b=fs.readFileSync('app.asar'),start=8+b.readUInt32LE(4),tree=JSON.parse(b.subarray(16,16+b.readUInt32LE(12)))
let chunks=[],offset=b.length-start
function add(path,data){
 let d=tree,parts=path.split('/'),name=parts.pop()
 for(let p of parts)d=d.files[p]
 data=Buffer.from(data)
 let hash=crypto.createHash('sha256').update(data).digest('hex')
 d.files[name]={size:data.length,offset:String(offset),integrity:{algorithm:'SHA256',hash,blockSize:4194304,blocks:[hash]}}
 chunks.push(data);offset+=data.length
}
let p=JSON.parse(as.extractFile('app.asar','package.json'))
Object.assign(p,{productName:'Element Pro',name:'element-pro',electron_appId:'local.element.pro',electron_protocol:'io.element.pro'})
add('package.json',JSON.stringify(p))
add('lib/protocol.js',as.extractFile('app.asar','lib/protocol.js').toString().replace('const LEGACY_PROTOCOL = "element"','const LEGACY_PROTOCOL = "element-pro"'))
const handler = as.extractFile('app.asar','lib/webcontents-handler.js').toString()
const marker='webContents.setWindowOpenHandler((details) => {'
if(handler.split(marker).length!==2)throw Error('Desktop window handler changed')
add('lib/webcontents-handler.js',fs.readFileSync('room-main.mjs','utf8')+'\n'+handler.replace(marker,
    'protectChildren(webContents);\n    '+marker+'\n        const room = allowRoom(webContents,details); if(room)return room;'))
add('lib/preload.cjs',as.extractFile('app.asar','lib/preload.cjs').toString()+'\n'+fs.readFileSync('room-preload.cjs','utf8'))
let j=Buffer.from(JSON.stringify(tree)),h=Buffer.alloc(16+Math.ceil(j.length/4)*4)
;[4,h.length-8,h.length-12,j.length].forEach((v,i)=>h.writeUInt32LE(v,4*i));j.copy(h,16)
fs.mkdirSync('release',{recursive:true});fs.writeFileSync('release/app.asar',Buffer.concat([h,b.subarray(start),...chunks]))
console.log(start,crypto.createHash('sha256').update(Buffer.concat([h,b.subarray(start),...chunks])).digest('hex'))
