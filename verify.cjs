const fs=require('fs'),crypto=require('crypto')
for(const [file,sha] of Object.entries({
 'app.asar':'4225ee68b50d30f460346a3e965ad99814b4c04bb6eff7f99ba91e80ebe6ca04',
 'webapp.asar':'f3a5b23b18bd183949a1b66dc06c2e8e00c90654afc7fa35582b458a0466df14'
}))if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==sha)throw Error('Wrong Element build: '+file)
