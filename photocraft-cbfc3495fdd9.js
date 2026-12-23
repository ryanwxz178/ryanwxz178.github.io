// Little Workshop integration for the unmodified PhotoCraft 0.24.6 WebAssembly engine.
const el = id => document.getElementById(id)
const t = (zh, en) => document.documentElement.lang === 'en' ? en : zh
const running = () => !el('photocraft_loading') || el('photocraft_loading').hidden
const digest = '7f539f2e76cb35a4552322ef98271e00b02bd0546e1c73e003734b5bcd96e2fd'
const total = 34846124
const status = el('status')
const progress = el('progress')
const help = el('guide')
el('help').onclick = () => help.showModal()
function resume() { el('photocraft_canvas').focus({preventScroll:true}) }
help.addEventListener('close', resume)
const full = el('fullscreen')
full.hidden = !document.fullscreenEnabled
full.onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
addEventListener('fullscreenchange', () => {
  full.textContent = document.fullscreenElement ? t('退出全屏','Exit full screen') : t('全屏','Full screen')
})
el('show-notices').onclick = async () => {
  const view = el('notices')
  const body = view.querySelector('pre')
  view.showModal()
  if (body.textContent) return
  try {
    const response = await fetch('./photocraft-notices-0246.txt', {credentials:'omit'})
    if (!response.ok) throw Error()
    body.textContent = await response.text()
  } catch { body.textContent = t('无法读取本地许可文件。','Could not load the license file.') }
}
function stopped(message) {
  const loading = el('photocraft_loading')
  if (loading) loading.hidden = true
  el('photocraft_stopped_detail').textContent = message
  el('photocraft_stopped').hidden = false
}
function describe(stage) { status.textContent = stage }
async function main() {
  if (!window.WebAssembly || !window.DecompressionStream || !window.crypto?.subtle) {
    throw Error(t('请使用较新版的 Chrome、Edge、Firefox 或 Safari 打开。','Please use a recent Chrome, Edge, Firefox or Safari.'))
  }
  const {default: start} = await import('./photocraft-engine-0246.js')
  const result = await fetch('./photocraft-7f539f2e76cb.bin', {
    credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
  })
  if (!result.ok || !result.body) throw Error('HTTP ' + result.status)
  const reader = result.body.getReader()
  const chunks = []
  let loaded = 0
  while (true) {
    const {value, done} = await reader.read()
    if (done) break
    loaded += value.byteLength
    if (loaded > total) throw Error(t('文件大小不符','Unexpected editor size'))
    chunks.push(value)
    progress.value = loaded / total
    describe(t('正在载入编辑器 ', 'Loading editor ') + Math.floor(loaded * 100 / total) + '%')
  }
  const archive = new Blob(chunks)
  chunks.length = 0
  const actual = await crypto.subtle.digest('SHA-256', await archive.arrayBuffer())
  if (loaded !== total || Array.from(new Uint8Array(actual), b => b.toString(16).padStart(2, '0')).join('') !== digest) {
    throw Error(t('编辑器文件不完整，请刷新重试。','The editor file is incomplete. Please reload.'))
  }
  describe(t('正在启动 PhotoCraft…','Starting PhotoCraft…'))
  const wasm = new Response(archive.stream().pipeThrough(new DecompressionStream('gzip')), {
    headers: {'Content-Type':'application/wasm'},
  })
  await start({module_or_path: wasm})
  await new Promise(resolve => {
    function wait() {
      if (running() || !el('photocraft_stopped').hidden) return resolve()
      // PhotoCraft replaces the loading UI with text when graphics setup fails.
      if (!progress.isConnected) {
        stopped(t('请开启硬件加速，并使用支持 WebGPU 或 WebGL 2 的浏览器。','Enable graphics acceleration and use a browser with WebGPU or WebGL 2.'))
        return resolve()
      }
      setTimeout(wait, 80)
    }
    wait()
  })
  clearTimeout(timer)
  if (el('photocraft_stopped').hidden) document.body.dataset.started = 'true'
}
const timer = setTimeout(() => { el('trouble')?.removeAttribute('hidden') }, 35000)
main().catch(error => {
  clearTimeout(timer)
  stopped(String(error.message || error).slice(0,300))
})
