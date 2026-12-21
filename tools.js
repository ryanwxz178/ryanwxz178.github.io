(() => {
'use strict';

const $ = selector => document.querySelector(selector);
const english = document.documentElement.lang === 'en';
const tr = (zh, en) => english ? en : zh;
const page = document.body.dataset.tool;
$('#privacy').onclick = () => $('#about').showModal();
if (page === 'home') {
  // Only forward old bookmarks to a known, visible page. Never pass the fragment on.
  function legacy() {
    const key = location.hash.slice(1);
    if (!/^[a-z-]+$/.test(key)) return;
    const link = [...document.querySelectorAll('nav a')].find(a => a.getAttribute('href') === `./${key}.html`);
    if (link) location.replace(link.href);
  }
  window.addEventListener('hashchange', legacy);
  legacy();
  if (window.initialTool && !location.hash) {
    const link = [...document.querySelectorAll('nav a')].find(a => a.getAttribute('href') === `./${window.initialTool}.html`);
    if (link && location.pathname === '/tools/') location.replace(link.href);
    else if (link) link.classList.add('preferred');
  }
  return;
}
if (!$('#workbench')) return; // About, contact and policy pages carry no tool.
if (page) {
  const nav = $('nav'), current = $('nav [aria-current]');
  if (current && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft = current.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - current.offsetWidth) / 2;
  }
}
if ($('#copyLink')) {
  if (!/^https?:$/.test(location.protocol)) $('#copyLink').hidden = true;
  $('#copyLink').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      $('#copyState').textContent = tr('已复制，不含文件或参数。', 'Copied without files or parameters.');
    } catch { $('#copyState').textContent = tr('请复制地址栏中的链接。', 'Copy the URL from your address bar.'); }
  };
}
const text = (tag, value) => Object.assign(document.createElement(tag), { textContent: value });
const fail = message => { throw new Error(message); };
const MB = 1024 ** 2;
const bytes = size => size < 1024 ? size + ' B' : (size / 1024).toFixed(1) + ' KB';
const tools = {
  'batch-rename': { run: renamePlan },
  'image-pdf': { run: imagePDF },
  'csv-merge': { run: mergeCSV },
  'srt-vtt': { run: shift },
  'image-compress': {
    title: '照片压缩', intro: '按大小上限压缩照片，等比导出 JPG。', run: compress,
    tip: '图片尺寸和画质会变化吗？',
    help: '先尝试保留像素尺寸，在上限内寻找较高画质。若仍超出目标，会等比缩小图片。最长边限制为 4096 像素，透明区域会填成白色，只处理静态画面。1 KB 按 1024 字节计算。'
  },
  'csv-diff': {
    title: 'CSV 两版比对', intro: '用唯一键匹配记录，找出新增、删除和修改的内容。', run: compare,
    tip: '如何选择唯一键？',
    help: '请填写两版表格中都存在且每行唯一的列名，例如订单号。两表须使用相同的一组列名，列顺序与行顺序不影响结果。只支持逗号分隔的 UTF-8 表格，每版最多 2 万行、20 万个单元格。'
  },
  'subtitle-shift': {
    title: '字幕校时', intro: '整体移动 SRT 字幕，保留时长和原文。', run: shift,
    tip: '如何确定偏移量？',
    help: '字幕比画面慢半秒，就选择提前 500 毫秒。每段需要有编号、时间轴和正文，段落间以空行分隔。若出现负时间会提示调整偏移量。'
  },
  'color-contrast': {
    title: '色彩对比度', intro: '按 WCAG 2 标准检查文字和背景色的可读性。', run: contrast,
    tip: '如何理解检测结果？',
    help: '普通文字达到 AA 和 AAA 所需的最低对比度分别为 4.5 和 7，大字为 3 和 4.5。大字指至少 24 CSS 像素的普通字或约 18.67 CSS 像素的粗体字。本工具只检查两种不透明 sRGB 纯色，按未舍入的数值判断。'
  },
  'frame-check': {
    title: '异常帧检测', intro: '检查 PNG 序列中的空帧、位置跳动、尺寸突变和闪色。', run: checkFrames,
    tip: '哪些帧会被标记？',
    help: '以不透明度至少 50% 的像素估算主体边框。中间帧位置反向跳动至少 2 像素、尺寸孤立变化至少 20% 或稳定区域大面积变色时提示复核。首尾只检查空帧。主动设计的动作也可能被标记。单张最长边 2048 像素，合计不超过 4000 万像素和 72 MB。'
  }
};
let active;

