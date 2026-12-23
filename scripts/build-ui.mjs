import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, mkdirSync, writeFileSync, readdirSync, rmSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = fileURLToPath(new URL('../', import.meta.url))
const site = resolve(process.env.WORKSHOP_SITE || (existsSync(join(root, 'site')) ? join(root, 'site') : join(root, '../../.runtime/adsense-site')))
const output = join(root, 'build')
const temp = join(root, '.build-' + process.pid)
const lock = JSON.parse(readFileSync(join(root, 'site-lock.json')))
const version = JSON.parse(readFileSync(join(root, 'package.json'))).version
const sha = b => createHash('sha256').update(b).digest('hex')
const assetPath = /^[a-z0-9-]+\.(?:html|png|js|css|svg|txt|bin)$/
const originalPath = /^originals\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:html|js|css|png|jpg|jpeg|gif|mp3|json|svg|txt)$/
const validAsset = name => assetPath.test(name) || originalPath.test(name)
const types = {bin:'application/octet-stream', js: 'text/javascript', json:'application/json', css:'text/css', html:'text/html', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', mp3:'audio/mpeg', svg:'image/svg+xml', txt:'text/plain'}
const url = 'https://ryanwxz178.github.io/'
const catalog = JSON.parse(readFileSync(join(root, 'frontend/catalog.json')))
const ids = new Set(catalog.entries.map(v => v.id))
if (ids.size !== catalog.entries.length || !catalog.picks.every(id => ids.has(id))) throw Error('Invalid catalog')
for (const {id, label} of catalog.entries) {
  if (!/^[a-z0-9-]+$/.test(id)) throw Error('Invalid entry id')
  for (let lang = 0; lang < 2; lang++) {
    if (label[lang] && !lock.assets[(lang ? 'en-' : '') + id + '.html']) throw Error('Missing page for ' + id)
  }
}

function once(s, source, target) {
  if (s.split(source).length !== 2) throw Error('Unexpected site template near ' + source)
  return s.replace(source, target)
}

function adapt(name, bytes) {
  if (name.endsWith('.html')) {
    let html = bytes.toString('utf8').replace(/^\s*<(?:meta name="google-(?:adsense-account|site-verification)"|link rel="(?:canonical|alternate)") [^>]*>/gm, '')
    if (name.startsWith('originals/')) {
      // The upstream page has its own strict policy and no app chrome.
      if (!html.includes("default-src 'none';") || !html.includes('Content-Security-Policy')) throw Error('Upstream CSP is missing')
      return Buffer.from(html)
    }
    const scripts = /^(en-)?photocraft\.html$/.test(name)
      ? "script-src 'self' 'wasm-unsafe-eval';" : "script-src 'self';"
    if (!html.includes(scripts) || !html.includes("default-src 'none';") || !html.includes('Content-Security-Policy')) throw Error('Site CSP is missing')
    html = once(html, '</head>', '<link rel="stylesheet" href="./panel.css">\n</head>')
    return Buffer.from(html)
  }
  if (name === 'tools.js') {
    // A copied link should work on other computers and must not reveal the private loopback address.
    return Buffer.from(once(bytes.toString('utf8'), 'location.origin + location.pathname + hash',
      JSON.stringify(url) + " + location.pathname.split('/').pop() + hash"))
  }
  return bytes
}

mkdirSync(join(temp, 'web'), { recursive: true })
try {
  for (const [name, expected] of Object.entries(lock.assets)) {
    const file = join(site, name)
    if (!validAsset(name) || !lstatSync(file).isFile()) throw Error('Invalid public asset ' + name)
    let bytes = readFileSync(file)
    // A Windows text checkout may expand LF. Accept only the pinned bytes.
    if (sha(bytes) !== expected && !/\.(png|bin)$/.test(name)) {
      bytes = Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'))
    }
    if (sha(bytes) !== expected) throw Error('Public file changed: ' + name + ' (expected site commit ' + lock.commit + ')')
    mkdirSync(dirname(join(temp, 'web', name)), { recursive: true })
    writeFileSync(join(temp, 'web', name), adapt(name, bytes))
  }
  for (const name of ['desktop.html', 'panel.css', 'toolbox.svg', 'desktop.css']) {
    writeFileSync(join(temp, 'web', name), readFileSync(join(root, 'frontend', name)))
  }
  const result = await build({
    absWorkingDir: root, preserveSymlinks: true, entryPoints: ['frontend/main.tsx'], bundle: true, minify: true,
    format: 'iife', target: ['safari17', 'chrome112', 'firefox120'], legalComments: 'inline',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', APP_VERSION: JSON.stringify(version) },
    outfile: join(temp, 'web', 'desktop.js'), metafile: true,
  })
  // Include upstream frontend notices in the installed product.
  const packages = new Set()
  for (const input of Object.keys(result.metafile.inputs)) {
    const match = input.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//)
    if (match) packages.add(match[1])
  }
  const notices = []
  for (const pkg of Array.from(packages).sort()) {
    const folder = join(root, 'node_modules', pkg)
    const doc = readdirSync(folder).find(name => /^licen[cs]e(?:\.(?:md|txt))?$/i.test(name))
    const info = JSON.parse(readFileSync(join(folder, 'package.json')))
    notices.push([pkg + ' ' + info.version, info.license, doc && readFileSync(join(folder, doc), 'utf8')].filter(Boolean).join('\n'))
  }
  const editorNotices = join(temp, 'web', 'photocraft-notices-0246.txt')
  notices.push(readFileSync(editorNotices, 'utf8'))
  const nativeNotices = join(root, 'out/native-licenses.txt')
  if (existsSync(nativeNotices)) notices.push(readFileSync(nativeNotices, 'utf8'))
  writeFileSync(join(temp, 'web', 'licenses.txt'), notices.join('\n\n----------------------------------\n\n'))
  const manifest = []
  mkdirSync(join(temp, 'embedded'))
  let total = 0
  const walk = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap(item => {
    const name = prefix ? prefix + '/' + item.name : item.name
    return item.isDirectory() ? walk(join(dir, item.name), name) : [name]
  })
  for (const name of walk(join(temp, 'web')).sort()) {
    if (!validAsset(name)) throw Error('Unexpected output ' + name)
    const bytes = readFileSync(join(temp, 'web', name))
    // Already-compressed editor bytes still get an outer HTTP Content-Encoding
    // layer. Level zero avoids trying to compress incompressible input twice.
    const packed = gzipSync(bytes, { level: name.endsWith('.bin') ? 0 : 9 })
    mkdirSync(dirname(join(temp, 'embedded', name + '.gz')), { recursive: true })
    writeFileSync(join(temp, 'embedded', name + '.gz'), packed)
    total += packed.length
    const ext = name.split('.').at(-1)
    const mime = types[ext] + (['png','jpg','jpeg','gif','mp3','bin'].includes(ext) ? '' : '; charset=utf-8')
    manifest.push('    ("' + name + '", "' + mime + '", include_bytes!("embedded/' + name + '.gz")),')
  }
  writeFileSync(join(temp, 'assets.rs'), '&[\n' + manifest.join('\n') + '\n]\n')
  writeFileSync(join(temp, 'version'), version)
  rmSync(output, { recursive: true, force: true })
  renameSync(temp, output)
  console.log('Embedded ' + manifest.length + ' resources, ' + total + ' compressed bytes from ' + lock.commit)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
