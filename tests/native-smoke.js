// Opt-in system WebView test. No remote code, test endpoints, or user profile.
(() => {
  if (window !== top) return
  const delay = ms => new Promise(ok => setTimeout(ok, ms))
  const wait = async (fn, description) => {
    for (let i = 0; i < (description === 'WebAssembly editor' ? 1000 : 300); i++) {
      const value = fn()
      if (value) return value
      await delay(50)
    }
    throw Error('Timed out: ' + description)
  }
  const events = []
  const issues = []
  addEventListener('workshop', event => events.push(event.detail))
  addEventListener('error', event => issues.push(event.message))
  const reply = data => window.ipc.postMessage(JSON.stringify({action:'selfTest', payload:JSON.stringify(data)}))
  addEventListener('DOMContentLoaded', async () => {
    try {
      if (!window.isSecureContext || !crypto.subtle) throw Error('Secure Web APIs missing')
      const root = await wait(() => document.querySelector('[data-set="quick"]'), 'tool library')
      const count = document.querySelectorAll('.group [data-id]').length
      if (count < 76 || root.getBoundingClientRect().width < 100) throw Error('Library not visible')
      root.querySelector('[data-id="json-format"] .star').click()
      await wait(() => document.querySelector('.star.liked'), 'favorite')
      root.querySelector('[data-id="json-format"] .open-card').click()
      const frame = await wait(() => document.querySelector('iframe[data-page="json-format"]'), 'tool tab')
      const tool = await wait(() => frame.contentDocument?.querySelector('.run') && frame.contentDocument, 'embedded JSON formatter')
      tool.querySelector('#demo').click()
      await delay(100)
      tool.querySelector('.run').click()
      const link = await wait(() => tool.querySelector('#save[download][href]'), 'JSON result')
      const sample = JSON.parse(tool.querySelector('#preview').textContent)
      if (sample.b !== 1) throw Error('Incorrect bundled JSON example')
      link.click()
      await wait(() => events.includes('downloaded') || events.includes('download-error'), 'native download')
      if (!events.includes('downloaded')) throw Error('Native download failed')
      // Exercise a detached, script-generated link too (e.g. diagram export).
      await delay(600)
      const detached = tool.createElement('a')
      detached.download = '工坊测试.txt'
      detached.href = frame.contentWindow.URL.createObjectURL(new Blob(['local output'], {type:'text/plain'}))
      detached.click()
      await wait(() => events.filter(s => s === 'downloaded').length === 2, 'second download')
      frame.contentWindow.URL.revokeObjectURL(detached.href)
      document.querySelector('.group [data-id="photocraft"] .open-card').click()
      const editor = await wait(() => document.querySelector('iframe[data-page="photocraft"]'), 'PhotoCraft tab')
      const page = await wait(() => editor.contentDocument?.getElementById('photocraft_canvas') && editor.contentDocument, 'PhotoCraft canvas')
      await wait(() => page.body.dataset.started || !page.querySelector('#photocraft_stopped').hidden, 'WebAssembly editor')
      const canvas = page.getElementById('photocraft_canvas')
      if (!page.querySelector('#photocraft_stopped').hidden || canvas.width < 400 || canvas.height < 300) {
        throw Error('Editor failed: ' + page.body.innerText.slice(0,400))
      }
      const env = { count, editor:[canvas.width, canvas.height], name:link.download, agent:navigator.userAgent, events, issues }
      reply({ok:!issues.length, ...env})
    } catch (e) {
      reply({ok:false, error:String(e), events, issues})
    }
  }, {once:true})
})()