function reset() {
  if (active.url) URL.revokeObjectURL(active.url);
  active.url = null;
  $('#result').hidden = $('#notice').hidden = true;
  $('#preview').replaceChildren();
  $('#save').removeAttribute('href');
}
function message(value, error = false) {
  $('#notice').textContent = value;
  $('#notice').className = error ? 'error' : '';
  $('#notice').hidden = false;
}
async function busy(fn) {
  const state = active;
  if (state.busy) return;
  reset();
  state.busy = $('#inputs').disabled = $('#demo').disabled = true;
  message(tr('正在本机处理…','Processing locally…'));
  try {
    await fn(state);
    if (state === active) $('#notice').hidden = true;
  } catch (err) {
    if (state === active) message(err.message || tr('无法读取文件，请检查格式。','Cannot read this file. Check the format.'), true);
  } finally {
    if (state === active) state.busy = $('#inputs').disabled = $('#demo').disabled = false;
  }
}
function needFiles(files) {
  if (!files?.length) fail(tr('请先选择文件，或点击「试用样例」。','Choose files or try the example first.'));
  return files;
}
function report(data) {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
}
function table(headers, rows) {
  const grid = document.createElement('table');
  const head = grid.createTHead().insertRow();
  for (const h of headers) head.append(text('th', h));
  const body = grid.createTBody();
  for (const cells of rows) {
    const row = body.insertRow();
    for (const c of cells) row.append(text('td', String(c).slice(0, 300)));
  }
  return grid;
}
$('#workbench').onsubmit = e => {
  e.preventDefault();
  busy(async state => {
    const output = await tools[state.key].run(state);
    if (active !== state) return;
    const {blob, name, title, label, view} = output;
    state.url = URL.createObjectURL(blob);
    $('#summary').textContent = title;
    Object.assign($('#save'), { href: state.url, download: name, textContent: label });
    if (view) $('#preview').append(view);
    if (blob.type === 'image/jpeg') {
      $('#preview').append(Object.assign(new Image(), {src: state.url, alt: tr('压缩后的照片','Compressed photo')}));
    }
    $('#result').hidden = false;
    $('#result').scrollIntoView({block: 'nearest'});
  });
};
$('#inputs').oninput = reset;
for (const action of ['dragover','drop']) document.addEventListener(action, e => e.preventDefault());

function mountPicker(root, index, state) {
  const { file, types, note } = root.dataset;
  const input = Object.assign(document.createElement('input'), {
    type: 'file', accept: types, hidden: true, multiple: root.hasAttribute('data-multiple')
  });
  const pick = Object.assign(document.createElement('button'), { type: 'button', className: 'pick' });
  const wording = text('strong', '');
  wording.append(text('em', file), state.key === 'csv-diff' ? '' : tr(' 或拖放到这里',' or drop here'));
  const icon = state.key === 'image-compress' ? landscape(288, 208) : document.createElement('i');
  icon.className = state.key === 'image-compress' ? 'sample' : 'placeholder ' + ({
    'csv-diff': 'sheet', 'subtitle-shift': 'sub', 'frame-check': 'frames',
    'csv-merge': 'merge', 'srt-vtt': 'sub', 'batch-rename': 'files', 'image-pdf': 'pdf'
  })[state.key];
  pick.append(icon, wording, text('span', note));
  pick.onclick = () => input.click();
  const load = list => {
    const files = Array.from(list);
    if (files.length) busy(s => setFiles(s, index, files));
  };
  input.onchange = () => { load(input.files); input.value = ''; };
  pick.ondragover = () => pick.classList.add('over');
  pick.ondragleave = () => pick.classList.remove('over');
  pick.ondrop = e => { pick.classList.remove('over'); load(e.dataTransfer.files); };
  root.append(input, pick);
}

async function setFiles(state, index, files) {
  const photo = state.key === 'image-compress';
  const frames = state.key === 'frame-check';
  const pick = document.querySelectorAll('.pick')[index];
  const batch = {'csv-merge':[2,20,6], 'image-pdf':[1,24,48], 'batch-rename':[1,500,0]}[state.key];
  if (batch) {
    const [min, max, mb] = batch;
    if (files.length < min || files.length > max) fail(tr(`请选择 ${min} 至 ${max} 个文件。`, `Select ${min}–${max} files.`));
    if (mb && (files.some(f => !f.size) || files.reduce((n,f) => n + f.size,0) > mb * MB))
      fail(tr(`请检查空文件和 ${mb} MB 总量上限。`, `Check for empty files and the ${mb} MB total limit.`));
    files.sort((a,b) => a.name.localeCompare(b.name, 'en', {numeric:true}));
    if (new Set(files.map(f => f.name.normalize().toLowerCase())).size !== files.length)
      fail(tr('文件名重复，请分开处理。', 'Duplicate names. Process these files separately.'));
    state.files[index] = files;
    pick.replaceChildren(pick.firstChild, text('strong',tr(`已选 ${files.length} 个文件`,`${files.length} selected`)),
      text('span',files.map(f => f.name).join(' · ').slice(0,350)));
    return;
  }
  if (frames ? files.length < 3 || files.length > 120 : files.length !== 1)
    fail(frames ? tr('请一次选择 3 至 120 张 PNG。','Select 3–120 PNG files together.') : tr('每个区域只能选择一个文件。','Select one file per field.'));
  const size = files.reduce((sum, f) => sum + f.size, 0);
  const max = photo ? 24 : frames ? 72 : 3;
  if (size > max * MB) fail(tr(`文件超过 ${max} MB，请减小后重试。`,`Files exceed ${max} MB.`));
  if (files.some(f => !f.size)) fail(tr('文件为空，请重新选择。','Empty file. Choose a different file.'));
  if (frames) files.sort((a,b) => a.name.localeCompare(b.name, 'zh', {numeric: true}));
  const first = files[0];
  const label = text('strong', frames ? tr(`${files.length} 张 PNG · ${first.name} 起`,`${files.length} PNGs · ${first.name} first`) : first.name);
  const role = state.key === 'csv-diff' ? (index ? tr('新版 · ','Updated · ') : tr('旧版 · ','Original · ')) : '';
  const hint = text('span', role + bytes(size) + tr(' · 点击重新选择',' · Click to change'));
  let icon = pick.firstChild;
  if (photo || frames) {
    const image = await decode(first, frames);
    const scale = Math.min(1, 480 / Math.max(image.width, image.height));
    icon = canvas(image.width * scale, image.height * scale);
    icon.getContext('2d').drawImage(image, 0, 0, icon.width, icon.height);
    if (photo) hint.textContent = `${image.width} × ${image.height} · ` + hint.textContent;
    image.close();
  }
  if (state !== active) return;
  state.files[index] = files;
  pick.replaceChildren(icon, label, hint);
}

