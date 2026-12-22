// Read only the track owned by Element Call. Never open a second microphone.
const proMic = (() => {
  let observed
  let devices, room, preview, enabled = false
  let context, analyser, source, samples, current, timer
  let quietSince, level = 0
  const panel = document.createElement('div')
  panel.id = 'pro-microphone'
  panel.hidden = true
  panel.innerHTML = `<style>
    #pro-microphone:not([hidden]){display:flex;align-items:center;gap:8px;position:fixed;z-index:30;
      left:50%;top:54px;transform:translateX(-50%);width:min(298px,calc(100vw - 28px));
      padding:8px 12px;box-sizing:border-box;border-radius:15px;color:#f5f7fa;background:#18202af2;
      box-shadow:0 3px 16px #0003;border:1px solid #ffffff22;font:12px/1.35 system-ui,sans-serif}
    #pro-microphone svg{width:26px;flex:none}
    #pro-microphone main{min-width:0;flex:1}
    #pro-microphone select{display:block;width:100%;font:500 13px system-ui;color:inherit;
      background:#18202a;border:0;cursor:pointer;overflow:hidden;text-overflow:ellipsis}
    #pro-microphone footer{display:flex;align-items:center;gap:8px;margin:4px 3px 0}
    #pro-microphone small{color:#bbcad8;font-size:11px;white-space:nowrap}
    #pro-microphone span{flex:1;background:#43505f;height:4px;border-radius:5px;overflow:hidden}
    #pro-microphone i{display:block;height:100%;background:#45e7a8;transform-origin:left}
    [data-testid="incall_mute"][aria-checked="true"] svg{background:linear-gradient(to top,#32ce91 var(--pro-level,0%),transparent 0);border-radius:5px}
    @media(max-height:360px){#pro-microphone:not([hidden]){top:5px;width:min(240px,calc(100vw - 64px));padding:4px 8px}}
    @media(max-height:170px){#pro-microphone:not([hidden]){display:none}}
  </style>
  <svg viewBox="0 0 28 36" aria-hidden="true">
    <rect x="8" y="2" width="12" height="21" rx="6" fill="#718092"/>
    <rect id="pro-fill" x="8" y="2" width="12" height="21" rx="6" fill="#45e7a8"/>
    <path d="M4 16a10 10 0 0 0 20 0M14 26v6M9 32h10" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path id="pro-muted" d="M2 4L26 30" stroke="#ff7373" stroke-width="3" stroke-linecap="round"/>
  </svg>
  <main><select aria-label="选择麦克风" title="选择麦克风"></select>
  <footer><span><i></i></span><small role="status"></small></footer></main>`
  const find = selector => panel.querySelector(selector)
  const select = find('select')
  const status = find('small')
  const bar = find('i')
  const fill = find('#pro-fill')
  const slash = find('#pro-muted')
  let options, selected
  function syncDevices() {
    const input = devices.audioInput
    const available = input.available$.value
    if (!available) return
    if (available !== options) {
      options = available
      select.replaceChildren()
      for (const [id, label] of available) {
        const name = label.name || '麦克风 ' + (label.number || select.length + 1)
        select.add(new Option(name, id))
      }
      if (!select.length) select.add(new Option('未检测到麦克风', ''))
      select.disabled = !available.size
      selected = undefined
    }
    const id = input.selected$.value?.id
    if (id !== selected) {
      selected = id
      select.value = id
    }
  }
  select.onchange = () => {
    devices.audioInput.select(select.value)
    quietSince = performance.now()
    context?.resume().catch(() => {})
  }
  function disconnect() {
    source?.disconnect()
    analyser?.disconnect()
    source = analyser = current = null
    level = 0
  }
  function draw(value, muted, message, warning = false) {
    const percent = Math.round(value * 100) + '%'
    fill.style.clipPath = 'inset(' + (100 - Math.round(value * 100)) + '% 0 0 0)'
    bar.style.transform = 'scaleX(' + value + ')'
    slash.style.display = muted ? '' : 'none'
    document.documentElement.style.setProperty('--pro-level', percent)
    if (status.textContent !== message) status.textContent = message
    status.style.color = muted ? '#ff9090' : warning ? '#ffcc63' : '#bbcad8'
  }
  function update() {
    syncDevices()
    const publication = room?.localParticipant.getTrackPublication('microphone')
    const track = observed ? observed.track.value?.proTrack?.() : (room ? publication?.track : preview)?.mediaStreamTrack
    const muted = observed ? !observed.on.value : room ? publication?.isMuted : !enabled
    if (track !== current || muted) disconnect()
    if (muted || track?.enabled === false) return draw(0, true, '已静音')
    if (!track || track.readyState !== 'live') return draw(0, false, '等待麦克风', true)
    if (!current) {
      context ??= new AudioContext()
      source = context.createMediaStreamSource(new MediaStream([track]))
      analyser = context.createAnalyser()
      analyser.fftSize = 2048
      samples = new Float32Array(analyser.fftSize)
      source.connect(analyser)
      current = track
      quietSince = performance.now()
      context.resume().catch(() => {})
    }
    if (context.state !== 'running') return draw(0, false, '点击启用音量表', true)
    analyser.getFloatTimeDomainData(samples)
    let sum = 0
    for (const sample of samples) sum += sample * sample
    const db = 10 * Math.log10(Math.max(1e-12, sum / samples.length))
    level = Math.max(level * .78, Math.min(1, Math.max(0, (db + 60) / 50)))
    if (db > -58) quietSince = performance.now()
    const quiet = performance.now() - quietSince >= 5000
    const actual = track.getSettings().deviceId
    const mismatch = selected && !['default','communications'].includes(selected) && actual && actual !== selected
    draw(level, false, mismatch ? '设备未切换' : quiet ? '未检测到声音' : '输入音量', quiet || mismatch)
  }
  function start(input) {
    devices = input
    if (!panel.isConnected) document.body.append(panel)
    panel.hidden = false
    if (!timer) timer = setInterval(() => {
      try { update() } catch { draw(0, false, '音量表不可用', true) }
    }, 80)
  }
  function stop() {
    if (observed || room || preview !== undefined) return
    clearInterval(timer)
    timer = null
    disconnect()
    context?.close().catch(() => {})
    context = null
    panel.hidden = true
  }
  panel.addEventListener('click', () => context?.resume().catch(() => {}))
  return {
    observe(scope,input,track,on) {
      const binding = {track,on}
      observed = binding
      start(input)
      scope.onEnd(() => {
        if (observed === binding) { observed = undefined; stop() }
      })
    },
    lobby(input, tracks, on) {
      preview = tracks?.find(t => t.kind === 'audio') || null
      enabled = on
      start(input)
      return () => { preview = undefined; stop() }
    },
    call(scope, input, liveRoom) {
      room = liveRoom
      start(input)
      scope.onEnd(() => {
        if (room === liveRoom) { room = null; stop() }
      })
    }
  }
})()
