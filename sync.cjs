// Regenerate Windows from a reviewed local Element Pro Linux revision. No network access.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const git=(cwd,...args)=>require('node:child_process').execFileSync('git',args,{cwd})
const files='build.cjs desktop.cjs microphone.js persona.js pro.js room-main.mjs room-preload.cjs room-test.cjs room-windows.js test.cjs'.split(' ')
const [, , repo,ref='24687f87991a0c236684c0baaf0082fcadd57810',mode='--check']=process.argv
if(!repo || !['--write','--check'].includes(mode))throw Error('node sync.cjs <Linux checkout> [revision] [--check|--write]')
const revision=git(repo,'rev-parse','--verify','--end-of-options',ref+'^{commit}').toString().trim()
const work=fs.mkdtempSync(path.join(os.tmpdir(),'pro-sync-'))
try {
 for(const f of files)fs.writeFileSync(path.join(work,f),git(repo,'show',revision+':'+f))
 git(work,'apply','--no-index',path.join(__dirname,'windows.patch'))
 for(const f of files){
   const candidate=fs.readFileSync(path.join(work,f)),dest=path.join(__dirname,f)
   if(mode==='--write')fs.writeFileSync(dest,candidate)
   else if(!candidate.equals(fs.readFileSync(dest)))throw Error('Windows snapshot differs: '+f)
 }
 console.log('Windows adapter verified for '+revision)
}finally{fs.rmSync(work,{recursive:true,force:true})}