function render() {
  let key = page || location.hash.slice(1) || window.initialTool;
  if (key === 'court' && !active) { location.replace('./court.html'); return; }
  if (typeof key !== 'string' || !Object.hasOwn(tools, key)) key = 'image-compress';
  if (active?.key === key) return;
  if (active) reset();
  active = { key, files: [] };
  if (!page) {
    const tool = tools[key];
    for (const link of document.querySelectorAll('nav a')) {
      if (link.hash === '#' + key) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    document.title = tool.title + ' · 小件工坊';
    $('#title').textContent = tool.title;
    $('#subtitle').textContent = tool.intro;
    $('#tip').textContent = tool.tip;
    $('#help').textContent = tool.help;
    $('details').open = false;
  }
  $('#inputs').replaceChildren($('#' + key).content.cloneNode(true));
  $('#inputs').disabled = $('#demo').disabled = false;
  document.querySelectorAll('.drop').forEach((zone, i) => mountPicker(zone, i, active));
  if (key === 'color-contrast') initColor();
  if (key === 'image-compress') {
    const buttons = document.querySelectorAll('.presets button');
    function mark() {
      for (const button of buttons) button.setAttribute('aria-pressed', button.textContent === $('#target').value);
    }
    for (const btn of buttons) btn.onclick = () => { reset(); $('#target').value = btn.textContent; mark(); };
    $('#target').oninput = mark;
    mark();
  }
  window.scrollTo(0, 0);
}

// Synthetic fixtures are created in memory and never requested from a server.
function canvas(w, h) {
  return Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h))
  });
}
function landscape(w, h) {
  const c = canvas(w,h), ctx = c.getContext('2d');
  ctx.scale(w/288, h/208);
  const sky = ctx.createLinearGradient(0, 0, 0, 160);
  sky.addColorStop(0, '#90d4e1'); sky.addColorStop(1, '#fff0c6');
  ctx.fillStyle = sky; ctx.fillRect(0,0,288,208);
  ctx.fillStyle = '#ff8348'; ctx.beginPath(); ctx.arc(203, 59, 27, 0, 2*Math.PI); ctx.fill();
  for (const [color, points] of [
    ['#65af9e', [0,118,36,97,56,100,111,60,160,105,183,91,251,122,288,74]],
    ['#177977', [0,126,36,144,86,131,140,148,172,115,212,125,266,91,288,100]],
    ['#f7bb62', [0,170,98,163,151,169,207,151,288,137]],
    ['#164e49', [0,141,68,154,113,187,182,202,245,168,288,164]]
  ]) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0,208);
    for (let i = 0; i < points.length; i+=2) ctx.lineTo(points[i], points[i+1]);
    ctx.lineTo(288,208); ctx.fill();
  }
  return c;
}
const encode = (c, type, quality) => new Promise((resolve, reject) => {
  c.toBlob(blob => blob ? resolve(blob) : reject(new Error(tr('图片编码失败，请改用尺寸更小的图片。','Encoding failed. Try a smaller image.'))), type, quality);
});
$('#demo').onclick = () => busy(async state => {
  const file = (name, body) => new File([body], name);
  if (state.key === 'csv-diff') {
    $('#key').value = 'id';
    if (english) {
      await setFiles(state, 0, [file('original.csv','id,item,qty\n01,Box,12\n02,Ink,5')]);
      if (state === active) await setFiles(state, 1, [file('updated.csv','id,item,qty\n01,Box,15\n03,Paper,30')]);
      return;
    }
    await setFiles(state, 0, [file('旧版.csv', 'id,品名,数量\n01,木盒,12\n02,墨水,5')]);
    if (state === active) await setFiles(state, 1, [file('新版.csv', 'id,品名,数量\n01,木盒,15\n03,彩纸,30')]);
  } else if (state.key === 'batch-rename') {
    $('#prefix').value = 'trip-'; $('#start').value = 8;
    await setFiles(state, 0, ['photo10.jpg','photo2.jpg','photo3.jpg'].map(name => file(name, '')));
  } else if (state.key === 'csv-merge') {
    await setFiles(state, 0, [file('02.csv', 'qty,item\n12,Paper'),file('01.csv','item,qty\n"Pen, blue",8')]);
  } else if (state.key === 'image-pdf') {
    const first = await encode(landscape(960, 640), 'image/png');
    const second = await encode(landscape(640, 960), 'image/png');
    if (state === active) await setFiles(state, 0, [file('2.png',second), file('1.png',first)]);
  } else if (state.key === 'subtitle-shift' || state.key === 'srt-vtt') {
    if ($('#direction')) { $('#direction').value = '-1'; $('#offset').value = '250'; }
    await setFiles(state, 0, [file(tr('样例.srt','sample.srt'), english ? '1\n00:00:00,800 --> 00:00:02,400\nLights on.\n\n2\n00:00:02,500 --> 00:00:04,600\nThe boat sets sail.\n' : '1\n00:00:00,800 --> 00:00:02,400\n灯亮了。\n\n2\n00:00:02,500 --> 00:00:04,600\n小船驶出港口。\n')]);
  } else if (state.key === 'image-compress') {
    const blob = await encode(landscape(1920, 1280), 'image/png');
    if (state === active) await setFiles(state, 0, [file(tr('山间日落.png','sunset.png'), blob)]);
  } else if (state.key === 'color-contrast') {
    $('#fg').value = '#777777'; $('#bg').value = '#FFFFFF'; previewColor();
  } else {
    const files = [];
    for (let i = 1; i <= 10; i++) {
      const c = canvas(96, 64), ctx = c.getContext('2d');
      ctx.fillStyle = i === 5 ? '#ff6633' : '#236a66';
      if (i !== 10) ctx.fillRect(i === 2 ? 42 : 32, 16, i === 8 ? 44 : 32, 32);
      files.push(file(tr(`样例-${i}.png`,`sample-${i}.png`), await encode(c, 'image/png')));
    }
    if (state === active) await setFiles(state, 0, files);
  }
});


