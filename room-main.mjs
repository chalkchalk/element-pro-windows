// A single-use capability ties each about:blank child to the trusted desktop main frame.
import { screen as proScreen, app as proApp } from 'electron';
import { randomUUID as proId } from 'node:crypto';
import { readFileSync as readBounds, writeFileSync as saveBounds } from 'node:fs';
const pending = new Map(), children = new Map()
function trusted(e) {
    return e.sender === global.mainWindow?.webContents && e.senderFrame === e.sender.mainFrame &&
        e.senderFrame.url.startsWith('vector://vector/webapp/')
}
const file = () => path.join(proApp.getPath('userData'), 'room-windows.json')
let sizes
function bounds(key) {
    if (!sizes) {
        try { sizes = JSON.parse(readBounds(file(), 'utf8')) } catch { sizes = {} }
    }
    const rect = sizes?.[key]
    if (rect && ['x','y','width','height'].every(k => Number.isInteger(rect[k]))) {
        const a = proScreen.getDisplayMatching(rect).workArea
        const width = Math.min(a.width, Math.max(380, rect.width))
        const height = Math.min(a.height, Math.max(440, rect.height))
        return {width,height,x:Math.max(a.x,Math.min(rect.x,a.x+a.width-width)),y:Math.max(a.y,Math.min(rect.y,a.y+a.height-height))}
    }
    return {width:560,height:760}
}
ipcMain.on('pro-room:prepare',(e,key)=>{
    if (!trusted(e) || typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) { e.returnValue = null; return }
    const name = 'room-'+proId()
    pending.set(name,key)
    setTimeout(()=>pending.delete(name),3000)
    e.returnValue = name
})
ipcMain.on('pro-room:control',(e,name,op)=>{
    if (!trusted(e)) return
    const child = children.get(name)
    if (!child || child.isDestroyed()) return
    if (op==='focus') { if (child.isMinimized()) child.restore(); child.show(); child.focus() }
    if (op==='pin'||op==='unpin') child.setAlwaysOnTop(op==='pin')
    if (op==='close') child.close()
})
function protectChildren(wc) {
    const close = () => {
        pending.clear()
        for(const win of children.values()) if(!win.isDestroyed()) win.destroy()
    }
    wc.on('destroyed',close)
    wc.on('render-process-gone',close)
    wc.on('did-start-navigation',(_e,_url,inPlace,main)=>{ if(main&&!inPlace)close() })
    wc.on('did-create-window',(child,d)=>{
        const key = pending.get(d.frameName)
        if(!key || d.url!=='about:blank') return
        pending.delete(d.frameName)
        children.set(d.frameName,child)
        child.setMenu(null)
        child.webContents.setWindowOpenHandler(()=>({action:'deny'}))
        child.webContents.on('will-navigate',ev=>ev.preventDefault())
        child.webContents.on('will-attach-webview',ev=>ev.preventDefault())
        child.on('close',()=>{
            try {
                sizes[key]=child.getNormalBounds()
                saveBounds(file(),JSON.stringify(sizes),{mode:0o600})
            } catch {}
        })
        child.once('closed',()=>children.delete(d.frameName))
    })
}
function allowRoom(wc,details) {
    if (wc!==global.mainWindow?.webContents || details.url!=='about:blank' || !pending.has(details.frameName)) return
    return { action:'allow', overrideBrowserWindowOptions:{
        ...bounds(pending.get(details.frameName)),minWidth:380,minHeight:440,autoHideMenuBar:true,
        webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webviewTag:false}
    }}
}
