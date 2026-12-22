// Shared by the desktop renderer and the bundled Element Call widget.
;(() => {
    const key = 'elementPro.roomPersona.v1'
    const defaults = {enabled:true, simplify:true, rules:'agent'}
    const derived = new WeakSet()
    const views = new WeakMap()
    let client, config, patterns
    window.addEventListener('storage', event=>{
        if (!event.key || event.key===key) config=undefined
    })
    function read() {
        if (config) return config
        let raw = null
        try { raw = window.localStorage.getItem(key) } catch {}
        let data
        try { data = JSON.parse(raw) } catch {}
        config = typeof data?.rules === 'string' && typeof data.enabled === 'boolean' &&
            typeof data.simplify === 'boolean' ? data : defaults
        patterns = [...new Set(config.rules.toLowerCase().split('\n').map(x=>x.trim()).filter(Boolean))]
        return config
    }
    function matches(pattern, value) {
        if (!/[*?]/.test(pattern)) return value.includes(pattern)
        let i=0, j=0, star=-1, retry=0
        while (j<value.length) {
            if (pattern[i]==='*') { star=i++; retry=j }
            else if (pattern[i]==='?' || pattern[i]===value[j]) { i++; j++ }
            else if (star>=0) { i=star+1; j=++retry }
            else return false
        }
        while (pattern[i]==='*') i++
        return i===pattern.length
    }
    function title(name) {
        return name.replace(/^(?:(?:🟢|🟡|🔴|🟠|🔵|🟣|⚪|⚫|🟤|💬|💭|⏳|🟩|🟨|🔄)️?\s*)+/u,'')
            .replace(/\s*[(（](?:gpt-)?\d+(?:\.\d+)+(?:[-_ .][a-z0-9]+)*[)）]\s*$/i,'').trim() || name
    }
    function member(m, room) {
        if (!m?.userId || !read().enabled || !patterns.length) return m
        room ??= client?.getRoom(m.roomId)
        const self = room?.client?.getUserId?.() || client?.getUserId()
        const label = room?.name?.trim()
        if (!self || self===m.userId || !label || (m.roomId && m.roomId!==room.roomId)) return m
        const id=m.userId.toLowerCase(), local=id.split(':')[0]
        let display=(m.rawDisplayName || m.name || '').trim().toLowerCase()
        const suffix=' ('+id+')'
        if (display.endsWith(suffix)) display=display.slice(0,-suffix.length)
        if (display===id) display=local
        if (!patterns.some(p=>matches(p,p.includes(':')?id:local) || matches(p,display))) return m
        const name=config.simplify ? title(label) : label
        const avatar=room.getMxcAvatarUrl?.() || null
        const cached=views.get(m)
        if (cached?.room===room && cached.name===name && cached.avatar===avatar) return cached.view
        const view=Object.create(m,{
            name:{value:name},rawDisplayName:{value:name},
            getMxcAvatarUrl:{value:()=>avatar},
            getAvatarUrl:{value:(base,w,h,method)=>avatar ? room.getAvatarUrl(base,w,h,method,false) : null}
        })
        derived.add(view)
        views.set(m,{room,name,avatar,view})
        return view
    }
    function Settings({react}) {
        const h=react.createElement
        const [data,set]=react.useState(read)
        const [status,report]=react.useState('')
        const change=patch=>{set({...data,...patch});report('')}
        const checkbox=(field,label)=>h('p',null,h('label',null,h('input',{type:'checkbox',
            checked:data[field],onChange:e=>change({[field]:e.target.checked})}),' '+label))
        return h('section',{style:{padding:24}},
            h('h2',null,'房间人设'),
            h('p',null,'匹配的成员显示为房间名称和头像。仅影响本机显示，个人资料中仍可核对真实账号。'),
            checkbox('enabled','启用房间人设'),checkbox('simplify','隐藏房间名开头的状态符号和末尾的模型版本'),
            h('label',null,'账号或昵称规则，每行一条',h('textarea',{rows:6,value:data.rules,
                style:{display:'block',width:'96%',marginTop:8},onChange:e=>change({rules:e.target.value})})),
            h('p',null,'默认 agent。忽略大小写，普通文本按包含匹配。使用 * 或 ? 时匹配整个名称。含冒号的账号规则匹配完整 Matrix ID。'),
            h('button',{type:'button',onClick:()=>{
                try { window.localStorage.setItem(key,JSON.stringify(data));config=undefined;report('已保存。退出托盘并重新启动后，所有窗口生效。') }
                catch {report('保存失败，请检查本地存储。')}
            }},'保存'),h('p',{role:'status'},status))
    }
    window.proPersona={member,Settings,isView:m=>derived.has(m),bind:session=>{client=session}}
})();