async function decode(file, pngOnly) {
  const header = new Uint8Array(await file.slice(0,12).arrayBuffer());
  const png = [137,80,78,71,13,10,26,10].every((v,i) => v === header[i]);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const webp = String.fromCharCode(...header.slice(0,4),...header.slice(8)) === 'RIFFWEBP';
  if (!png && (pngOnly || !(jpeg || webp))) fail(pngOnly ? tr('请选择 PNG 文件。','Select PNG files.') : tr('请选择 JPG、PNG 或 WebP 图片。','Choose JPG, PNG or WebP images.'));
  let image;
  try { image = await createImageBitmap(file); }
  catch { fail(tr('无法解码图片，请检查文件或更换浏览器。','Could not decode the image. Check the file or browser.')); }
  if (pngOnly ? Math.max(image.width, image.height) > 2048 : image.width * image.height > 32e6) {
    image.close();
    fail(pngOnly ? tr('PNG 最长边不能超过 2048 像素。','PNG edges may not exceed 2,048 pixels.') : tr('照片不能超过 3200 万像素。','Choose an image up to 32 megapixels.'));
  }
  return image;
}

async function compress(state) {
  const [file] = needFiles(state.files[0]);
  const limit = Number($('#target').value) * 1024;
  const image = await decode(file, false);
  const c = canvas(1, 1), ctx = c.getContext('2d');
  let scale = Math.min(1, 4096 / Math.max(image.width, image.height));
  try {
    for (let step = 0; step < 12 && active === state; step++) {
      c.width = Math.max(1, Math.floor(image.width * scale));
      c.height = Math.max(1, Math.floor(image.height * scale));
      ctx.fillStyle = 'white'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, c.width, c.height);
      let low = .38, high = .97;
      let best = await encode(c, 'image/jpeg', low);
      if (best.size > limit) {
        scale *= Math.min(.85, Math.sqrt(limit / best.size) * .9);
        continue;
      }
      for (let i = 0; i < 8 && state === active; i++) {
        const q = i === 0 ? high : (low + high)/2;
        const candidate = await encode(c, 'image/jpeg', q);
        if (candidate.size <= limit) {
          best = candidate; low = q;
          if (low === high) break;
        } else high = q;
      }
      return { blob: best, name: 'compressed.jpg', title: tr(`${bytes(best.size)} · ${c.width} × ${c.height} 像素`,`${bytes(best.size)} · ${c.width} × ${c.height} px`), label: tr('下载 JPG','Download JPG') };
    }
    fail(tr('这个目标太小，请提高文件上限。','Choose a higher size limit.'));
  } finally { image.close(); }
}

