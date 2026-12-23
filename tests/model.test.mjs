import assert from 'node:assert/strict'
import test from 'node:test'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const result = await build({
  bundle:true, write:false, entryPoints:['frontend/model.ts'], format:'esm', platform:'node',
})
const ipc = []
globalThis.window = {
  ipc: {postMessage: data => ipc.push(JSON.parse(data))},
  workshopPlatform: 'macos',
}
globalThis.location = new URL('http://127.0.0.1:4321/scoped/desktop.html')
const model = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))

test('the complete bilingual library and public page links are embedded', () => {
  const ids = model.entries.map(entry => entry.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(model.entries.filter(e=>e.kind==='game').length, 54)
  for (const lang of [0, 1]) {
    const entries = model.available(ids, lang)
    assert.equal(entries.filter(e=>e.kind==='tool').length, lang ? 72 : 74)
    for (const entry of entries) {
      const tab = {id:entry.id,lang,hash:''}
      const file = model.pageFile(tab)
      const html = readFileSync('build/web/' + file, 'utf8')
      assert.ok(html.includes('href="./panel.css"'))
      assert.ok(html.includes('Content-Security-Policy'))
      assert.ok(!html.includes('google-adsense-account'))
      assert.equal(gunzipSync(readFileSync('build/embedded/' + file + '.gz')).toString(), html)
      assert.deepEqual(model.targetOf(new URL(file, location)), tab)
    }
  }
})

test('search handles Chinese terms, aliases, case, normalized width and word order', () => {
  assert.equal(model.search(' json 格式化 ', 0)[0]?.id, 'json-format')
  assert.ok(model.search('ＰＤＦ', 0).some(e => e.id === 'pdf-merge'))
  assert.ok(model.search('merge PDF', 1).some(e => e.id === 'pdf-merge'))
  assert.deepEqual(model.search(' ', 0), [])
  assert.ok(model.search('五子棋', 0).some(e => e.id === 'gomoku'))
})

test('only the local catalog is eligible for tab navigation', () => {
  for (const href of ['https://example.org/scoped/games.html', 'file:///private/photo.png',
    '../json-format.html', 'desktop.html', 'missing.html']) {
    assert.equal(model.targetOf(new URL(href, location)), null)
  }
  assert.equal(model.targetOf(new URL('./index.html', location)), 'home')
  assert.equal(model.targetOf(new URL('./licenses.txt', location)), 'credits')
  assert.deepEqual(model.targetOf(new URL('./en-games.html#3d', location)), {id:'games',lang:1,hash:'#3d'})
})

test('settings can only restore public ids and can disable history', () => {
  window.workshopPreferences = {favorites:['pdf-merge','fake','pdf-merge',null],trackRecent:false,
    recent:['json-format'],language:4,view:'disabled',file:'do-not-save.txt'}
  const prefs = model.loadPreferences()
  assert.deepEqual(prefs,{favorites:['pdf-merge'],recent:[],trackRecent:false,language:0,view:'grid',compact:false})
  assert.deepEqual(model.toggle(prefs.favorites, 'pdf-merge'), [])
  model.persist(prefs)
  assert.deepEqual(ipc, [{action:'preferences',payload:prefs}])
})
