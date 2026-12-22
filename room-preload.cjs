if (process.isMainFrame && location.protocol === 'vector:' && location.host === 'vector') {
    electron_1.contextBridge.exposeInMainWorld('roomDesktop',{
        prepare: key => electron_1.ipcRenderer.sendSync('pro-room:prepare',key),
        control: (name,op) => electron_1.ipcRenderer.send('pro-room:control',name,op)
    })
}