async function read(file) {
  try { return new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer()).replace(/\r\n?/g, '\n'); }
  catch { fail(tr('读取失败，请检查文件并使用 UTF-8 编码。','Could not read file. Use UTF-8 encoding.')); }
}

function parseCSV(source, key) {
  // Accept quoted commas, newlines, and escaped quotes. Reject ambiguous input.
  const rows = new Map();
  let headerLength = 0;
  let header, line = [], field = '', quoted = false, closed = false, cells = 0;
  function finish() {
    if (line.length === 1 && !line[0]) return;
    if (!header) {
      header = line;
      headerLength = header.join('').length;
      if (new Set(header).size !== header.length || header.some(v => !v.trim())) fail(tr('列名为空或重复。','Empty or duplicate headers.'));
      if (key !== null && !header.includes(key)) fail(tr(`缺少唯一键列“${key}”。`,`Key column “${key}” is missing.`));
    } else {
      if (line.length !== header.length) fail(tr(`第 ${rows.size+1} 条记录列数与表头不符。`,`Column count differs on row ${rows.size+1}.`));
      const record = Object.fromEntries(header.map((name,i) => [name, line[i]]));
      const id = key === null ? String(rows.size) : record[key];
      if (!id.trim() || rows.has(id)) fail(tr(`第 ${rows.size+1} 条记录的唯一键为空或重复。`,`Empty or repeated key on row ${rows.size+1}.`));
      rows.set(id, record);
      if (rows.size * headerLength > 4 * MB) fail(tr('列名过长，结果文件太大。','Headers are too long for the output.'));
      if (rows.size > 20000) fail(tr('每版最多处理 2 万条记录。','Limit each file to 20,000 rows.'));
    }
  }
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i] ?? '\n';
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (source[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === ',' || ch === '\n') {
      if (++cells > 200001) fail(tr('每版最多处理 20 万个单元格。','Limit each file to 200,000 cells.'));
      line.push(field); field = ''; closed = false;
      if (ch === '\n') { finish(); line = []; }
    } else if (closed || (ch === '"' && field)) fail(tr('CSV 引号格式有误。','Invalid CSV quoting.'));
    else if (ch === '"') quoted = true;
    else field += ch;
  }
  if (quoted || !header) fail(tr('CSV 缺少表头或引号未闭合。','Missing header or unclosed quote.'));
  return {header, rows};
}
async function compare(state) {
  const key = $('#key').value;
  const a = needFiles(state.files[0])[0], b = needFiles(state.files[1])[0];
  const left = parseCSV(await read(a), key), right = parseCSV(await read(b), key);
  const names = new Set(right.header);
  if (names.size !== left.header.length || left.header.some(h => !names.has(h))) fail(tr('两版表格的列名不一致。','Headers do not match.'));
  const added = [], removed = [], changed = [], rows = [];
  const preview = (...row) => { if (rows.length < 30) rows.push(row); };
  for (const [id, old] of left.rows) {
    const current = right.rows.get(id);
    if (!current) {
      removed.push(old); preview(id, tr('删除','Removed'), tr('整行','Entire row'), '—');
    } else {
      const fields = [];
      for (const h of left.header) {
        if (old[h] !== current[h]) {
          fields.push({column: h, before: old[h], after: current[h]});
          preview(id, h, old[h], current[h]);
        }
      }
      if (fields.length) changed.push({id, fields});
    }
  }
  for (const [id, record] of right.rows) {
    if (!left.rows.has(id)) { added.push(record); preview(id, tr('新增','Added'), '—', tr('整行','Entire row')); }
  }
  return {
    blob: report({key, added, removed, changed}), name: 'diff.json', label: tr('下载 JSON','Download JSON'),
    title: tr(`新增 ${added.length} · 删除 ${removed.length} · 修改 ${changed.length} 行`,`${added.length} added · ${removed.length} removed · ${changed.length} modified`),
    view: rows.length ? table([key, tr('变更预览','Change'), tr('旧版','Original'), tr('新版','Updated')], rows) : text('p',tr('两版数据相同。','The files match.'))
  };
}

