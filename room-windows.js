// The existing React tree owns all portals and is the only Matrix session.
;(() => {
    const modalOwners = new WeakMap(), byId = new Map(), listeners = new Set()
    let version = 0, client, React, View, Boundary, createPortal, active
    const change = () => { version++; for (const fn of listeners) fn() }
    const snapshot = () => version
    const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
    const native = (item, op) => window.roomDesktop.control(item.name,op)
    const zh = () => document.documentElement.lang.startsWith('zh') || navigator.language.startsWith('zh')
    function release(item) {
        if (byId.get(item.id) !== item) return
        byId.delete(item.id)
        if (active === item) active = null
        item.observer?.disconnect()
        clearInterval(item.check)
        if(item.dialogs?.childElementCount) queueMicrotask(()=>window.singletonModalManager?.reRender())
        change()
    }
    function closeAll() {
        for (const item of byId.values()) { native(item,'close'); release(item) }
    }
    function mount(item, room) {
        const w = item.win, d = w.document
        const base = d.createElement('base')
        base.href = document.baseURI
        d.head.append(base)
        const styles = new Map()
        const sync = () => {
            for(const [el,copy] of styles) if(!el.isConnected){ copy.remove(); styles.delete(el) }
            for(const el of document.head.querySelectorAll('link[rel=stylesheet],style')) {
                if(!styles.has(el)) {
                    const copy = el.cloneNode(true)
                    if(el.href) copy.href = el.href
                    d.head.append(copy)
                    styles.set(el,copy)
                } else if(el.tagName==='STYLE' && styles.get(el).textContent!==el.textContent) {
                    styles.get(el).textContent=el.textContent
                }
            }
            for (const [a,b] of [[document.documentElement,d.documentElement],[document.body,d.body]]) {
                b.className=a.className
                b.style.cssText=a.style.cssText
                for(const k of ['lang','dir','data-theme','data-compound-theme']) if(a.hasAttribute(k)) b.setAttribute(k,a.getAttribute(k))
            }
        }
        sync()
        item.observer = new MutationObserver(sync)
        item.observer.observe(document.head,{childList:true,subtree:true,characterData:true,attributes:true})
        for(const node of [document.body,document.documentElement]) item.observer.observe(node,{attributeFilter:['class','style','lang','dir','data-theme','data-compound-theme']})
        const css = d.createElement('style')
        css.textContent='html,body{margin:0;height:100%;overflow:hidden}#matrixchat{display:flex;flex-direction:column;height:100%;width:100%}#pro-room{display:flex;min-height:0;flex:1}#pro-room>.mx_RoomView{flex:1;min-width:0}#pro-pin{position:absolute;right:12px;top:62px;z-index:25;border-radius:16px;padding:5px 11px;border:1px solid #8886;background:var(--cpd-color-bg-canvas-default,#fff);color:var(--cpd-color-text-primary,#222);cursor:pointer}#pro-pin[aria-pressed=true]{background:#087f62;color:white}'
        // Empty contenteditable lines can collapse in a secondary document.
        // Preserve Element's own localized placeholder, including encryption warnings.
        css.textContent += `
            #pro-room .mx_SendMessageComposer .mx_BasicMessageComposer_input {
                min-height: 1lh;
                padding: 9px 12px;
                border-radius: 12px;
                background-color: color-mix(in srgb, currentColor 5%, transparent);
                box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 20%, transparent);
            }
            #pro-room .mx_SendMessageComposer .mx_BasicMessageComposer_input:focus {
                box-shadow: inset 0 0 0 2px var(--cpd-color-border-interactive-primary, #159974);
            }
            #pro-room .mx_SendMessageComposer .mx_BasicMessageComposer_inputEmpty > :first-child {
                min-height: 1lh;
            }
            #pro-room .mx_SendMessageComposer .mx_BasicMessageComposer_inputEmpty > :first-child::before {
                height: 1lh;
                vertical-align: top;
            }
        `
        d.head.append(css)
        d.title=room.name+' — Element Pro'
        const container = d.createElement('div')
        container.id='matrixchat'
        d.body.append(container)
        const pin = d.createElement('button')
        pin.id='pro-pin'
        function pinned(value) {
            pin.setAttribute('aria-pressed',String(value))
            pin.textContent = zh() ? (value?'取消置顶':'置顶') : (value?'Unpin':'Pin')
        }
        pinned(false)
        pin.onclick=()=>{ const on=pin.getAttribute('aria-pressed')!=='true'; native(item,on?'pin':'unpin'); pinned(on) }
        container.append(pin)
        item.root=d.createElement('main')
        item.root.id='pro-room'
        container.append(item.root)
        item.dialogs=d.createElement('div')
        item.dialogs.id='mx_Dialog_Container'
        d.body.append(item.dialogs)
        active=item
        w.addEventListener('focus',()=>{ active=item })
        for(const type of ['focusin','pointerdown','keydown','paste','drop','contextmenu']) d.addEventListener(type,()=>{ active=item },true)
        w.addEventListener('pagehide',()=>release(item),{once:true})
        w.addEventListener('keydown',e=>{
            if(e.ctrlKey && !e.shiftKey && e.key.toLowerCase()==='w'){ e.preventDefault();native(item,'close') }
        })
        item.check=setInterval(()=>{if(w.closed)release(item)},500)
        change()
    }
    async function open(id) {
        const room=client?.getRoom(id)
        if(!room || room.getMyMembership()!=='join' || room.isSpaceRoom())return
        const session=client
        const key=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([client.getUserId(),id])))
        if(session!==client || room.getMyMembership()!=='join')return
        const old=byId.get(id)
        if(old && !old.win.closed){ native(old,'focus');return }
        if(old)release(old)
        const name=window.roomDesktop.prepare(Array.from(new Uint8Array(key),n=>n.toString(16).padStart(2,'0')).join(''))
        const win=name && window.open('about:blank',name,'popup')
        if(!win)throw Error('Room window denied')
        const item={id,win,name}
        byId.set(id,item)
        try { mount(item,room) } catch(err){release(item);native(item,'close');throw err}
    }
    function Portals({session}) {
        React.useSyncExternalStore(subscribe,snapshot)
        React.useLayoutEffect(()=>{
            client=session
            const leave=(room,membership)=>{if(membership!=='join' && byId.has(room.roomId))native(byId.get(room.roomId),'close')}
            session.on('Room.myMembership',leave)
            return ()=>{session.off('Room.myMembership',leave);client=null;closeAll()}
        },[session])
        return Array.from(byId.values(), i=>createPortal(React.createElement(Boundary,{item:i},React.createElement(View,{
            roomId:i.id,forceTimeline:true,hideRightPanel:true,enableReadReceiptsAndMarkersOnActivity:false
        })),i.root,i.id))
    }
    window.addEventListener('focus',()=>{active=null})
    for(const type of ['pointerdown','keydown','paste','drop','contextmenu']) document.addEventListener(type,()=>{active=null},true)
    window.addEventListener('pagehide',closeAll)
    window.roomWindows={
        host(react,view,session) {
            window.proPersona.bind(session)
            if(!window.roomDesktop)return null
            if(!createPortal) self.webpackChunkelement_web.push([['element-pro-portals'],{},r=>{
                createPortal=r(12930).createPortal
            }])
            React=react;View=view
            if(!Boundary) Boundary=class extends React.Component {
                state={failed:false}
                static getDerivedStateFromError(){return {failed:true}}
                render(){
                    return this.state.failed ? React.createElement('button',{
                        onClick:()=>native(this.props.item,'close')
                    },zh()?'无法显示房间，关闭窗口':'Cannot display room. Close window') : this.props.children
                }
            }
            return React.createElement(Portals,{session})
        },
        modal(dialog,content) {
            if(!modalOwners.has(dialog)) modalOwners.set(dialog,active||null)
            const item=modalOwners.get(dialog)
            return item && byId.get(item.id)===item && !item.win.closed ? createPortal(content,item.dialogs) : content
        },
        open,
        label:()=>zh()?'在独立窗口打开':'Open in new window',
        click(ev,id,normal) {
            // First click navigates now. A second click opens the same room separately.
            if(ev.detail===2 && window.roomDesktop && client?.getRoom(id)?.getMyMembership()==='join'){
                void open(id)
            } else if(ev.detail<=1 || !ev.detail) normal()
        },
        accepts(id){return (active?.id||null)===(id||null)},
        doc(){return active?.win.document||document}
    }
})()
