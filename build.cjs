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
 add(path,s.replace(from,()=>to))
}
es.buildSync({entryPoints:['pro.js','node_modules/katex/dist/katex.min.css'],bundle:true,minify:true,outdir:'dist',outbase:'.',loader:{'.woff2':'dataurl','.woff':'dataurl','.ttf':'dataurl'}})
add('pro.js',fs.readFileSync('dist/pro.js'))
add('pro.css',fs.readFileSync('dist/node_modules/katex/dist/katex.min.css')+' .mx_EventTile_body .katex-display{overflow-x:auto;padding:4px 0}')
patch('index.html','<title>Element</title>','<title>Element Pro</title><link rel="stylesheet" href="pro.css"><script src="pro.js"></script>')
patch('bundles/32abfc3b1829f05b0efc/4806.js','let c,d=i.safeBody;return i.bodyHasEmoji','let c,d=i.safeBody;d=window.proMath(d,i.strippedBody);if(d!==i.safeBody)i.safeBody=d;return i.bodyHasEmoji')
let config=JSON.parse(as.extractFile('webapp.asar','config.json'))
config.brand='Element Pro';config.update_base_url=null;config.show_labs_settings=true;config.features={...config.features,feature_latex_maths:true}
add('config.json',JSON.stringify(config))
let j=Buffer.from(JSON.stringify(tree)),h=Buffer.alloc(16+Math.ceil(j.length/4)*4)
;[4,h.length-8,h.length-12,j.length].forEach((v,i)=>h.writeUInt32LE(v,4*i));j.copy(h,16)
fs.mkdirSync('release',{recursive:true});fs.writeFileSync('release/webapp.asar',Buffer.concat([h,b.subarray(start),...chunks]))
console.log(start,crypto.createHash('sha256').update(Buffer.concat([h,b.subarray(start),...chunks])).digest('hex'))