const timing = /^(\d{2,4}:[0-5]\d:[0-5]\d,\d{3})[ \t]+-->[ \t]+(\d{2,4}:[0-5]\d:[0-5]\d,\d{3})$/;
function ms(stamp) {
  const [h,m,s,f] = stamp.split(/[:,]/).map(Number);
  return ((60*h + m)*60 + s)*1000 + f;
}
const pad = (n,w=2) => String(Math.floor(n)).padStart(w, '0');
function time(v) { return `${pad(v/36e5)}:${pad(v/6e4%60)}:${pad(v/1000%60)},${pad(v%1000,3)}`; }
async function shift(state) {
  const vtt = state.key === 'srt-vtt';
  const delta = vtt ? 0 : $('#offset').value * $('#direction').value;
  const source = await read(needFiles(state.files[0])[0]);
  const cues = source.replace(/^\n+|\n+$/g,'').split(/\n(?:[ \t]*\n)+/).map((cue,i) => {
    const lines = cue.split('\n'), t = timing.exec(lines[1]);
    if (!t || !/^\d+$/.test(lines[0]) || !lines.slice(2).join('').trim() || lines.slice(2).some(s => timing.test(s)))
      fail(tr(`第 ${i+1} 段不符合 SRT 格式。`,`Invalid SRT format in cue ${i+1}.`));
    const start = ms(t[1]) + delta, end = ms(t[2]) + delta;
    if (start < 0) fail(tr(`第 ${i+1} 段提前后早于零点，请减小偏移量。`,`Cue ${i+1} would start before zero. Reduce the offset.`));
    if (end <= start) fail(tr(`第 ${i+1} 段结束时间应晚于开始时间。`,`Cue ${i+1} must end after it starts.`));
    if (vtt) {
      const caption = lines.slice(2).join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
      return `${t[1].replace(',', '.')} --> ${t[2].replace(',', '.')}\n${caption}`;
    }
    lines[1] = time(start) + ' --> ' + time(end);
    return lines.join('\n');
  });
  const result = (vtt ? 'WEBVTT\n\n' : '') + cues.join('\n\n') + '\n';
  if (vtt) return {blob:new Blob([result], {type:'text/vtt;charset=utf-8'}), name:'captions.vtt',
    label:tr('下载 VTT','Download VTT'), title:tr(`共 ${cues.length} 段字幕`,`${cues.length} cues`), view:text('pre',result.slice(0,1600))};
  return {
    blob: new Blob([result], {type: 'text/plain;charset=utf-8'}), name: 'shifted.srt', label: tr('下载 SRT','Download SRT'),
    title: tr(`共 ${cues.length} 段 · ${delta < 0 ? '提前' : '延后'} ${Math.abs(delta)} 毫秒`,`${cues.length} cues · ${Math.abs(delta)} ms ${delta < 0 ? 'earlier' : 'later'}`),
    view: text('pre', result.length > 1600 ? result.slice(0, 1600) + '\n…' : result)
  };
}

function renamePlan(state) {
  const prefix = $('#prefix').value, start = Number($('#start').value);
  if (!/^[\p{L}\p{N}_ -]{1,64}$/u.test(prefix) || !prefix.trim() || prefix.trimStart() !== prefix)
    fail(tr('前缀请使用文字、数字、空格、短横线或下划线。', 'Use letters, numbers, spaces, hyphens or underscores, without leading spaces.'));
  const files = needFiles(state.files[0]);
  const digits = Math.max(3, String(start + files.length - 1).length);
  const sources = new Set(files.map(f => f.name.normalize().toLowerCase()));
  const plan = files.map(({name}, i) => {
    const pos = name.lastIndexOf('.');
    const ext = pos > 0 ? name.slice(pos) : '';
    if (ext && !/^\.[\p{L}\p{N}_-]{1,24}$/u.test(ext)) fail(tr('请检查扩展名中的特殊符号。','Check for unsupported filename extensions.'));
    const to = prefix + String(start+i).padStart(digits,'0') + ext;
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(to) ||
        (to !== name && sources.has(to.normalize().toLowerCase()))) fail(tr('目标名称已被占用或保留，请更换前缀。','Reserved or overlapping names. Change the prefix.'));
    return {from:name, to};
  });
  return {blob:report(plan), name:'rename-plan.json', label:tr('下载 JSON','Download JSON'),
    title:tr(`${files.length} 条建议 · 原件未修改`,`${files.length} suggestions · originals unchanged`),
    view:table([tr('原文件名','Original'),tr('建议名称','Proposed')],plan.map(p => [p.from,p.to]))};
}

async function mergeCSV(state) {
  const lines = [], stats = [];
  function append(fields) {
    if (fields.some(v => /^[\s\u0000-\u001f]*[=+@＝＋＠－-]/u.test(v) || /^[\r\n\t]/.test(v)))
      fail(tr('存在疑似公式，请检查原文件后再合并。','Formula-like content detected. Check the original files.'));
    lines.push(fields.map(v => '"' + v.replaceAll('"','""') + '"').join(','));
  }
  let columns, cells = 0;
  for (const file of needFiles(state.files[0])) {
    const {header, rows} = parseCSV(await read(file), null);
    if (!columns) { columns = header; append(columns); }
    const names = new Set(header);
    if (header.length !== columns.length || columns.some(h => !names.has(h)))
      fail(tr('各表列名必须一致，列顺序可不同。','Use the same column names in every file. Order may differ.'));
    cells += (rows.size + 1) * columns.length;
    if (cells > 250000) fail(tr('请分批合并，每批最多 25 万个单元格。','Merge up to 250,000 cells at a time.'));
    for (const row of rows.values()) append(columns.map(h => row[h]));
    stats.push([file.name, rows.size]);
  }
  return {blob:new Blob(['\ufeff',lines.join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8'}), name:'merged.csv',
    label:tr('下载 CSV','Download CSV'),title:tr(`合并为 ${lines.length-1} 行`,`${lines.length-1} rows combined`),
    view:table([tr('文件名','File'),tr('行数','Rows')], stats)};
}

// PDF objects contain ASCII metadata only. Keep JPEG streams binary; offsets are byte offsets.
async function imagePDF(state) {
  const files = needFiles(state.files[0]);
  const parts = [], offsets = [0], stats = [];
  let size = 0;
  function write(data) { parts.push(data); size += typeof data === 'string' ? data.length : data.size; }
  function object(id, body, stream) {
    offsets[id] = size;
    write(`${id} 0 obj\n<< ${body}`);
    if (stream) {
      write(` /Length ${stream.size} >>\nstream\n`); write(stream); write('\nendstream');
    } else write(' >>');
    write('\nendobj\n');
  }
  write('%PDF-1.4\n');
  object(1,'/Type /Catalog /Pages 2 0 R');
  object(2,`/Type /Pages /Count ${files.length} /Kids [${files.map((_,i) => `${3+3*i} 0 R`).join(' ')}]`);
  for (const [i,file] of files.entries()) {
    if (active !== state) return;
    message(tr(`正在处理第 ${i+1} 页…`,`Processing page ${i+1}…`));
    const image = await decode(file,false);
    const scale = Math.min(1,2400/Math.max(image.width,image.height));
    const c = canvas(Math.round(image.width*scale), Math.round(image.height*scale));
    const ctx = c.getContext('2d');
    try {
      ctx.fillStyle = 'white'; ctx.fillRect(0,0,c.width,c.height);
      ctx.drawImage(image,0,0,c.width,c.height);
    } finally { image.close(); }
    const jpeg = await encode(c,'image/jpeg',.9);
    const [w,h] = [c.width,c.height]; c.width = c.height = 1;
    const [pw,ph] = $('#paper').value === 'fit' ? [w*.75,h*.75] : w>h ? [842,595] : [595,842];
    const k = Math.min(pw/w, ph/h), id = 3+i*3;
    const matrix = [w*k,0,0,h*k,Math.max(0,pw-w*k)/2,Math.max(0,ph-h*k)/2].map(n=>n.toFixed(4)).join(' ');
    object(id, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im ${id+1} 0 R >> >> /Contents ${id+2} 0 R`);
    object(id+1,`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,jpeg);
    object(id+2,'',new Blob([`q ${matrix} cm /Im Do Q`]));
    stats.push([i+1,file.name,`${w} × ${h}`]);
    if (size > 80*MB) fail(tr('文件过大，请分批转换。','PDF too large. Try smaller batches.'));
  }
  const xref = size;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const n of offsets.slice(1)) write(`${String(n).padStart(10,'0')} 00000 n \n`);
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return {blob:new Blob(parts,{type:'application/pdf'}), name:'images.pdf',label:tr('下载 PDF','Download PDF'),
    title:tr(`${files.length} 页 · ${bytes(size)}`,`${files.length} pages · ${bytes(size)}`),
    view:table([tr('页码','Page'), tr('文件名','File'),tr('像素','Pixels')],stats)};
}

function hex(value) {
  if (!/^#?(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value)) return '';
  const v = value.replace('#','').toUpperCase();
  return '#' + (v.length === 3 ? v.replace(/./g,'$&$&') : v);
}
function initColor() {
  for (const box of document.querySelectorAll('.swatch')) {
    const [color, input] = box.children;
    color.oninput = () => { input.value = color.value.toUpperCase(); previewColor(); };
    input.oninput = previewColor;
  }
  $('.swap').onclick = () => {
    reset();
    const fg = $('#fg'), bg = $('#bg');
    [fg.value, bg.value] = [bg.value, fg.value];
    previewColor();
  };
  previewColor();
}
function previewColor() {
  const fg = hex($('#fg').value), bg = hex($('#bg').value);
  if (fg && bg) {
    $('#fg').previousElementSibling.value = fg;
    $('#bg').previousElementSibling.value = bg;
    $('#color-preview').style.color = fg;
    $('#color-preview').style.backgroundColor = bg;
  }
}
function luminance(hex) {
  const [r,g,b] = hex.substring(1).match(/../g).map(value => {
    const c = parseInt(value,16)/255;
    return c <= .04045 ? c/12.92 : ((c + .055)/1.055)**2.4;
  });
  return .2126*r + .7152*g + .0722*b;
}
function contrast() {
  const fg = hex($('#fg').value), bg = hex($('#bg').value);
  if (!fg || !bg) fail(tr('请填写 3 位或 6 位十六进制颜色，例如 #FFF。','Enter a 3- or 6-digit hex color, such as #FFF.'));
  const a = luminance(fg), b = luminance(bg);
  const ratio = (Math.max(a,b) + .05)/(Math.min(a,b) + .05);
  const normal = {AA: ratio >= 4.5, AAA: ratio >= 7}, large = {AA: ratio >= 3, AAA: ratio >= 4.5};
  const pass = v => v ? tr('通过','Pass') : tr('未通过','Fail');
  return {
    blob: report({foreground:fg, background:bg, ratio, normal, large}), name: 'contrast.json', label:tr('下载 JSON','Download JSON'),
    title: tr(`对比度 ${ratio.toFixed(4)} ∶ 1`,`Contrast ${ratio.toFixed(4)} : 1`),
    view: table([tr('文字大小','Text size'),'AA','AAA'], [[tr('普通文字','Normal'),pass(normal.AA),pass(normal.AAA)],[tr('大字','Large'),pass(large.AA),pass(large.AAA)]])
  };
}


// Keep just three frames. Align visible bounds before comparing RGB values.
function measure(image) {
  const {width:w,height:h} = image;
  const c = canvas(w,h), ctx = c.getContext('2d');
  ctx.drawImage(image,0,0);
  const data = ctx.getImageData(0,0,w,h).data;
  c.width = 1;
  let left=w, top=h, right=-1, bottom=-1, count=0;
  for (let y=0;y<h;y++) {
    for (let x=0;x<w;x++) {
      if (data[4*(y*w+x)+3]<128) continue;
      count++;
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
    }
  }
  if (!count) return null;
  return { x:(left+right)/2, bottom, width:right-left+1, height:bottom-top+1,
    count, data, stride:w, start:top*w+left };
}
function isFlash(a,b,c) {
  let stable = 0, changed = 0;
  for (let y=0;y<b.height;y++) {
    for (let x=0;x<b.width;x++) {
      const offset = y*b.stride+x;
      const i = 4*(a.start+offset), j = 4*(b.start+offset), k = 4*(c.start+offset);
      if (a.data[i+3] < 128 || b.data[j+3] < 128 || c.data[k+3] < 128) continue;
      if (a.data[i] !== c.data[k] || a.data[i+1] !== c.data[k+1] || a.data[i+2] !== c.data[k+2]) continue;
      stable++;
      if (Math.max(Math.abs(a.data[i]-b.data[j]), Math.abs(a.data[i+1]-b.data[j+1]),
        Math.abs(a.data[i+2]-b.data[j+2])) >= 50) changed++;
    }
  }
  return stable >= Math.max(4, b.count/2) && changed >= .2*stable;
}
function issues(a,b,c) {
  if (!b) return [tr('空帧','Blank')];
  if (!a || !c) return [];
  const flags = [];
  const jump = (u,v,w) => (v-u)*(w-v)<0 && Math.abs(v-(u+w)/2)>=2;
  if (jump(a.x,b.x,c.x) || jump(a.bottom,b.bottom,c.bottom)) flags.push(tr('位置跳动','Jump'));
  if (a.width === c.width && a.height === c.height) {
    if (Math.abs(a.width-b.width)/a.width>=.2 || Math.abs(a.height-b.height)/a.height>=.2)
      flags.push(tr('尺寸突变','Resize'));
    if (a.width === b.width && a.height === b.height && isFlash(a,b,c)) flags.push(tr('闪色','Flash'));
  }
  return flags;
}
async function checkFrames(state) {
  const files = needFiles(state.files[0]);
  const frames = [];
  let a,b, width,height;
  function record(index, next) {
    frames.push({frame:index+1, filename:files[index].name, issues:issues(a,b,next)});
  }
  for (let i = 0; i < files.length; i++) {
    if (active !== state) return;
    message(tr(`正在检测第 ${i+1} / ${files.length} 帧…`,`Checking frame ${i+1} / ${files.length}…`));
    const image = await decode(files[i], true);
    let c;
    try {
      if (!i) {
        width = image.width; height = image.height;
        if (width * height * files.length > 40e6) fail(tr('序列超过 4000 万像素，请分批检测。','More than 40 megapixels. Split the sequence.'));
      }
      if (width !== image.width || height !== image.height) fail(tr(`第 ${i+1} 帧的尺寸与首帧不一致。`,`Frame ${i+1} has a different size.`));
      c = measure(image);
    } finally { image.close(); }
    if (i) record(i-1,c);
    a=b; b=c;
  }
  record(files.length-1,null);
  const alerts = frames.filter(f => f.issues.length);
  return {
    blob: report({width,height,frames}), name:'frames.json', label:tr('下载 JSON','Download JSON'),
    title: tr(`${frames.length} 帧中有 ${alerts.length} 帧建议复核`,`${alerts.length} of ${frames.length} frames flagged`),
    view: alerts.length ? table([tr('序号','Frame'),tr('文件名','File'),tr('复核项','Review')],alerts.map(f => [f.frame,f.filename,f.issues.join(tr('、',', '))])) :
      text('p',tr('未发现符合上述条件的异常帧。','No anomalies found with these checks.'))
  };
}

window.addEventListener('hashchange', render);
render();
})();
