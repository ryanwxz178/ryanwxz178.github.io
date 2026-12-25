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
  // Search and the chips narrow the grid. A card matches when it is in the chosen category and every
  // word appears in its own-language title and description or in its English topic.
  const find = $('#find'), chips = [...document.querySelectorAll('.chip')], sections = [...document.querySelectorAll('.tool-grid section')];
  const categories = $('.categories'), expand = $('.expand'), tools = $('#tools');
  let category = 'all';
  const showCategories = open => {
    expand.setAttribute('aria-expanded', open);
    categories.classList.toggle('expanded', open);
  };
  expand.onclick = () => showCategories(!categories.classList.contains('expanded'));
  const filter = () => {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const section of sections) {
      let matches = 0;
      for (const card of section.querySelectorAll('.card')) {
        const inGroup = category === 'all' || section.dataset.group === category || (category === 'new' && card.hasAttribute('data-new'));
        const hit = inGroup && words.every(word => card.dataset.search.includes(word));
        card.hidden = !hit;
        if (hit) matches++;
      }
      section.hidden = !matches;
      section.querySelector('h2 span').textContent = matches;
      shown += matches;
    }
    const filtered = words.length > 0 || category !== 'all';
    $('#picks').hidden = $('#picks-title').hidden = filtered;
    $('#filter-info').hidden = !filtered;
    $('#count').textContent = tr(`找到 ${shown} 个工具`, `${shown} ${shown === 1 ? 'tool' : 'tools'} found`);
    let games=0;
    for (const item of document.querySelectorAll('#game-hits [data-search]')) {
      item.hidden = !words.length || category !== 'all' || !words.every(w => item.dataset.search.includes(w));
      if (!item.hidden) games++;
    }
    if ($('#game-hits')) $('#game-hits').hidden = !games;
    if (games) $('#count').textContent += tr(` · ${games} 款游戏`, ` · ${games} ${games === 1 ? 'game' : 'games'}`);
    $('#empty').hidden = shown + games > 0;
  };
  const choose = chip => {
    category = chip.dataset.group;
    for (const other of chips) other.setAttribute('aria-pressed', other === chip);
    showCategories(false);
    filter();
    const strip = $('#categories');
    if (strip.scrollWidth > strip.clientWidth) strip.scrollLeft = chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2;
    if (tools.getBoundingClientRect().top < $('header').offsetHeight) tools.scrollIntoView();
  };
  for (const chip of chips) chip.onclick = () => choose(chip);
  $('#clearFilter').onclick = () => {
    find.value = '';
    choose(chips[0]);
    find.form.scrollIntoView({block:'nearest'});
    chips[0].focus({preventScroll:true});
  };
  find.onfocus = () => find.form.scrollIntoView({block:'nearest'});
  find.oninput = filter;
  find.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (find.value) { find.value = ''; filter(); }
    else if (category !== 'all') choose(chips[0]);
    showCategories(false);
  });
  find.form.onsubmit = event => {
    event.preventDefault();
    filter();
    showCategories(false);
    const first = $('.tool-grid .card:not([hidden])') || $('#game-hits [data-search]:not([hidden])');
    if (!first) return find.focus();
    const target = $('#picks').hidden ? first : $('#picks a');
    target.focus({preventScroll:true});
    // Keep the query in view, so a second search needs no trip back to the top.
    find.form.scrollIntoView({block:'start'});
  };
  filter();
  const views = document.querySelectorAll('.viewswitch button');
  for (const button of views) button.onclick = () => {
    for (const other of views) other.setAttribute('aria-pressed', other === button);
    $('.catalog').classList.toggle('as-list', button.dataset.view === 'list');
  };
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !$('dialog[open]') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      event.preventDefault();
      find.focus();
      find.select();
    }
  });
  // The example runs the same conversion as the full tool.
  const demoInput = $('#demoInput'), demoOutput = $('#demoOutput');
  const show = () => {
    try {
      demoOutput.textContent = english ? (() => { const c = countText(demoInput.value); return `${c.words} ${c.words === 1 ? 'word' : 'words'} · ${c.chars} characters`; })() : rmbUpper(demoInput.value);
      demoOutput.classList.remove('bad');
    } catch {
      demoOutput.textContent = tr('请输入金额，例如 1234.56', 'Type some text to count');
      demoOutput.classList.add('bad');
    }
  };
  demoInput.oninput = show;
  show();
  return;
}
const topics = [...document.querySelectorAll('.reading nav a')];
if (topics.length) {
  const targets = topics.map(a => document.getElementById(a.hash.slice(1)));
  const syncTopic = () => {
    const active = targets.filter(node => node.getBoundingClientRect().top <= 116).length - 1;
    const end = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const selected = end ? topics.length - 1 : Math.max(0, active);
    topics.forEach((a,i) => {
      if (i === selected) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
  };
  syncTopic();
  addEventListener('scroll', syncTopic, {passive:true});
}
if (!$('#workbench')) return; // About, contact and policy pages carry no tool.
const menu = $('.side-menu');
if (menu) {
  // On phones the directory starts folded, so the tool comes first and the list stays one tap away.
  const narrow = matchMedia('(max-width: 900px)');
  const fold = () => { menu.open = !narrow.matches && page !== 'try-on'; };
  narrow.addEventListener('change', fold);
  menu.addEventListener('click', event => { if (narrow.matches && event.target.closest('a')) menu.open = false; });
  fold();
}
if ($('#navFind')) {
  const find = $('#navFind'), sections = [...document.querySelectorAll('.side-list section')];
  const scroller = $('.layout > nav');
  let beforeSearch;
  const search = () => {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // Searching temporarily opens matching groups. Clearing restores the user's own choices.
    if (words.length && !beforeSearch) beforeSearch = sections.map(s => s.querySelector('details').open);
    sections.forEach((section, i) => {
      let shown = 0;
      for (const link of section.querySelectorAll('a')) {
        const hit = words.every(word => link.dataset.search.includes(word));
        link.hidden = !hit;
        if (hit) shown++;
      }
      section.hidden = !shown;
      if (beforeSearch) section.querySelector('details').open = words.length ? !!shown : beforeSearch[i];
    });
    if (!words.length) beforeSearch = null;
    $('#navEmpty').hidden = sections.some(section => !section.hidden);
    scroller.scrollTop = $('.side-list').scrollTop = 0;
  };
  find.oninput = search;
  find.onkeydown = event => {
    if (event.key === 'Escape' && find.value) {
      event.preventDefault();
      event.stopPropagation();
      find.value = '';
      search();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      $('.side-list details[open] a:not([hidden])')?.focus();
    }
  };
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || $('dialog[open], .map-expanded')) return;
    if (event.key === '/' && !event.target.closest('input,textarea,select,[contenteditable]')) {
      event.preventDefault();
      menu.open = true;
      find.focus();
      find.select();
    } else if (event.key === 'Escape' && menu.contains(event.target) && matchMedia('(max-width: 900px)').matches) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
}
if ($('#copyLink')) {
  if (!/^https?:$/.test(location.protocol)) $('#copyLink').hidden = true;
  let timer;
  $('#copyLink').onclick = async () => {
    const state = $('#copyState');
    clearTimeout(timer);
    try {
      const sample = page === 'try-on' && $('#copyLink').dataset.sample;
      const set = page === 'try-on' && $('#copyLink').dataset.outfits;
      const hash = /^(?:[0-9]|[1-7][0-9]|80)$/.test(sample) ? '#look=' + sample :
        /^[0-2](?:\.(?:[0-9]|1[0-9]|2[0-6])){1,4}$/.test(set) ? '#set=' + set : '';
      await navigator.clipboard.writeText(location.origin + location.pathname + hash);
      state.textContent = hash ? tr('已复制样片链接','Sample link copied') : tr('链接已复制', 'Link copied');
    } catch { state.textContent = tr('请复制地址栏中的链接', 'Copy the URL from your address bar'); }
    timer = setTimeout(() => state.textContent = '', 3200);
  };
}
if (page === 'court') return; // The court has its own form and calculations.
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

function complete(key) {
}
function reset() {
  active.disposePreview?.();
  active.disposePreview = null;
  if (active.url) URL.revokeObjectURL(active.url);
  active.url = null;
  $('#result').hidden = $('#notice').hidden = true;
  $('#preview').replaceChildren();
  $('#save').removeAttribute('href');
}
function message(value, error = false) {
  const notice = $('#notice');
  notice.textContent = value;
  notice.className = error ? 'error' : '';
  notice.setAttribute('role', error ? 'alert' : 'status');
  notice.hidden = false;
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
    if (view instanceof HTMLMediaElement) {
      view.src = state.url;
      state.disposePreview = () => { view.pause(); view.removeAttribute('src'); view.load(); };
    }
    if (view) $('#preview').append(view);
    if (blob.type.startsWith('image/')) {
      $('#preview').append(Object.assign(new Image(), {src: state.url, alt: tr('处理后的图片','Processed image')}));
    }
    $('#result').hidden = false;
    $('#summary').focus({preventScroll: true});
    $('#result').scrollIntoView({block: 'nearest'});
    complete(state.key);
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
  const photo = state.key === 'image-compress' || state.key === 'image-resize';
  const icon = photo ? landscape(288, 208) : pickerMark(PICKER_MARKS[state.key] || 'files');
  if (photo) icon.className = 'sample';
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
  const rule = simple[state.key]?.files;
  if (rule) return takeFiles(state, files, rule, pick);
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

// A declarative tool states how many files it takes and how large they may be. A tool that takes
// several keeps them in the order chosen, and one that shows a list of what it got is told here.
async function takeFiles(state, files, rule, pick) {
  const size = files.reduce((sum, f) => sum + f.size, 0);
  if (rule.many) {
    const [least, most] = rule.count;
    if (files.length < least || files.length > most) fail(tr(`请选择 ${least} 至 ${most} 个文件。`, `Select ${least} to ${most} files.`));
    if (files.some(f => f.size > rule.mb * MB)) fail(tr(`单个文件超过 ${rule.mb} MB，请减小后重试。`, `A file exceeds ${rule.mb} MB.`));
    if (size > rule.total * MB) fail(tr(`文件合计超过 ${rule.total} MB，请分批处理。`, `The files exceed ${rule.total} MB in all. Try them in parts.`));
  } else {
    if (files.length !== 1) fail(tr('请一次只选择一个文件。', 'Select one file at a time.'));
    if (size > rule.mb * MB) fail(tr(`文件超过 ${rule.mb} MB，请减小后重试。`, `Files exceed ${rule.mb} MB.`));
  }
  if (files.some(f => !f.size)) fail(tr('文件为空，请重新选择。', 'Empty file. Choose a different file.'));
  let icon = pick.firstChild;
  const hint = text('span', bytes(size) + tr(' · 点击重新选择', ' · Click to change'));
  if (rule.thumb) {
    const image = await decode(files[0], false);
    const scale = Math.min(1, 480 / Math.max(image.width, image.height));
    icon = canvas(image.width * scale, image.height * scale);
    icon.getContext('2d').drawImage(image, 0, 0, icon.width, icon.height);
    hint.textContent = `${image.width} × ${image.height} · ` + hint.textContent;
    image.close();
  }
  if (state !== active) return;
  state.files[0] = files;
  pick.replaceChildren(icon, text('strong', rule.many ? tr(`已选 ${files.length} 个文件`, `${files.length} files selected`) : files[0].name), hint);
  await rule.picked?.(state, files, pick);
}
// A drop zone is created by script, so its line drawing is built here in the same style as the directory.
const PICKER_MARKS = {'csv-diff': 'sheet', 'subtitle-shift': 'sub', 'frame-check': 'frames', 'csv-merge': 'merge', 'srt-vtt': 'sub',
  'batch-rename': 'files', 'image-pdf': 'pdf', 'subtitle-clean': 'sub', 'hash': 'hash', 'base64': 'base64',
  'image-crop': 'photo', 'image-redact': 'photo', 'image-watermark': 'photo', 'image-palette': 'photo',
  'image-icon': 'photo', 'image-gif': 'frames', 'image-stitch': 'frames',
  'video-frame': 'video', 'video-gif': 'video', 'audio-extract': 'audio', 'qr-read': 'qr',
  'image-unwatermark': 'eraser', 'video-unwatermark': 'video'};
const PICKER_DRAWINGS = {
  photo: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-5 3 3 5-6 5 6"/>',
  audio: '<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
  qr: '<path d="M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm9 0v-3h4v4h-4zm7-3h2v4m-9 3v2h4m3-2v2h2"/>',
  sheet: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 10h16M12 4v16"/>',
  sub: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 14.5h5M14.5 14.5H17M7 17h3"/>',
  frames: '<rect x="3" y="4" width="9" height="8" rx="1.5"/><rect x="12" y="12" width="9" height="8" rx="1.5"/><path d="M12 8h4.5M16.5 8 15 6.5M16.5 8 15 9.5"/>',
  merge: '<path d="M4 6h4.5L14 12h6M4 18h4.5L14 12M17.5 9l3 3-3 3"/>',
  files: '<path d="M8 3h7l4 4v10H8z"/><path d="M15 3v4h4M16 21H4V8"/>',
  pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M9.5 13h5M9.5 16.5h5"/>',
  hash: '<path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h16M3.5 15h16"/>',
  base64: '<path d="M8 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5H16"/><path d="M9.5 9.5 11.5 8v8"/><ellipse cx="15.5" cy="12" rx="2.3" ry="4"/>',
  eraser: '<path d="m14.5 5.5 4 4L10 18H6.5l-3-3 11-9.5z"/><path d="m11 9 4 4M8 18h12"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>'
};
function pickerMark(name) {
  const template = document.createElement('template');
  template.innerHTML = '<svg class="placeholder" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + PICKER_DRAWINGS[name] + '</svg>';
  return template.content.firstChild;
}
function render() {
  let key = page || location.hash.slice(1) || window.initialTool;
  if (key === 'court' && !active) { location.replace('./court.html'); return; }
  if (typeof key !== 'string' || !Object.hasOwn(tools, key)) key = 'image-compress';
  // The local hash shell carries only the hand-written forms. Declarative tools have pages of their own.
  if (!page && simple[key]) key = 'image-compress';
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
    $('main > details').open = false;
  }
  const spec = simple[key];
  $('#inputs').replaceChildren(spec ? buildForm(spec) : $('#' + key).content.cloneNode(true));
  $('#inputs').disabled = $('#demo').disabled = false;
  document.querySelectorAll('.drop').forEach((zone, i) => mountPicker(zone, i, active));
  spec?.wire?.();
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
$('#demo').onclick = () => {
  // A declarative tool fills its form from its sample. The others build fixture files here.
  if (simple[active.key]) return sample(active);
  busy(async state => {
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
    }  });
};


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


// ---- Declarative tools ----------------------------------------------------------
// A tool is a form, a sample and a run function. The page builds its controls from the form, so
// none of these needs a hand-written template. Labels come in Chinese and English.
const simple = {};
const area = (id, label, value = '', rows = 8, mono = true) => ({k: 'area', id, label, value, rows, mono});
// A field may be kept from view with `secret`, for a password.
const line = (id, label, value = '', mono = true, secret = false) => ({k: 'text', id, label, value, mono, secret});
const count = (id, label, value, min, max) => ({k: 'num', id, label, value, min, max});
const pick = (id, label, options, value) => ({k: 'pick', id, label, options, value});
const check = (id, label, value = false) => ({k: 'check', id, label, value});
const colour = (id, label, value) => ({k: 'color', id, label, value, mono: true});
const drop = (label, types, note, many = false) => ({k: 'drop', id: 'drop', label, types, note, many});
const plain = string => new Blob([string], {type: 'text/plain;charset=utf-8'});
const sheet = string => new Blob([string], {type: 'text/csv;charset=utf-8'});
const excerpt = string => text('pre', string.length > 6000 ? string.slice(0, 6000) + '\n…' : string);
// English plurals in result titles.
const tally = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
const hexes = bytes => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
// A number from the form, checked against the limits the page states. An empty optional field gives 0.
function number(value, zh, en, min, max, optional = false) {
  if (optional && !String(value).trim()) return 0;
  const n = Number(value);
  if (!String(value).trim() || !Number.isFinite(n) || n < min || n > max)
    fail(tr(`${zh}请填写 ${min} 至 ${max} 之间的数。`, `${en} must be a number from ${min} to ${max}.`));
  return n;
}
function limit(source, max) {
  if (source.length > max) fail(tr(`内容超过 ${max} 个字符，请分批处理。`, `The limit is ${max} characters. Process it in parts.`));
}
function control(f) {
  const box = document.createElement('div');
  box.className = 'field f-' + f.k + (f.mono ? ' f-mono' : '');
  if (f.k === 'check') {
    const toggle = Object.assign(document.createElement('label'), {className: 'toggle'});
    toggle.append(Object.assign(document.createElement('input'), {type: 'checkbox', id: f.id, checked: f.value}), text('span', tr(...f.label)));
    box.append(toggle);
    return box;
  }
  if (f.k === 'drop') {
    const zone = Object.assign(document.createElement('div'), {className: 'drop'});
    Object.assign(zone.dataset, {file: tr(...f.label), types: f.types, note: tr(...f.note)});
    if (f.many) zone.dataset.multiple = '';
    box.append(zone);
    return box;
  }
  box.append(Object.assign(document.createElement('label'), {htmlFor: f.id, textContent: tr(...f.label)}));
  let input;
  if (f.k === 'area') {
    input = Object.assign(document.createElement('textarea'), {id: f.id, rows: f.rows, value: f.value, spellcheck: false});
  } else if (f.k === 'pick') {
    input = Object.assign(document.createElement('select'), {id: f.id});
    for (const [value, zh, en] of f.options) input.append(new Option(tr(zh, en), value));
    input.value = f.value;
  } else {
    input = Object.assign(document.createElement('input'), {id: f.id, value: f.value, spellcheck: false});
    if (f.k === 'color') input.type = 'text';
    else {
      input.type = f.k === 'num' ? 'number' : 'text';
      if (f.k === 'num') Object.assign(input, {inputMode: 'decimal', min: f.min, max: f.max, step: 'any'});
      if (f.secret) Object.assign(input, {type: 'password', autocomplete: 'new-password'});
    }
  }
  if (f.k === 'color') {
    // The native picker and the text field show the same colour; either one may be edited.
    const picker = Object.assign(document.createElement('input'), {type: 'color', value: f.value});
    picker.setAttribute('aria-label', tr(...f.label));
    picker.oninput = () => { input.value = picker.value.toUpperCase(); };
    input.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(input.value)) picker.value = input.value; };
    box.append(picker);
  }
  box.append(input);
  return box;
}
function buildForm(spec) {
  const form = document.createDocumentFragment();
  for (const f of spec.form()) form.append(control(f));
  const controls = document.createElement('div');
  controls.className = 'controls';
  controls.append(Object.assign(document.createElement('button'), {className: 'primary run', type: 'submit', textContent: tr(...spec.action)}));
  form.append(controls);
  return form;
}
function readForm(spec) {
  const values = {};
  // A file field has no value of its own; its files are kept on the workbench state.
  for (const f of spec.form()) if (f.id && f.k !== 'drop') values[f.id] = f.k === 'check' ? $('#' + f.id).checked : $('#' + f.id).value;
  return values;
}
// "Try example" fills the form the way a visitor would. A file sample goes through the picker checks.
function sample(state) {
  const example = simple[state.key].sample();
  for (const [id, value] of Object.entries(example.values || {})) {
    const input = $('#' + id);
    if (input.type === 'checkbox') input.checked = value; else input.value = value;
    input.dispatchEvent(new Event('input', {bubbles: true}));
    // A select may rebuild other fields when it changes, the way it does for a visitor.
    if (input.tagName === 'SELECT') input.dispatchEvent(new Event('change', {bubbles: true}));
  }
  if (example.file) busy(async s => setFiles(s, 0, [await example.file()]));
  else if (example.files) busy(async s => setFiles(s, 0, await example.files()));
}

// Shared with the card on the home page, so it relies on nothing defined later in this file.
function countText(source) {
  const words = (source.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).filter(word => !/^\p{Script=Han}+$/u.test(word));
  const cjk = (source.match(/\p{Script=Han}/gu) || []).length;
  return {
    chars: [...source].length, tight: [...source.replace(/\s/gu, '')].length, cjk, words: words.length,
    numbers: words.filter(word => /^[\p{N}][\p{N},.:%]*$/u.test(word)).length,
    lines: source ? source.split(/\r\n?|\n/).length : 0,
    paragraphs: source.split(/\n\s*\n/).filter(block => block.trim()).length,
    sentences: source.split(/[.!?。！？]+(?=\s|$)/).filter(piece => piece.trim()).length,
    minutes: cjk + words.length ? Math.max(1, Math.ceil(cjk / 400 + words.length / 200)) : 0
  };
}
// A titled block inside the result area.
const sectioned = (label, ...nodes) => {
  const box = document.createElement('div');
  box.append(Object.assign(document.createElement('p'), {className: 'caption', textContent: label}), ...nodes);
  return box;
};

simple['image-resize'] = {
  action: ['处理图片', 'Process image'],
  files: {mb: 24, thumb: true},
  form: () => [
    drop(['选择照片', 'Choose photo'], '.jpg,.jpeg,.png,.webp', ['JPG、PNG、WebP，最大 24 MB', 'JPG, PNG or WebP · up to 24 MB']),
    pick('mode', ['缩放方式', 'Resize by'], [['fit', '按宽度和高度', 'Width and height'], ['percent', '按百分比', 'Percentage']], 'fit'),
    count('width', ['宽度（像素），可留空', 'Width (px), optional'], '', 1, 8192),
    count('height', ['高度（像素），可留空', 'Height (px), optional'], '', 1, 8192),
    count('percent', ['百分比', 'Percent'], 50, 1, 400),
    pick('format', ['输出格式', 'Output format'], [['png', 'PNG', 'PNG'], ['jpg', 'JPG', 'JPG'], ['webp', 'WebP', 'WebP']], 'png'),
    count('quality', ['画质（JPG 和 WebP 使用，PNG 忽略）', 'Quality (JPG and WebP only)'], 85, 1, 100),
    pick('rotate', ['旋转', 'Rotation'], [['0', '不旋转', 'None'], ['90', '顺时针 90°', '90° clockwise'], ['180', '180°', '180°'], ['270', '逆时针 90°', '90° counter-clockwise']], '0'),
    check('flipH', ['水平翻转', 'Flip horizontally']),
    check('flipV', ['垂直翻转', 'Flip vertically'])
  ],
  sample: () => ({
    values: {mode: 'fit', width: '480', height: '', percent: '50', format: 'png', quality: '85', rotate: '0', flipH: false, flipV: false},
    file: async () => new File([await encode(landscape(960, 640), 'image/png')], tr('山间日落.png', 'sunset.png'))
  }),
  run: async (v, state) => {
    const [file] = needFiles(state.files[0]);
    const image = await decode(file, false);
    try {
      let width = image.width, height = image.height;
      if (v.mode === 'percent') {
        const percent = number(v.percent, '百分比', 'Percentage', 1, 400);
        width = width * percent / 100;
        height = height * percent / 100;
      } else {
        const box = [number(v.width, '宽度', 'Width', 1, 8192, true), number(v.height, '高度', 'Height', 1, 8192, true)];
        if (!box[0] && !box[1]) fail(tr('请填写宽度或高度，或改用百分比。', 'Enter a width or a height, or choose a percentage.'));
        // Whichever side is given, the other follows the original ratio. With both, the image fits inside.
        const scale = Math.min(...box.filter(Boolean).map((side, i) => side / [image.width, image.height][i]));
        width = image.width * scale;
        height = image.height * scale;
      }
      const turned = v.rotate === '90' || v.rotate === '270';
      const [outWidth, outHeight] = [Math.round(turned ? height : width), Math.round(turned ? width : height)];
      if (Math.max(outWidth, outHeight) > 8192 || Math.min(outWidth, outHeight) < 1)
        fail(tr('输出图片的每条边需要在 1 到 8192 像素之间，请调整尺寸或百分比。', 'Each edge of the result must be between 1 and 8,192 px. Adjust the size or percentage.'));
      const type = {png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp'}[v.format];
      const c = canvas(outWidth, outHeight), ctx = c.getContext('2d');
      if (type === 'image/jpeg') { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, outWidth, outHeight); }
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(outWidth / 2, outHeight / 2);
      ctx.rotate(Number(v.rotate) * Math.PI / 180);
      ctx.scale(v.flipH ? -1 : 1, v.flipV ? -1 : 1);
      ctx.drawImage(image, -width / 2, -height / 2, width, height);
      const blob = await encode(c, type, type === 'image/png' ? undefined : number(v.quality, '画质', 'Quality', 1, 100) / 100);
      // A browser that cannot encode WebP hands back PNG instead.
      if (blob.type !== type) fail(tr('当前浏览器不支持输出 WebP，请改用 PNG 或 JPG。', 'This browser cannot write WebP. Choose PNG or JPG instead.'));
      return {
        blob, name: 'resized.' + v.format, label: tr('下载图片', 'Download image'),
        title: tr(`${outWidth} × ${outHeight} 像素 · ${bytes(blob.size)}`, `${outWidth} × ${outHeight} px · ${bytes(blob.size)}`),
        view: table([tr('原尺寸', 'Original'), tr('输出尺寸', 'Result'), tr('格式', 'Format')],
          [[`${image.width} × ${image.height}`, `${outWidth} × ${outHeight}`, v.format.toUpperCase()]])
      };
    } finally { image.close(); }
  }
};

simple['subtitle-clean'] = {
  action: ['清理字幕', 'Clean captions'],
  files: {mb: 3},
  form: () => [
    drop(['选择 SRT 字幕', 'Choose SRT'], '.srt', ['UTF-8 字幕，最大 3 MB', 'UTF-8 · up to 3 MB']),
    check('brackets', ['删除括号里的音效说明，如 [Music] 或（掌声）', 'Remove sound labels in brackets, such as [Music]'], true),
    check('music', ['删除带音符的行', 'Remove lines with music notes'], true),
    check('speaker', ['删除行首的说话人标签，如「名字:」', 'Remove speaker labels such as Name:'], true),
    check('tags', ['删除 <i>、<font> 和 {an8} 这类格式标签', 'Remove <i>, <font> and {an8} tags'], true),
    check('merge', ['把每段合并成一行', 'Join each cue into one line']),
    count('maxChars', ['每行最多多少个字（合并后超出时重新断行，0 表示不限）', 'Most characters per line (0 for no limit)'], 0, 0, 200),
    check('dedupe', ['删除与上一段相同的字幕', 'Drop a cue that repeats the previous one'], true)
  ],
  sample: () => ({file: async () => new File([english
    ? '1\n00:00:01,000 --> 00:00:03,500\n[Music]\n\n2\n00:00:04,000 --> 00:00:06,200\nAmy: See you Saturday?\n<i>Usual place.</i>\n\n3\n00:00:06,300 --> 00:00:08,000\n♪ Lively tune ♪\n\n4\n00:00:08,500 --> 00:00:10,000\n(Applause)\n\n5\n00:00:10,500 --> 00:00:12,000\nAmy: See you Saturday?\n'
    : '1\n00:00:01,000 --> 00:00:03,500\n[Music]\n\n2\n00:00:04,000 --> 00:00:06,200\n小北: 周六去打球吗？\n<i>老地方。</i>\n\n3\n00:00:06,300 --> 00:00:08,000\n♪ 轻快的音乐 ♪\n\n4\n00:00:08,500 --> 00:00:10,000\n（掌声）\n\n5\n00:00:10,500 --> 00:00:12,000\n小北: 周六去打球吗？\n'],
    tr('样例.srt', 'sample.srt'), {type: 'text/plain'})}),
  // Timings are copied through untouched. Only the text below each timing is cleaned.
  run: async (v, state) => {
    const source = await read(needFiles(state.files[0])[0]);
    const stats = {labels: 0, music: 0, speaker: 0, tags: 0, empty: 0, repeat: 0};
    const kept = [], cues = [];
    for (const cue of source.replace(/^\n+|\n+$/g, '').split(/\n(?:[ \t]*\n)+/)) {
      const lines = cue.split('\n'), t = timing.exec(lines[1]);
      if (!t || !/^\d+$/.test(lines[0]) || !lines.slice(2).join('').trim() || lines.slice(2).some(s => timing.test(s)))
        fail(tr(`第 ${cues.length + 1} 段不符合 SRT 格式。`, `Invalid SRT format in cue ${cues.length + 1}.`));
      cues.push({start: t[1], end: t[2], lines: lines.slice(2)});
    }
    const maxChars = number(v.maxChars, '每行字数', 'Characters per line', 0, 200);
    for (const cue of cues) {
      const keptLines = [];
      for (let s of cue.lines) {
        if (v.music && /[♪♫]/.test(s)) { stats.music++; continue; }
        if (v.brackets) s = s.replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, () => { stats.labels++; return ''; });
        // A label starts with a letter and holds no digits, so a time such as 12:30 is left alone.
        if (v.speaker) s = s.replace(/^\p{L}[\p{L} .'-]{0,23}[:：][ \t]*/u, () => { stats.speaker++; return ''; });
        if (v.tags) s = s.replace(/<[^>]*>|\{[^}]*\}/g, () => { stats.tags++; return ''; });
        s = s.trim().replace(/[ \t]{2,}/g, ' ');
        if (s) keptLines.push(s);
      }
      let caption = keptLines.join('\n');
      if (v.merge && keptLines.length > 1) caption = keptLines.join(' ');
      // A merged line over the limit is broken again at the limit, which also suits Chinese text.
      if (v.merge && maxChars && [...caption].length > maxChars) caption = caption.match(new RegExp(`.{1,${maxChars}}`, 'gu')).join('\n');
      if (!caption) { stats.empty++; continue; }
      if (v.dedupe && kept.length && kept.at(-1).caption === caption) { stats.repeat++; continue; }
      kept.push({start: cue.start, end: cue.end, caption});
    }
    const result = kept.map((cue, i) => `${i + 1}\n${cue.start} --> ${cue.end}\n${cue.caption}\n`).join('\n');
    const rows = [
      [tr('删除的音效说明', 'Sound labels removed'), stats.labels],
      [tr('删除的音符行', 'Music-note lines removed'), stats.music],
      [tr('删除的说话人标签', 'Speaker labels removed'), stats.speaker],
      [tr('删除的格式标签', 'Tags removed'), stats.tags],
      [tr('正文清空后删除的字幕段', 'Cues emptied and dropped'), stats.empty],
      [tr('删除的重复字幕段', 'Repeated cues dropped'), stats.repeat]
    ];
    return {
      blob: plain(result), name: 'cleaned.srt', label: tr('下载 SRT', 'Download SRT'),
      title: tr(`保留 ${kept.length} 段 · 共 ${cues.length} 段`, `${kept.length} of ${cues.length} cues kept`),
      view: table([tr('清理项目', 'Change'), tr('数量', 'Count')], rows)
    };
  }
};

simple['text-count'] = {
  action: ['开始统计', 'Count'],
  files: {mb: 3},
  form: () => [
    drop(['选择文本文件（可选）', 'Choose a text file (optional)'], '.txt,.md,.csv,.tsv,.srt,.vtt,.json,.log,.xml,.html',
      ['UTF-8，最大 3 MB。不选文件时统计下面的文字', 'UTF-8 · up to 3 MB. Without a file the text below is counted']),
    area('text', ['文本', 'Text'], '', 10, false)
  ],
  sample: () => ({values: {text: english
    ? 'Little Workshop runs in your browser.\nNo account and no uploads.'
    : '小件工坊在浏览器里处理文件。\n无需注册，也不上传。'}}),
  run: async (v, state) => {
    const source = state.files[0] ? await read(state.files[0][0]) : v.text;
    limit(source, 1e6);
    const s = countText(source);
    const rows = [
      [tr('字符数（不含空格）', 'Characters without spaces'), s.tight],
      [tr('字符数（含空格）', 'Characters including spaces'), s.chars],
      [tr('汉字', 'Chinese characters'), s.cjk],
      [tr('单词', 'Words'), s.words],
      [tr('数字', 'Numbers'), s.numbers],
      [tr('行数', 'Lines'), s.lines],
      [tr('段落数', 'Paragraphs'), s.paragraphs],
      [tr('句子数', 'Sentences'), s.sentences],
      [tr('预计阅读时长', 'Estimated reading time'), s.minutes ? tr(`${s.minutes} 分钟`, `${s.minutes} min`) : 0]
    ];
    return {
      blob: report(Object.fromEntries(rows)), name: 'counts.json', label: tr('下载 JSON', 'Download JSON'),
      title: tr(`共 ${s.tight} 个字符 · ${s.cjk} 个汉字 · ${s.words} 个单词`, `${s.words} words · ${s.chars} characters`),
      view: table([tr('项目', 'Measure'), tr('数量', 'Count')], rows)
    };
  }
};

// The longest common subsequence of two line lists, as "same", "removed" and "added" rows.
function diffLines(before, after) {
  const n = before.length, m = after.length, width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i * width + j] = before[i] === after[j]
        ? table[(i + 1) * width + j + 1] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  const rows = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) { rows.push([' ', before[i]]); i++; j++; }
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) rows.push(['-', before[i++]]);
    else rows.push(['+', after[j++]]);
  }
  while (i < n) rows.push(['-', before[i++]]);
  while (j < m) rows.push(['+', after[j++]]);
  return rows;
}

simple['text-diff'] = {
  action: ['开始对比', 'Compare'],
  form: () => [
    area('before', ['修改前', 'Before'], '', 7),
    area('after', ['修改后', 'After'], '', 7),
    check('trail', ['忽略每行末尾的空白', 'Ignore trailing whitespace'], true),
    check('blank', ['忽略空行', 'Ignore blank lines'])
  ],
  sample: () => ({values: english
    ? {before: 'The first line stays.\nThis line changed a little.\nThe last line.', after: 'The first line stays.\nThis line changed a lot.\nA new line.\nThe last line.'}
    : {before: '第一行保持不变。\n这里改了几个字。\n最后一行。', after: '第一行保持不变。\n这里改了三个字。\n新增的一行。\n最后一行。'}}),
  run: v => {
    // A single trailing newline is how a text area ends a line, not an extra empty line.
    const prepare = source => {
      let lines = source.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
      if (v.trail) lines = lines.map(l => l.replace(/\s+$/, ''));
      return v.blank ? lines.filter(l => l.trim()) : lines;
    };
    const before = prepare(v.before), after = prepare(v.after);
    if (before.length > 2000 || after.length > 2000)
      fail(tr('两个输入各不超过 2000 行，请缩短后重试。', 'Each side is limited to 2,000 lines. Shorten the text.'));
    const rows = diffLines(before, after);
    const added = rows.filter(r => r[0] === '+').length, removed = rows.filter(r => r[0] === '-').length;
    const view = document.createElement('pre');
    view.className = 'diffs';
    for (const [sign, line] of rows.slice(0, 800)) {
      const span = document.createElement('span');
      span.className = sign === '+' ? 'add' : sign === '-' ? 'del' : '';
      span.textContent = sign + ' ' + line.slice(0, 400);
      view.append(span);
    }
    if (rows.length > 800) view.append(text('span', '…'));
    return {
      blob: plain(rows.map(([sign, line]) => sign + ' ' + line).join('\n')), name: 'compare.txt',
      label: tr('下载对比结果', 'Download result'),
      title: tr(`新增 ${added} 行 · 删除 ${removed} 行`, `${tally(added, 'line', 'lines')} added · ${tally(removed, 'line', 'lines')} removed`), view
    };
  }
};

const PUNCTUATION = {'，': ',', '。': '.', '：': ':', '；': ';', '？': '?', '！': '!', '（': '(', '）': ')', '【': '[', '】': ']',
  '《': '<', '》': '>', '“': '"', '”': '"', '‘': "'", '’': "'", '、': ',', '—': '-', '－': '-', '～': '~'};
const CASE_MODES = [
  ['upper', '全部大写', 'UPPER CASE'], ['lower', '全部小写', 'lower case'], ['title', '词首大写', 'Title Case'], ['sentence', '句首大写', 'Sentence case'],
  ['camel', '驼峰 camelCase', 'camelCase'], ['pascal', '帕斯卡 PascalCase', 'PascalCase'], ['snake', '蛇形 snake_case', 'snake_case'],
  ['kebab', '短横线 kebab-case', 'kebab-case'], ['constant', '常量 CONSTANT_CASE', 'CONSTANT_CASE']];
simple['text-case'] = {
  action: ['开始转换', 'Convert'],
  form: () => [
    area('text', ['文本（每一行分别转换）', 'Text (each line is converted on its own)'], '', 7, false),
    pick('mode', ['转换方式', 'Convert to'], CASE_MODES, 'snake'),
    check('half', ['全角字母、数字和标点转成半角', 'Turn full-width letters, digits and punctuation into half-width'], true),
    check('punct', ['中文标点转成英文标点', 'Turn Chinese punctuation into English']),
    check('full', ['半角转成全角', 'Turn half-width into full-width']),
    check('tidy', ['整理空白：去掉首尾空格，合并连续空格', 'Tidy spacing: trim ends and collapse runs of spaces'], true)
  ],
  sample: () => ({values: {mode: 'snake', half: true, punct: false, full: false, tidy: true,
    text: english ? 'hello world\nlittle WORKSHOP' : 'hello world\n小件工坊 little WORKSHOP'}}),
  // The first four modes keep the line as it is and only touch letters. The naming modes split the
  // line into words of letters and digits, which keeps Chinese characters as part of a word.
  run: v => {
    limit(v.text, 1e5);
    // Full width and half width differ by a fixed offset across ASCII; the ideographic space pairs with the space.
    const width = string => {
      let line = string;
      if (v.half) line = line.replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
      if (v.full) line = line.replace(/[\u0021-\u007E]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0xFEE0)).replace(/ /g, '\u3000');
      return line;
    };
    const out = v.text.replace(/\r\n?/g, '\n').split('\n').map(source => {
      let line = width(source);
      if (v.punct) line = line.replace(/[，。：；？！（）【】《》“”‘’、—－～]/g, ch => PUNCTUATION[ch]);
      const words = line.match(/[\p{L}\p{N}]+/gu) || [];
      const join = (parts, gap) => parts.join(gap);
      switch (v.mode) {
        case 'upper': line = line.toUpperCase(); break;
        case 'lower': line = line.toLowerCase(); break;
        case 'title': line = line.replace(/\p{L}/gu, (letter, at) => at === 0 || !/[\p{L}\p{N}']/u.test(line[at - 1]) ? letter.toUpperCase() : letter); break;
        case 'sentence': line = line.replace(/\p{L}/u, letter => letter.toUpperCase()); break;
        case 'camel': line = join(words.map((w, i) => i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()), ''); break;
        case 'pascal': line = join(words.map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()), ''); break;
        case 'snake': line = join(words.map(w => w.toLowerCase()), '_'); break;
        case 'kebab': line = join(words.map(w => w.toLowerCase()), '-'); break;
        case 'constant': line = join(words.map(w => w.toUpperCase()), '_'); break;
      }
      return v.tidy ? line.trim().replace(/[ \t]{2,}/g, ' ') : line;
    }).join('\n');
    return {
      blob: plain(out), name: 'converted.txt', label: tr('下载文本', 'Download text'),
      title: tr(`已转换 ${out.split('\n').length} 行`, `${out.split('\n').length} lines converted`), view: excerpt(out)
    };
  }
};

simple['regex-test'] = {
  action: ['运行测试', 'Run test'],
  form: () => [
    line('pattern', ['正则表达式（不含两边的斜杠）', 'Pattern (without the surrounding slashes)']),
    check('flagG', ['g · 全部匹配', 'g · all matches'], true),
    check('flagI', ['i · 忽略大小写', 'i · ignore case']),
    check('flagM', ['m · 多行模式', 'm · multiline']),
    check('flagS', ['s · 点号匹配换行', 's · dot matches newline']),
    check('flagU', ['u · Unicode 模式', 'u · Unicode mode'], true),
    area('text', ['测试文本', 'Test text'], '', 8),
    line('replace', ['替换为（留空则不替换；$1 引用分组，$& 引用整个匹配）', 'Replace with (leave empty to skip; $1 is a group, $& the whole match)'])
  ],
  sample: () => ({values: {pattern: '(\\w+)@(\\w+\\.\\w+)', flagG: true, flagI: false, flagM: false, flagS: false, flagU: true,
    text: english ? 'Write to tools@example.com or admin@example.org.' : '写信到 tools@example.com，或发给 admin@example.org。', replace: ''}}),
  run: v => {
    limit(v.text, 1e6);
    if (!v.pattern) fail(tr('请先填写表达式。', 'Enter a pattern first.'));
    const flags = ['g', 'i', 'm', 's', 'u'].filter(f => v['flag' + f.toUpperCase()]).join('');
    let pattern, every;
    try {
      pattern = new RegExp(v.pattern, flags);
      // The match table always lists every match, so the iterator needs the global flag.
      every = new RegExp(v.pattern, flags.includes('g') ? flags : flags + 'g');
    } catch (error) { fail(tr('表达式有误：', 'Invalid pattern: ') + error.message); }
    const rows = [];
    for (const match of v.text.matchAll(every)) {
      // Named groups are listed by name when the pattern has them, and by position otherwise.
      const named = Object.entries(match.groups || {});
      const groups = (named.length ? named : match.slice(1).map((g, i) => [String(i + 1), g])).filter(([, g]) => g !== undefined);
      rows.push([rows.length + 1, match.index, match[0], groups.map(([name, g]) => name + '=' + g).join('  ')]);
      if (rows.length >= 10000) break;
    }
    const view = document.createElement('div');
    view.append(rows.length ? table(['#', tr('位置', 'Index'), tr('匹配', 'Match'), tr('分组', 'Groups')], rows) : text('p', tr('没有匹配。', 'No match.')));
    const replaced = v.replace ? v.text.replace(pattern, v.replace) : '';
    if (replaced) { view.append(text('p', tr('替换结果', 'Result')), excerpt(replaced)); }
    return {
      blob: plain(replaced || rows.map(r => `${r[0]}\t${r[1]}\t${r[2]}\t${r[3]}`).join('\n')), name: replaced ? 'replaced.txt' : 'matches.txt',
      label: tr('下载结果', 'Download result'),
      title: tr(`找到 ${rows.length} 处匹配`, `${rows.length} matches`), view
    };
  }
};

// Bytes to Base64 and back. URL-safe writing swaps two characters and drops the padding.
function toBase64(bytes, safe, wrap) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  let result = btoa(binary);
  if (safe) result = result.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return wrap ? (result.match(/.{1,76}/g) || []).join('\n') : result;
}
function fromBase64(source) {
  const text = source.replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 === 1)
    fail(tr('内容不是完整的 Base64。', 'This is not complete Base64.'));
  try { return Uint8Array.from(atob(text + '='.repeat((4 - text.length % 4) % 4)), ch => ch.charCodeAt(0)); }
  catch { fail(tr('内容不是完整的 Base64。', 'This is not complete Base64.')); }
}
const BASE64_MODES = [['encode', '文本编码为 Base64', 'Encode text as Base64'], ['decode', 'Base64 解码为文本', 'Decode Base64 to text'],
  ['file', '文件转成 Base64 数据地址', 'File to Base64 data URL'], ['restore', 'Base64 还原为文件', 'Restore Base64 to a file']];
const FILE_TYPES = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'application/json': 'json', 'text/csv': 'csv', 'application/zip': 'zip'};
simple['base64'] = {
  action: ['开始转换', 'Convert'],
  files: {mb: 16},
  form: () => [
    pick('mode', ['操作', 'Action'], BASE64_MODES, 'encode'),
    area('text', ['文本或 Base64', 'Text or Base64'], '', 7),
    drop(['选择文件（仅文件操作使用）', 'Choose a file (file actions only)'], '', ['最大 16 MB', 'up to 16 MB']),
    check('safe', ['URL 安全写法（把 + 和 / 换成 - 和 _，去掉末尾的等号）', 'URL-safe writing (- and _ instead of + and /, padding removed)']),
    check('wrap', ['每 76 个字符折成一行', 'Wrap lines at 76 characters'])
  ],
  sample: () => ({values: {mode: 'encode', text: english ? 'Little Workshop' : '小件工坊', safe: false, wrap: false}}),
  run: async (v, state) => {
    const file = state.files[0]?.[0];
    if (v.mode === 'encode') {
      limit(v.text, 8e6);
      const out = toBase64(new TextEncoder().encode(v.text), v.safe, v.wrap);
      return {blob: plain(out), name: 'base64.txt', label: tr('下载文本', 'Download text'),
        title: tr(`${[...v.text].length} 个字符 → ${out.length} 个字符`, `${[...v.text].length} characters to ${out.length}`), view: excerpt(out)};
    }
    if (v.mode === 'file') {
      if (!file) fail(tr('文件操作需要先选择一个文件。', 'Choose a file first.'));
      const type = file.type || 'application/octet-stream';
      const out = `data:${type};base64,` + toBase64(new Uint8Array(await file.arrayBuffer()), v.safe, v.wrap);
      return {blob: plain(out), name: 'file-base64.txt', label: tr('下载文本', 'Download text'),
        title: tr(`${file.name} · ${bytes(file.size)} → ${out.length} 个字符`, `${file.name} · ${bytes(file.size)} to ${out.length} characters`), view: excerpt(out)};
    }
    limit(v.text, 8e6);
    const bytes = fromBase64(v.text);
    if (v.mode === 'decode') {
      let out;
      try { out = new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
      catch { fail(tr('解码得到的不是 UTF-8 文本，请改用「还原为文件」。', 'The bytes are not UTF-8 text. Choose Restore Base64 to a file.')); }
      return {blob: plain(out), name: 'decoded.txt', label: tr('下载文本', 'Download text'),
        title: tr(`${bytes.length} 字节 → ${[...out].length} 个字符`, `${bytes.length} bytes to ${[...out].length} characters`), view: excerpt(out)};
    }
    const type = /^data:([^;,]+)[;,]/.exec(v.text.trim())?.[1]?.toLowerCase();
    const name = 'restored.' + (FILE_TYPES[type] || 'bin');
    return {blob: new Blob([bytes], {type: type || 'application/octet-stream'}), name, label: tr('下载文件', 'Download file'),
      title: tr(`共 ${bytes.length} 字节`, `${bytes.length} bytes`)};
  }
};

const URL_MODES = [['component', '编码单个参数', 'Encode one parameter'],
  ['uri', '编码完整网址', 'Encode a full URL'], ['decode', '解码', 'Decode'], ['parse', '解析网址', 'Parse a URL']];
simple['url-codec'] = {
  action: ['开始转换', 'Convert'],
  form: () => [
    pick('mode', ['操作', 'Action'], URL_MODES, 'component'),
    area('text', ['网址或参数（每行分别处理）', 'URL or parameter (each line on its own)'], '', 7)
  ],
  sample: () => ({values: {mode: 'component', text: english ? 'example.com/search?q=coffee and tea' : 'example.com/搜索?q=咖啡 拿铁'}}),
  run: v => {
    limit(v.text, 1e6);
    const lines = v.text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    if (v.mode !== 'parse') {
      const convert = {component: encodeURIComponent, uri: encodeURI, decode: decodeURIComponent}[v.mode];
      let out;
      try { out = lines.map(convert).join('\n'); }
      catch { fail(tr('无法转换：有不完整的 %XX 写法、单独的代理字符，或内容不是 UTF-8。', 'Cannot convert: a %XX is incomplete, a surrogate is unpaired, or the text is not UTF-8.')); }
      return {blob: plain(out), name: v.mode === 'decode' ? 'decoded.txt' : 'encoded.txt', label: tr('下载文本', 'Download text'),
        title: tr(`共 ${lines.length} 行`, tally(lines.length, 'line', 'lines')), view: excerpt(out)};
    }
    const parsed = lines.filter(l => l.trim()).map(input => {
      // The browser's own parser does the work. Without a protocol the address is read as http.
      // The scheme is joined from parts because a published script may not contain an address.
      let url;
      try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input.trim()) ? input.trim() : ['http:', '', ''].join('/') + input.trim()); }
      catch { fail(tr(`无法解析这一行：${input.slice(0, 80)}`, `Cannot parse this line: ${input.slice(0, 80)}`)); }
      let path = url.pathname || '/';
      try { path = decodeURIComponent(path); } catch {}
      return {input, protocol: url.protocol.slice(0, -1), host: url.hostname, port: url.port, path, hash: url.hash.slice(1),
        params: Object.fromEntries(url.searchParams)};
    });
    const rows = parsed.map(p => [p.input, p.protocol, p.host, p.port, p.path, p.hash, Object.entries(p.params).map(([k, value]) => k + '=' + value).join(' & ')]);
    return {blob: report(parsed), name: 'urls.json', label: tr('下载 JSON', 'Download JSON'),
      title: tr(`共解析 ${rows.length} 行`, tally(rows.length, 'URL', 'URLs') + ' parsed'),
      view: table([tr('输入', 'Input'), tr('协议', 'Protocol'), tr('域名', 'Host'), tr('端口', 'Port'), tr('路径', 'Path'), tr('锚点', 'Fragment'), tr('查询参数', 'Parameters')], rows)};
  }
};

simple['html-entities'] = {
  action: ['开始转换', 'Convert'],
  form: () => [
    pick('mode', ['操作', 'Action'], [['encode', '字符转实体', 'Encode characters'], ['decode', '实体转字符', 'Decode entities']], 'encode'),
    check('all', ['把中文、重音字母等所有非 ASCII 字符也写成数字实体', 'Also write every non-ASCII character as a numeric entity']),
    area('text', ['文本或 HTML 片段', 'Text or HTML fragment'], '', 7)
  ],
  sample: () => ({values: {mode: 'encode', all: false, text: '<b>Tom & Jerry</b>'}}),
  run: v => {
    limit(v.text, 1e6);
    let out;
    if (v.mode === 'decode') {
      // A textarea in the HTML parser holds text only. With "<" written as an entity first, nothing
      // in the input can open a tag, so no element is created and no script or image can run.
      const box = document.createElement('textarea');
      box.innerHTML = v.text.replace(/</g, '&lt;');
      out = box.value;
    } else {
      out = v.text.replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]).replace(/'/g, '&#39;');
      if (v.all) out = out.replace(/[^\x00-\x7F]/gu, ch => '&#' + ch.codePointAt(0) + ';');
    }
    return {blob: plain(out), name: v.mode === 'decode' ? 'decoded.txt' : 'encoded.txt', label: tr('下载文本', 'Download text'),
      title: tr(`${[...v.text].length} 个字符 → ${[...out].length} 个字符`, `${[...v.text].length} characters to ${[...out].length}`), view: excerpt(out)};
  }
};

simple['radix'] = {
  action: ['开始转换', 'Convert'],
  form: () => [
    pick('from', ['原进制', 'Source base'], Array.from({length: 35}, (_, i) => [String(i + 2), `${i + 2} 进制`, `Base ${i + 2}`]), '10'),
    line('number', ['整数（字母不分大小写，可带负号，可带 0x、0b、0o 前缀）', 'Integer (letters in either case, with an optional sign and 0x, 0b or 0o prefix)'], '')
  ],
  sample: () => ({values: {from: '10', number: '255'}}),
  // BigInt keeps every digit, so an integer hundreds of digits long survives the round trip.
  run: v => {
    const base = Number(v.from), raw = v.number.trim().replace(/^([+-]?)0[xbo]/i, '$1');
    if (!/^[+-]?[0-9a-z]+$/i.test(raw)) fail(tr('请输入整数：只能有数字和字母，开头可以带正负号。', 'Enter an integer of digits and letters, with an optional sign.'));
    if (raw.length > 5000) fail(tr('整数最多 5000 位。', 'An integer may have at most 5,000 digits.'));
    const digits = raw.replace(/^[+-]/, '').toLowerCase();
    for (const d of digits) if (parseInt(d, 36) >= base) fail(tr(`「${d}」不是 ${base} 进制里有的数字。`, `"${d}" is not a digit in base ${base}.`));
    let value = 0n;
    for (const d of digits) value = value * BigInt(base) + BigInt(parseInt(d, 36));
    if (raw.startsWith('-')) value = -value;
    const written = (n, b) => {
      if (!n) return '0';
      let out = '', rest = n < 0n ? -n : n;
      const divisor = BigInt(b);
      while (rest) { out = (rest % divisor).toString(36) + out; rest /= divisor; }
      return (n < 0n ? '-' : '') + out;
    };
    const rows = [2, 8, 10, 16, 36].map(b => [tr(`${b} 进制`, `Base ${b}`), written(value, b)]);
    return {blob: plain(rows.map(r => r[0] + '\t' + r[1]).join('\n')), name: 'bases.txt', label: tr('下载文本', 'Download text'),
      title: tr(`十六进制 ${rows[3][1]}`, `Hexadecimal ${rows[3][1]}`), view: table([tr('进制', 'Base'), tr('结果', 'Value')], rows)};
  }
};

// Keep number tokens as text: formatting a JSON document must not round identifiers,
// turn large exponents into Infinity, or otherwise change valid values.
class JSONNumber {
  constructor(raw) { this.raw = raw; }
}
function stringifyJSON(node, indent) {
  const gap = indent || '';
  function visit(value, level) {
    if (value instanceof JSONNumber) return value.raw;
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
    const next = gap.repeat(level + 1), current = gap.repeat(level), separator = gap ? ',\n' : ',';
    if (Array.isArray(value)) {
      if (!value.length) return '[]';
      const body = value.map(item => next + visit(item, level + 1)).join(separator);
      return gap ? '[\n' + body + '\n' + current + ']' : '[' + body + ']';
    }
    const keys = Object.keys(value);
    if (!keys.length) return '{}';
    const body = keys.map(key => next + JSON.stringify(key) + (gap ? ': ' : ':') + visit(value[key], level + 1)).join(separator);
    return gap ? '{\n' + body + '\n' + current + '}' : '{' + body + '}';
  }
  return visit(node, 0);
}
// A strict JSON reader, so that a mistake can be reported by line and column.
function parseJSON(source) {
  let at = 0;
  const trouble = message => {
    const lines = source.slice(0, at).split('\n');
    return tr(`第 ${lines.length} 行第 ${lines.at(-1).length + 1} 列：${message}`, `Line ${lines.length}, column ${lines.at(-1).length + 1}: ${message}`);
  };
  const space = () => { while (/[ \t\n\r]/.test(source[at] || 'x')) at++; };
  const escapes = {'"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t'};
  function string() {
    let out = '';
    at++;
    while (at < source.length) {
      const ch = source[at++];
      if (ch === '"') return out;
      if (ch === '\\') {
        const esc = source[at++];
        if (esc === 'u') {
          const code = source.slice(at, at + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(code)) fail(trouble(tr('转义写法有误', 'Bad escape')));
          out += String.fromCharCode(parseInt(code, 16));
          at += 4;
        } else if (esc in escapes) out += escapes[esc];
        else fail(trouble(tr('转义写法有误', 'Bad escape')));
      } else if (ch === '\n') { at--; break; }
      else out += ch;
    }
    fail(trouble(tr('字符串没有用双引号闭合', 'The string is not closed with a double quote')));
  }
  function number() {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(at));
    if (!m) fail(trouble(tr('无法识别的内容', 'Unrecognised text')));
    at += m[0].length;
    return new JSONNumber(m[0]);
  }
  function members(close, add) {
    at++;
    for (space(); source[at] !== close; space()) {
      add();
      space();
      if (source[at] === ',') { at++; space(); if (source[at] === close) fail(trouble(tr('多了一个逗号', 'Trailing comma'))); }
      else if (source[at] !== close) fail(trouble(tr(close === '}' ? '这里应为逗号或右花括号' : '这里应为逗号或右方括号', close === '}' ? 'Expected a comma or }' : 'Expected a comma or ]')));
    }
    at++;
  }
  function value() {
    space();
    const ch = source[at];
    if (ch === '{') {
      const out = Object.create(null);
      members('}', () => {
        space();
        if (source[at] !== '"') fail(trouble(tr('键名必须是双引号字符串', 'A key must be a string in double quotes')));
        const key = string();
        space();
        if (source[at] !== ':') fail(trouble(tr('键名后面应为冒号', 'Expected a colon after the key')));
        at++;
        out[key] = value();
      });
      return out;
    }
    if (ch === '[') {
      const out = [];
      members(']', () => out.push(value()));
      return out;
    }
    if (ch === '"') return string();
    for (const [literal, result] of [['true', true], ['false', false], ['null', null]])
      if (source.startsWith(literal, at)) { at += literal.length; return result; }
    if (ch === undefined || ',]}'.includes(ch)) fail(trouble(tr('这里缺少一个值', 'A value is missing')));
    return number();
  }
  const result = value();
  space();
  if (at < source.length) fail(trouble(tr('结尾之后还有内容', 'Unexpected text after the value')));
  return result;
}
function sortedJSON(node) {
  if (node instanceof JSONNumber) return node;
  if (Array.isArray(node)) return node.map(sortedJSON);
  if (!node || typeof node !== 'object') return node;
  return Object.keys(node).sort().reduce((out, key) => { out[key] = sortedJSON(node[key]); return out; }, Object.create(null));
}
simple['json-format'] = {
  action: ['开始处理', 'Process'],
  form: () => [
    pick('mode', ['操作', 'Action'], [['format', '格式化', 'Format'], ['minify', '压缩成一行', 'Minify'], ['sort', '键按字母排序后格式化', 'Sort keys, then format'],
      ['quote', '转为 JSON 字符串', 'Quote as a string value'], ['unquote', '还原 JSON 字符串内容', 'Unquote JSON string']], 'format'),
    pick('indent', ['缩进', 'Indentation'], [['2', '2 个空格', '2 spaces'], ['4', '4 个空格', '4 spaces'], ['t', '制表符', 'Tab']], '2'),
    area('json', ['JSON', 'JSON'], '', 10)
  ],
  sample: () => ({values: {mode: 'format', indent: '2', json: '{"b":1,"a":[true,null,"x"]}'}}),
  run: v => {
    limit(v.json, 8e6);
    const pad = v.indent === 't' ? '\t' : ' '.repeat(Number(v.indent));
    let out;
    if (v.mode === 'quote') out = JSON.stringify(v.json.trim());
    else {
      const data = parseJSON(v.json);
      if (v.mode === 'unquote') {
        if (typeof data !== 'string') fail(tr('这段 JSON 不是一个字符串。', 'This JSON is not a string.'));
        out = data;
      } else out = stringifyJSON(v.mode === 'sort' ? sortedJSON(data) : data, v.mode === 'minify' ? undefined : pad);
    }
    const textMode = v.mode === 'quote' || v.mode === 'unquote';
    return {blob: plain(out), name: v.mode === 'quote' ? 'quoted.txt' : v.mode === 'unquote' ? 'unquoted.txt' : 'formatted.json',
      label: textMode ? tr('下载文本', 'Download text') : tr('下载 JSON', 'Download JSON'),
      title: tr(`${[...v.json].length} 个字符 → ${[...out].length} 个字符`, `${[...v.json].length} characters to ${[...out].length}`), view: excerpt(out)};
  }
};

simple['jwt-decode'] = {
  action: ['解码', 'Decode'],
  form: () => [
    area('token', ['JWT（三段之间用点分隔）', 'JWT (three dot-separated parts)'], '', 5),
    check('times', ['解读 exp、iat、nbf 时间字段', 'Read the exp, iat and nbf time fields'], true)
  ],
  sample: () => ({values: {token: [
    toBase64(new TextEncoder().encode('{"alg":"HS256","typ":"JWT"}'), true),
    toBase64(new TextEncoder().encode('{"sub":"1001","name":"Alex","iat":1700000000,"exp":1700003600}'), true),
    'c2lnbmF0dXJl'].join('.'), times: true}}),
  // Decoding only. The signature is shown and never checked: that would need a key this page does not have.
  run: v => {
    const parts = v.token.trim().split('.');
    if (parts.length !== 3 || parts.some(p => !/^[A-Za-z0-9_-]*$/.test(p)))
      fail(tr('这不是有效的 JWT：应当由点号分隔的三段组成。', 'This is not a valid JWT: three dot-separated parts are expected.'));
    const read = part => {
      try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(fromBase64(part))); }
      catch { fail(tr('头部或载荷不是 Base64URL 编码的 JSON。', 'The header or payload is not Base64URL JSON.')); }
    };
    const header = read(parts[0]), payload = read(parts[1]);
    const signature = hexes(fromBase64(parts[2]));
    const rows = [];
    if (v.times && payload && typeof payload === 'object')
      for (const key of ['exp', 'iat', 'nbf']) {
        if (!Number.isFinite(payload[key])) continue;
        rows.push([key, new Date(payload[key] * 1000).toLocaleString(),
          key === 'iat' ? tr('签发时间', 'Issued') : payload[key] * 1000 > Date.now() ? tr('尚未到', 'Ahead') : tr('已过', 'Passed')]);
      }
    const view = document.createElement('div');
    view.append(sectioned(tr('头部', 'Header'), text('pre', JSON.stringify(header, null, 2))));
    view.append(sectioned(tr('载荷', 'Payload'), text('pre', JSON.stringify(payload, null, 2))));
    if (rows.length) view.append(table([tr('字段', 'Field'), tr('时间（本地时区）', 'Time (local)'), tr('相对现在', 'Against now')], rows));
    view.append(sectioned(tr('签名（十六进制，未校验）', 'Signature (hex, not checked)'), text('pre', signature || tr('无', 'None'))));
    return {blob: report({header, payload, signature}), name: 'jwt.json', label: tr('下载 JSON', 'Download JSON'),
      title: tr('已解码 · 未验证签名', 'Decoded · signature not checked'), view};
  }
};

// Every character comes from the browser's cryptographic source. Bytes beyond a whole multiple of
// the alphabet are discarded, so no character is more likely than any other.
function randomText(alphabet, length) {
  const ceiling = Math.floor(256 / alphabet.length) * alphabet.length;
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(Math.max(length, 16)))) {
      if (byte < ceiling) { out += alphabet[byte % alphabet.length]; if (out.length === length) break; }
    }
  }
  return out;
}
simple['random-id'] = {
  action: ['生成', 'Generate'],
  form: () => [
    pick('kind', ['类型', 'Kind'], [['uuid', 'UUID（第 4 版）', 'UUID (version 4)'], ['short', '短 ID（62 个字母和数字）', 'Short ID (digits and letters)'],
      ['hex', '十六进制令牌', 'Hex token']], 'uuid'),
    count('length', ['长度（短 ID 和十六进制令牌使用）', 'Length (short IDs and hex tokens)'], 12, 4, 64),
    count('many', ['数量', 'Count'], 5, 1, 200),
    check('upper', ['使用大写字母', 'Upper case']),
    check('plain', ['去掉 UUID 里的连字符', 'Without hyphens in a UUID'])
  ],
  sample: () => ({values: {kind: 'uuid', length: 12, many: 5, upper: false, plain: false}}),
  run: v => {
    const length = number(v.length, '长度', 'Length', 4, 64), many = number(v.many, '数量', 'Count', 1, 200);
    const alphabet = {short: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', hex: '0123456789abcdef'}[v.kind];
    const ids = new Set();
    while (ids.size < many) {
      let id;
      if (v.kind === 'uuid') {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = bytes[6] & 15 | 64;
        bytes[8] = bytes[8] & 63 | 128;
        const hex = hexes(bytes);
        id = v.plain ? hex : [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
      } else id = randomText(alphabet, length);
      ids.add(v.upper ? id.toUpperCase() : id);
    }
    const list = [...ids];
    const view = document.createElement('ol');
    view.className = 'codes';
    for (const id of list) {
      const copy = Object.assign(document.createElement('button'), {type: 'button'});
      copy.append(id, text('span', tr('点击复制', 'Click to copy')));
      const item = document.createElement('li');
      item.append(copy);
      view.append(item);
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(id);
          copy.lastChild.textContent = tr('已复制', 'Copied');
          setTimeout(() => { copy.lastChild.textContent = tr('点击复制', 'Click to copy'); }, 1500);
        } catch { copy.lastChild.textContent = tr('请手动复制', 'Copy it by hand'); }
      };
    }
    return {blob: plain(list.join('\n') + '\n'), name: 'ids.txt', label: tr('下载文本', 'Download text'),
      title: tr(`已生成 ${list.length} 个`, tally(list.length, 'ID', 'IDs') + ' generated'), view};
  }
};

const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}
// Store UTF-8 filenames and uncompressed byte arrays for PDF exports and portable AI bundles.
function zipStore(files) {
  const parts = [], central = [];
  const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  let offset = 0;
  for (const [name, data] of files) {
    const encoded = new TextEncoder().encode(name), crc = parseInt(crc32(data), 16), size = data.length;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, encoded.length, true);
    parts.push(new Uint8Array(local.buffer), encoded, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x800, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, size, true);
    entry.setUint32(24, size, true);
    entry.setUint16(28, encoded.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), encoded);
    offset += 30 + encoded.length + size;
  }
  const start = parts.reduce((n, part) => n + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, central.reduce((n, part) => n + part.length, 0), true);
  end.setUint32(16, start, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {type: 'application/zip'});
}

// MD5 for old checksums only. It processes one 64-byte block at a time over the whole input.
function md5(bytes) {
  const shift = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const K = Array.from({length: 64}, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  // The bit length is a 64-bit little-endian value: the low word comes first.
  view.setUint32(padded.length - 8, (bytes.length % 0x20000000) * 8, true);
  view.setUint32(padded.length - 4, Math.floor(bytes.length / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let offset = 0; offset < padded.length; offset += 64) {
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      const [f, g] = i < 16 ? [(b & c) | (~b & d), i] : i < 32 ? [(d & b) | (~d & c), (5 * i + 1) % 16]
        : i < 48 ? [b ^ c ^ d, (3 * i + 5) % 16] : [c ^ (b | ~d), (7 * i) % 16];
      const sum = (f + a + K[i] + view.getUint32(offset + g * 4, true)) | 0;
      a = d; d = c; c = b;
      b = (b + ((sum << shift[i]) | (sum >>> (32 - shift[i])))) | 0;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  return hexes(new Uint8Array(new Uint32Array([a0, b0, c0, d0]).buffer));
}
const HASHES = [['md5', 'MD5'], ['sha1', 'SHA-1'], ['sha256', 'SHA-256'], ['sha384', 'SHA-384'], ['sha512', 'SHA-512'], ['crc32', 'CRC32']];
simple['hash'] = {
  action: ['开始计算', 'Calculate'],
  files: {mb: 256},
  form: () => [
    drop(['选择文件（可选；同时给出时以文件为准）', 'Choose a file (optional; a file wins over the text)'], '', ['最大 256 MB，会整份读入内存', 'up to 256 MB, read into memory whole']),
    ...HASHES.map(([id, name]) => check(id, [name, name], ['md5', 'sha256', 'crc32'].includes(id))),
    area('text', ['文字（按 UTF-8 编码计算）', 'Text (hashed as UTF-8)'], '', 6)
  ],
  sample: () => ({values: {md5: true, sha1: false, sha256: true, sha384: false, sha512: false, crc32: true, text: english ? 'Little Workshop' : '小件工坊'}}),
  run: async (v, state) => {
    const file = state.files[0]?.[0];
    const wanted = HASHES.filter(([id]) => v[id]);
    if (!wanted.length) fail(tr('请至少勾选一种算法。', 'Tick at least one algorithm.'));
    // Named "data" because "bytes" is the helper that formats a size.
    const data = file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(v.text);
    const rows = [];
    for (const [id, name] of wanted) {
      // The SHA family needs a secure context, which is https or a local address.
      const value = id === 'md5' ? md5(data) : id === 'crc32' ? crc32(data)
        : crypto.subtle ? hexes(new Uint8Array(await crypto.subtle.digest(id.replace('sha', 'SHA-'), data))) : '';
      rows.push([name, value || tr('需要通过 https 或本机地址打开页面', 'Needs https or a local address')]);
    }
    const source = file ? `${file.name} · ${bytes(file.size)}` : tr(`${bytes(data.length)} 文字`, `${bytes(data.length)} of text`);
    return {blob: plain(rows.map(r => r.join('  ')).join('\n') + '\n'), name: file ? file.name + '.checksums.txt' : 'checksums.txt',
      label: tr('下载结果', 'Download result'), title: source,
      view: table([tr('算法', 'Algorithm'), tr('结果（小写）', 'Value (lower case)')], rows)};
  }
};

// A table reader for any single-character delimiter. A quoted field may hold the delimiter, a quote
// written twice, and line breaks.
function readRows(source, delimiter) {
  const rows = [[]];
  let field = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') { if (source[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += ch;
    } else if (ch === '"' && !field) quoted = true;
    else if (ch === delimiter) { rows.at(-1).push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      rows.at(-1).push(field);
      field = '';
      rows.push([]);
      if (ch === '\r' && source[i + 1] === '\n') i++;
    } else field += ch;
  }
  rows.at(-1).push(field);
  if (quoted) fail(tr('有一处引号没有闭合。', 'A quote is left open.'));
  // Text that ends with a line break leaves one empty row behind.
  if (rows.at(-1).length === 1 && !rows.at(-1)[0]) rows.pop();
  return rows;
}
const CSV_MODES = [['toCsv', 'JSON 转 CSV', 'JSON to CSV'], ['toJson', 'CSV 转 JSON', 'CSV to JSON']];
const DELIMITERS = {c: ',', s: ';', t: '\t'};
simple['json-csv'] = {
  action: ['开始转换', 'Convert'],
  form: () => [
    pick('mode', ['方向', 'Direction'], CSV_MODES, 'toCsv'),
    pick('delim', ['分隔符', 'Separator'], [['c', '逗号', 'Comma'], ['s', '分号', 'Semicolon'], ['t', '制表符', 'Tab']], 'c'),
    check('header', ['CSV 的第一行是表头（输出对象数组，否则输出数组的数组）', 'The first CSV row is a header (objects; otherwise arrays of arrays)'], true),
    area('data', ['JSON 或 CSV', 'JSON or CSV'], '', 8)
  ],
  sample: () => ({values: {mode: 'toCsv', delim: 'c', header: true, data: '[{"name":"Pen","price":8},{"name":"Paper","price":12}]'}}),
  run: v => {
    limit(v.data, 3e6);
    const delim = DELIMITERS[v.delim];
    if (v.mode === 'toCsv') {
      const data = parseJSON(v.data);
      if (!Array.isArray(data)) fail(tr('JSON 的最外层需要是一个数组。', 'The outermost JSON value must be an array.'));
      // Columns follow the order in which each key first appears. A missing key leaves an empty cell.
      const columns = [];
      for (const item of data) {
        if (!item || typeof item !== 'object' || Array.isArray(item) || item instanceof JSONNumber) fail(tr('数组里的每一项都需要是对象。', 'Every item in the array must be an object.'));
        for (const key of Object.keys(item)) if (!columns.includes(key)) columns.push(key);
      }
      if (!columns.length) fail(tr('数组里没有带键的对象，生成不了表格。', 'The array has no objects with keys, so there is nothing to tabulate.'));
      const cell = value => {
        const text = value === null || value === undefined ? '' : typeof value === 'object' ? stringifyJSON(value) : String(value);
        return /["\r\n]|^\s|\s$/.test(text) || text.includes(delim) ? '"' + text.replace(/"/g, '""') + '"' : text;
      };
      const lines = [columns.map(cell).join(delim)];
      for (const item of data) lines.push(columns.map(key => cell(item[key])).join(delim));
      const out = lines.join('\r\n') + '\r\n';
      return {blob: sheet(out), name: 'table.csv', label: tr('下载 CSV', 'Download CSV'),
        title: tr(`${lines.length - 1} 行 · ${columns.length} 列`, tally(lines.length - 1, 'row', 'rows') + ' · ' + tally(columns.length, 'column', 'columns')), view: excerpt(out)};
    }
    const rows = readRows(v.data.replace(/^\uFEFF/, ''), delim);
    if (!rows.length) fail(tr('没有读到任何内容。', 'Nothing to read.'));
    const header = v.header ? rows.shift() : null;
    const names = header?.map((name, i) => name.trim() || String(i + 1));
    if (names && new Set(names).size !== names.length)
      fail(tr('表头列名重复，请修改后再转换。', 'Duplicate header names. Rename them before converting.'));
    const records = rows.filter(r => !(r.length === 1 && !r[0]));
    if (header) {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.length === 1 && !row[0]) continue;
        if (row.length !== header.length)
          fail(tr(`第 ${i + 2} 行有 ${row.length} 列，应为 ${header.length} 列。`, `Line ${i + 2} has ${row.length} columns; expected ${header.length}.`));
      }
    }
    // Headerless rows retain the existing padding behavior; headed rows fail explicitly.
    const width = header ? header.length : Math.max(1, ...records.map(r => r.length));
    const out = records.map(r => {
      const cells = Array.from(r);
      while (cells.length < width) cells.push('');
      return header ? Object.fromEntries(names.map((name, i) => [name, cells[i]])) : cells;
    });
    const json = JSON.stringify(out, null, 2);
    return {blob: new Blob([json], {type: 'application/json;charset=utf-8'}), name: 'table.json', label: tr('下载 JSON', 'Download JSON'),
      title: tr(`${out.length} 行`, tally(out.length, 'row', 'rows')), view: excerpt(json)};
  }
};

const ZONES = [['local', '本地时区', 'Local time'], ['UTC', 'UTC', 'UTC'], ['Asia/Shanghai', '上海', 'Shanghai'], ['America/New_York', '纽约', 'New York'],
  ['Europe/London', '伦敦', 'London'], ['Asia/Tokyo', '东京', 'Tokyo'], ['Australia/Sydney', '悉尼', 'Sydney']];
// YYYY-MM-DD hh:mm:ss in a time zone, put together from parts so that the form does not depend on the locale.
function zoned(date, zone) {
  const options = {year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'};
  if (zone) options.timeZone = zone;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', options).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}
function ago(ms) {
  const seconds = Math.round(ms / 1000), size = Math.abs(seconds), ahead = seconds > 0;
  if (!size) return tr('现在', 'now');
  const [amount, unit] = size < 60 ? [size, 's'] : size < 3600 ? [Math.round(size / 60), 'm'] : size < 86400 ? [Math.round(size / 3600), 'h']
    : size < 2629800 ? [Math.round(size / 86400), 'd'] : size < 31557600 ? [Math.round(size / 2629800), 'mo'] : [size < 63115200 ? 1 : Math.round(size / 31557600), 'y'];
  if (!english) return `${amount} ${({s: '秒', m: '分钟', h: '小时', d: '天', mo: '个月', y: '年'})[unit]}${ahead ? '后' : '前'}`;
  const words = {s: ['second', 'seconds'], m: ['minute', 'minutes'], h: ['hour', 'hours'], d: ['day', 'days'], mo: ['month', 'months'], y: ['year', 'years']};
  const span = `${amount} ${amount === 1 ? words[unit][0] : words[unit][1]}`;
  return ahead ? `in ${span}` : `${span} ago`;
}
simple['timestamp'] = {
  action: ['开始转换', 'Convert'],
  form: () => [
    pick('mode', ['方向', 'Direction'], [['toDate', '时间戳转日期和时间', 'Timestamp to date'], ['toStamp', '日期和时间转时间戳', 'Date to timestamp']], 'toDate'),
    area('text', ['每行一个时间戳或日期', 'One timestamp or date per line'], '', 7),
    pick('zone', ['显示时区', 'Time zone'], ZONES, 'UTC'),
    pick('unit', ['日期转时间戳时的单位', 'Unit for date to timestamp'], [['s', '秒', 'Seconds'], ['ms', '毫秒', 'Milliseconds']], 's')
  ],
  sample: () => ({values: {mode: 'toDate', text: '1700000000', zone: 'UTC', unit: 's'}}),
  run: v => {
    const lines = v.text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    if (lines.length > 100) fail(tr('一次最多转换 100 行。', 'Up to 100 lines at a time.'));
    const zone = v.zone === 'local' ? undefined : v.zone;
    const rows = [];
    for (const input of lines) {
      if (!input.trim()) continue;
      if (v.mode === 'toDate') {
        // A magnitude from ten thousand billion up can only be milliseconds.
        const value = Number(input.trim()), date = new Date(Math.abs(value) >= 1e11 ? value : value * 1000);
        if (!Number.isFinite(value) || !Number.isFinite(date.getTime())) fail(tr(`这不是时间戳：${input.slice(0, 40)}`, `Not a timestamp: ${input.slice(0, 40)}`));
        rows.push([input.trim(), zoned(date), zoned(date, zone), ago(date.getTime() - Date.now())]);
      } else {
        // A date is read in the device's own zone. A bare date would otherwise count as UTC midnight.
        const text = input.trim();
        const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? text + 'T00:00:00' : text.replace(' ', 'T'));
        if (!Number.isFinite(date.getTime())) fail(tr(`无法识别这个日期：${text.slice(0, 40)}`, `Cannot read this date: ${text.slice(0, 40)}`));
        rows.push([text, String(v.unit === 's' ? Math.floor(date.getTime() / 1000) : date.getTime()), zoned(date)]);
      }
    }
    if (!rows.length) fail(tr('请先输入至少一行。', 'Enter at least one line.'));
    const toDate = v.mode === 'toDate';
    return {blob: report(rows), name: 'times.json', label: tr('下载 JSON', 'Download JSON'),
      title: tr(`共转换 ${rows.length} 行`, tally(rows.length, 'line', 'lines') + ' converted'),
      view: table(toDate ? [tr('输入', 'Input'), tr('本地时区', 'Local time'), tr('所选时区', 'Chosen zone'), tr('相对现在', 'Against now')]
        : [tr('输入', 'Input'), v.unit === 's' ? tr('时间戳（秒）', 'Timestamp (s)') : tr('时间戳（毫秒）', 'Timestamp (ms)'), tr('本地时区', 'Local time')], rows)};
  }
};

// [key, Chinese name, English name, factor to the base unit]. Temperature converts by formula.
const UNITS = {
  length: {names: ['长度', 'Length'], base: 'm', units: [
    ['m', '米', 'm', 1], ['km', '千米', 'km', 1000], ['cm', '厘米', 'cm', .01], ['mm', '毫米', 'mm', .001], ['um', '微米', 'µm', 1e-6],
    ['in', '英寸', 'in', .0254], ['ft', '英尺', 'ft', .3048], ['yd', '码', 'yd', .9144], ['mi', '英里', 'mi', 1609.344], ['nmi', '海里', 'nmi', 1852]]},
  area: {names: ['面积', 'Area'], base: 'm2', units: [
    ['m2', '平方米', 'm²', 1], ['km2', '平方千米', 'km²', 1e6], ['cm2', '平方厘米', 'cm²', 1e-4], ['ha', '公顷', 'ha', 1e4], ['mu', '亩', 'mu', 2000 / 3],
    ['ft2', '平方英尺', 'ft²', .09290304], ['acre', '英亩', 'acre', 4046.8564224], ['mi2', '平方英里', 'mi²', 2589988.110336]]},
  volume: {names: ['体积', 'Volume'], base: 'l', units: [
    ['l', '升', 'L', 1], ['ml', '毫升', 'mL', .001], ['m3', '立方米', 'm³', 1000], ['cm3', '立方厘米', 'cm³', .001],
    ['gal', '美制加仑', 'US gal', 3.785411784], ['ukgal', '英制加仑', 'Imp. gal', 4.54609], ['cup', '美制杯', 'US cup', .2365882365],
    ['floz', '美制液量盎司', 'US fl oz', .0295735295625]]},
  mass: {names: ['质量', 'Mass'], base: 'kg', units: [
    ['kg', '千克（公斤）', 'kg', 1], ['g', '克', 'g', .001], ['mg', '毫克', 'mg', 1e-6], ['t', '吨', 't', 1000], ['jin', '斤', 'jin', .5], ['liang', '两', 'liang', .05],
    ['lb', '磅', 'lb', .45359237], ['oz', '盎司', 'oz', .028349523125], ['uston', '美吨（短吨）', 'US ton', 907.18474]]},
  temperature: {names: ['温度', 'Temperature'], base: 'c', units: [['c', '摄氏度', '°C'], ['f', '华氏度', '°F'], ['k', '开尔文', 'K']]},
  data: {names: ['数据量', 'Data'], base: 'b', units: [
    ['b', '字节', 'B', 1], ['kb', 'KB', 'KB', 1e3], ['mb', 'MB', 'MB', 1e6], ['gb', 'GB', 'GB', 1e9], ['tb', 'TB', 'TB', 1e12],
    ['kib', 'KiB', 'KiB', 1024], ['mib', 'MiB', 'MiB', 1024 ** 2], ['gib', 'GiB', 'GiB', 1024 ** 3], ['bit', '比特', 'bit', .125]]},
  speed: {names: ['速度', 'Speed'], base: 'ms', units: [
    ['ms', '米每秒', 'm/s', 1], ['kmh', '千米每小时', 'km/h', 1 / 3.6], ['mph', '英里每小时', 'mph', .44704], ['kn', '节', 'kn', .514444],
    ['fts', '英尺每秒', 'ft/s', .3048]]},
  time: {names: ['时间', 'Time'], base: 's', units: [
    ['s', '秒', 's', 1], ['ms', '毫秒', 'ms', .001], ['min', '分钟', 'min', 60], ['h', '小时', 'h', 3600], ['d', '天', 'd', 86400], ['wk', '周', 'wk', 604800],
    ['yr', '年（365 天）', 'yr (365 d)', 31536000]]}
};
// Every unit of one category, in the page's language: [name, value].
function convertUnits(kind, value, from) {
  const group = UNITS[kind];
  const named = ([, zh, en]) => english ? en : zh;
  if (kind === 'temperature') {
    const celsius = {c: value, f: (value - 32) * 5 / 9, k: value - 273.15}[from];
    return group.units.map(unit => [named(unit), {c: celsius, f: celsius * 9 / 5 + 32, k: celsius + 273.15}[unit[0]]]);
  }
  const base = value * group.units.find(unit => unit[0] === from)[3];
  return group.units.map(unit => [named(unit), base / unit[3]]);
}
const unitOptions = kind => UNITS[kind].units.map(([id, zh, en]) => [id, zh, en]);
const tidy = n => String(Number(n.toPrecision(10)));
simple['unit-convert'] = {
  action: ['开始换算', 'Convert'],
  form: () => [
    pick('kind', ['类别', 'Category'], Object.entries(UNITS).map(([id, group]) => [id, group.names[0], group.names[1]]), 'length'),
    count('value', ['数值', 'Value'], 1, -1e15, 1e15),
    pick('from', ['原始单位', 'From'], unitOptions('length'), 'm'),
    pick('to', ['目标单位', 'To'], unitOptions('length'), 'ft')
  ],
  wire() {
    // A new category brings its own units, so both lists are rebuilt from it.
    $('#kind').onchange = () => {
      const group = UNITS[$('#kind').value];
      for (const id of ['from', 'to']) $('#' + id).replaceChildren(...unitOptions($('#kind').value).map(([value, zh, en]) => new Option(tr(zh, en), value)));
      $('#from').value = group.base;
      $('#to').value = group.units[1][0];
      $('#inputs').dispatchEvent(new Event('input', {bubbles: true}));
    };
  },
  sample: () => ({values: {kind: 'mass', value: '350', from: 'kg', to: 'lb'}}),
  run: v => {
    const value = number(v.value, '数值', 'Value', -1e15, 1e15);
    const rows = convertUnits(v.kind, value, v.from).map(([name, n]) => [name, tidy(n)]);
    const name = id => UNITS[v.kind].units.find(unit => unit[0] === id)[english ? 2 : 1];
    return {blob: report(Object.fromEntries(rows)), name: 'converted.json', label: tr('下载 JSON', 'Download JSON'),
      title: tr(`${tidy(value)} ${name(v.from)} = ${rows.find(r => r[0] === name(v.to))[1]} ${name(v.to)}`,
        `${tidy(value)} ${name(v.from)} = ${rows.find(r => r[0] === name(v.to))[1]} ${name(v.to)}`),
      view: table([tr('单位', 'Unit'), tr('结果', 'Value')], rows)};
  }
};

// sRGB to HSL and HSV. Hue is in degrees, saturation and lightness in percent.
function toHsl([r, g, b]) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, delta = max - min, light = (max + min) / 2;
  let hue = 0;
  if (delta) {
    const [x, y, z] = [r, g, b].map(v => v / 255);
    hue = max === x ? ((y - z) / delta) % 6 : max === y ? (z - x) / delta + 2 : (x - y) / delta + 4;
    hue = Math.round(hue * 60 + 360) % 360;
  }
  const saturation = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
  return [hue, Math.round(saturation * 100), Math.round(light * 100)];
}
function toHsv([r, g, b]) {
  const [x, y, z] = [r, g, b].map(v => v / 255), max = Math.max(x, y, z), min = Math.min(x, y, z), delta = max - min;
  let hue = 0;
  if (delta) hue = Math.round(((max === x ? (y - z) / delta : max === y ? (z - x) / delta + 2 : (x - y) / delta + 4) * 60 + 360) % 360);
  return [hue, Math.round((max ? delta / max : 0) * 100), Math.round(max * 100)];
}
function toHslFloat([r, g, b]) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, delta = max - min, light = (max + min) / 2;
  return [toHsl([r, g, b])[0], delta ? delta / (1 - Math.abs(2 * light - 1)) : 0, light];
}
// HSL back to sRGB, kept as fractions so that a scheme can be built from the original hue.
function fromHsl(hue, saturation, light) {
  const chroma = (1 - Math.abs(2 * light - 1)) * saturation, x = chroma * (1 - Math.abs((hue / 60) % 2 - 1)), m = light - chroma / 2;
  const [r, g, b] = hue < 60 ? [chroma, x, 0] : hue < 120 ? [x, chroma, 0] : hue < 180 ? [0, chroma, x]
    : hue < 240 ? [0, x, chroma] : hue < 300 ? [x, 0, chroma] : [chroma, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255));
}
simple['color-convert'] = {
  action: ['开始转换', 'Convert'],
  form: () => [colour('hex', ['十六进制色值，或用取色器选一个颜色', 'Hex value, or pick a colour'], '#EE5A27')],
  sample: () => ({values: {hex: '#EE5A27'}}),
  run: v => {
    const raw = v.hex.trim().replace(/^#/, '');
    if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) fail(tr('请输入 3 位或 6 位的十六进制色值，例如 EE5A27。', 'Enter a 3- or 6-digit hex value, such as EE5A27.'));
    const full = raw.length === 3 ? raw.replace(/./g, '$&$&') : raw;
    const rgb = full.match(/../g).map(pair => parseInt(pair, 16));
    const [r, g, b] = rgb, [h, s, l] = toHsl(rgb), [, sv, vValue] = toHsv(rgb);
    const k = Math.max(...rgb) / 255, cmyk = [k - r / 255, k - g / 255, k - b / 255].map(n => Math.round(n * 100));
    const upper = full.toUpperCase();
    const formats = [
      ['HEX', '#' + upper], ['RGB', `rgb(${r}, ${g}, ${b})`], ['HSL', `hsl(${h}, ${s}%, ${l}%)`],
      ['HSV', `hsv(${h}, ${sv}%, ${vValue}%)`], ['CMYK', `cmyk(${cmyk[0]}%, ${cmyk[1]}%, ${cmyk[2]}%, ${Math.round((1 - k) * 100)}%)`]
    ];
    const [hue, saturation, light] = toHslFloat(rgb);
    const turn = degrees => (hue + degrees + 360) % 360;
    const schemes = [
      [tr('互补色', 'Complement'), [turn(180)]],
      [tr('类似色', 'Analogous'), [turn(-30), turn(30)]],
      [tr('三分色', 'Triad'), [turn(120), turn(240)]],
      [tr('明暗阶梯', 'Lightness ramp'), []]
    ];
    const css = (red, green, blue) => '#' + hexes([red, green, blue]).toUpperCase();
    const view = document.createElement('div');
    for (const [name, hues] of schemes) {
      const colours = name ? hues.map(angle => fromHsl(angle, saturation, light)) : [.95, .82, .69, .56, .43, .3, .17, .1].map(step => fromHsl(hue, saturation, step));
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('p'), {className: 'caption', textContent: name}));
      const swatches = document.createElement('div');
      swatches.className = 'swatches';
      for (const colour of colours) {
        const figure = document.createElement('figure'), paint = document.createElement('i'), caption = document.createElement('figcaption');
        paint.style.backgroundColor = css(...colour);
        caption.textContent = css(...colour);
        figure.append(paint, caption);
        swatches.append(figure);
      }
      row.append(swatches);
      view.append(row);
    }
    view.append(text('p', tr('样式变量', 'Style variables')), text('pre', `--color: #${upper};\n--color-rgb: ${r}, ${g}, ${b};\n--color-hsl: ${h} ${s}% ${l}%;\n--color-complement: ${css(...fromHsl(turn(180), saturation, light))};`));
    return {blob: plain(formats.map(f => f[0] + ': ' + f[1]).join('\n') + '\n'), name: 'colour.txt', label: tr('下载文本', 'Download text'),
      title: tr(`#${upper} · rgb(${r}, ${g}, ${b})`, `#${upper} · rgb(${r}, ${g}, ${b})`),
      view: (() => { const box = document.createElement('div'); box.append(table([tr('格式', 'Format'), tr('写法', 'Value')], formats), view); return box; })()};
  }
};

const LOOK_ALIKE = '0O1lI';
const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~'
};
simple['password'] = {
  action: ['生成密码', 'Generate passwords'],
  form: () => [
    count('length', ['长度', 'Length'], 16, 4, 128),
    count('many', ['数量', 'Count'], 5, 1, 50),
    check('lower', ['小写字母 a 到 z', 'Lower-case letters a to z'], true),
    check('upper', ['大写字母 A 到 Z', 'Upper-case letters A to Z'], true),
    check('digits', ['数字 0 到 9', 'Digits 0 to 9'], true),
    check('symbols', ['符号，如 ! 和 #', 'Symbols such as ! and #'], true),
    check('alike', ['排除 0、O、1、l、I 这类容易看混的字符', 'Leave out look-alikes such as 0, O, 1, l and I'])
  ],
  sample: () => ({values: {length: '20', many: '5', lower: true, upper: true, digits: true, symbols: true, alike: false}}),
  run: v => {
    const length = number(v.length, '长度', 'Length', 4, 128), many = number(v.many, '数量', 'Count', 1, 50);
    const chosen = Object.keys(SETS).filter(set => v[set]);
    if (!chosen.length) fail(tr('请至少勾选一类字符。', 'Tick at least one kind of character.'));
    const parts = chosen.map(set => [...SETS[set]].filter(ch => !(v.alike && LOOK_ALIKE.includes(ch))).join(''));
    const pool = parts.join('');
    const list = new Set();
    // Each password is drawn again until every chosen kind appears in it.
    while (list.size < many) {
      const password = randomText(pool, length);
      if (parts.every(part => [...password].some(ch => part.includes(ch)))) list.add(password);
    }
    const bits = Math.round(length * Math.log2(pool.length));
    const view = document.createElement('ol');
    view.className = 'codes';
    for (const password of list) {
      const copy = Object.assign(document.createElement('button'), {type: 'button'});
      copy.append(password, text('span', tr('点击复制', 'Click to copy')));
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(password);
          copy.lastChild.textContent = tr('已复制', 'Copied');
          setTimeout(() => { copy.lastChild.textContent = tr('点击复制', 'Click to copy'); }, 1500);
        } catch { copy.lastChild.textContent = tr('请手动复制', 'Copy it by hand'); }
      };
      const item = document.createElement('li');
      item.append(copy);
      view.append(item);
    }
    view.append(Object.assign(document.createElement('li'), {className: 'note', textContent: tr('密码只显示在这个页面上。请存进密码管理器，不要长期保存成文本文件。', 'Passwords are shown on this page only. Keep them in a password manager, not in a text file.')}));
    return {blob: plain([...list].join('\n') + '\n'), name: 'passwords.txt', label: tr('下载文本', 'Download text'),
      title: tr(`${many} 个密码 · 每个约 ${bits} 比特`, `${tally(many, 'password', 'passwords')} · about ${bits} bits each`), view};
  }
};

// RMB amounts in words, as written on receipts. Groups of four digits carry 仟佰拾, then 万 and 亿.
function rmbUpper(input) {
  const raw = String(input).trim();
  if (!/^\d{1,12}(\.\d{0,2})?$/.test(raw)) throw new Error('请输入金额：最多 12 位整数和 2 位小数，例如 1234.56。');
  const [whole, decimals = ''] = raw.split('.');
  const [jiao, fen] = (decimals + '00').slice(0, 2).split('').map(Number);
  const digits = '零壹贰叁肆伍陆柒捌玖', places = ['', '拾', '佰', '仟'], ranks = ['', '万', '亿'];
  const groups = [];
  for (let end = whole.length; end > 0; end -= 4) groups.unshift(whole.slice(Math.max(0, end - 4), end));
  let out = '', pending = false;
  groups.forEach((group, index) => {
    let written = '';
    for (let i = 0; i < group.length; i++) {
      const d = Number(group[i]);
      if (!d) { if (out) pending = true; continue; }
      if (pending) { out += '零'; pending = false; }
      // 壹拾 keeps its 壹 on receipts, so no digit is dropped before 拾.
      out += digits[d] + places[group.length - 1 - i];
      written = 'yes';
    }
    if (written) out += ranks[groups.length - 1 - index];
  });
  if (!out) out = '零';
  let tail = '整';
  if (jiao || fen) {
    tail = jiao ? digits[jiao] + '角' : fen ? '零' : '';
    if (fen) tail += digits[fen] + '分';
  }
  return out + '元' + tail;
}
simple['rmb-upper'] = {
  action: ['转换', 'Convert'],
  form: () => [
    line('amount', ['金额（元）', 'Amount'], '1234.56', false),
    check('prefix', ['在前面加上「人民币」', 'Prefix with 人民币']),
    check('zheng', ['结尾的「整」写成「正」', 'Write 正 instead of 整 at the end'])
  ],
  sample: () => ({values: {amount: '1234.56', prefix: false, zheng: false}}),
  run: v => {
    let out;
    try { out = rmbUpper(v.amount); } catch (error) { fail(error.message); }
    if (v.zheng) out = out.replace(/整$/, '正');
    if (v.prefix) out = '人民币' + out;
    return {blob: plain(out + '\n'), name: 'amount.txt', label: tr('下载文本', 'Download text'),
      title: out, view: excerpt(out)};
  }
};

// For each character an encoding can produce, the bytes it came from. The GBK and Big5 tables are
// built from the browser's own decoder in one pass; Windows-1252 is a byte-for-byte table.
const REVERSED = new Map();
function reverse(encoding) {
  if (REVERSED.has(encoding)) return REVERSED.get(encoding);
  const table = new Map();
  if (encoding === 'windows-1252') {
    const special = {0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021,
      0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019,
      0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161,
      0x9b: 0x203a, 0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178};
    for (let byte = 0; byte < 256; byte++) table.set(String.fromCodePoint(special[byte] ?? byte), [byte]);
  } else {
    // Every two-byte code is decoded in one pass, each followed by a zero byte that no code contains.
    const codes = [], sources = [];
    for (let lead = 0x81; lead <= 0xfe; lead++)
      for (let trail = 0x40; trail <= 0xfe; trail++) { codes.push(lead, trail, 0); sources.push([lead, trail]); }
    // GBK also maps single bytes above 0x7F, such as the euro sign at 0x80.
    for (let byte = 0x80; byte <= 0xff; byte++) { codes.push(byte, 0); sources.push([byte]); }
    const chars = new TextDecoder(encoding).decode(new Uint8Array(codes)).split('\u0000');
    sources.forEach((bytes, at) => {
      const text = chars[at];
      if (text && text.length === 1 && text !== '\ufffd' && !table.has(text)) table.set(text, bytes);
    });
  }
  REVERSED.set(encoding, table);
  return table;
}
// Bytes are rebuilt for each run of characters the encoding produced. A character it cannot have
// produced passes through unchanged. A run that is not UTF-8 marks the whole attempt void.
function repair(source, encoding) {
  const table = reverse(encoding), runs = [];
  let bytes = [];
  const flush = mark => {
    if (!bytes.length) return true;
    // Bytes left over at the end belong to a character that was already lost. Up to three may be
    // dropped, and unless that loss is marked already, one replacement character records it.
    for (let drop = 0; drop <= 3; drop++) {
      try {
        runs.push(new TextDecoder('utf-8', {fatal: true}).decode(new Uint8Array(bytes.slice(0, bytes.length - drop))) + (drop && mark ? '\ufffd' : ''));
        bytes = [];
        return true;
      } catch { if (drop === 3) return false; }
    }
  };
  for (const ch of source) {
    const code = ch.codePointAt(0), found = code < 0x80 ? [code] : table.get(ch);
    if (!found) { if (!flush(ch !== '\ufffd')) return null; runs.push(ch); } else bytes.push(...found);
  }
  return flush(true) ? runs.join('') : null;
}
// A result passes when it holds no control or formatting character and at most a few replacement
// marks. Each mark is a character that the garbled text had already lost.
function readable(text) {
  if (!text || /[\p{Cc}\p{Cf}]/u.test(text)) return 0;
  const chars = [...text];
  return chars.filter(ch => ch === '\ufffd').length * 3 <= chars.length ? 1 : 0;
}
const MOJIBAKE_MODES = [['auto', '自动识别编码', 'Detect encoding'], ['gbk', 'GBK（简体中文）', 'GBK (Simplified Chinese)'],
  ['big5', 'Big5（繁体中文）', 'Big5 (Traditional Chinese)'], ['windows-1252', 'Windows-1252（西文）', 'Windows-1252 (Western)']];
simple['mojibake'] = {
  action: ['尝试修复', 'Repair'],
  form: () => [
    area('text', ['乱码原文', 'Garbled text'], '', 7, false),
    pick('mode', ['来源', 'Source encoding'], MOJIBAKE_MODES, 'auto')
  ],
  sample: () => ({values: {mode: 'auto', text: english ? 'An old export shows the word Ã©tÃ©.' : '浣犲ソ锛屾枃浠跺凡淇濆瓨'}}),
  // Each line is repaired on its own, so one garbled column of a pasted table does not block the rest.
  run: v => {
    limit(v.text, 2e5);
    const lines = v.text.split('\n');
    let best = null;
    for (const encoding of v.mode === 'auto' ? ['gbk', 'big5', 'windows-1252'] : [v.mode]) {
      const out = lines.map(line => { const fixed = repair(line, encoding); return fixed && readable(fixed) ? fixed : line; });
      // Text that comes back unchanged was not garbled, so that encoding is not the answer.
      const fixed = out.filter((line, at) => line !== lines[at]).length;
      if (fixed && (!best || fixed > best.fixed)) best = {out: out.join('\n'), encoding, fixed};
    }
    if (!best) fail(tr('无法修复：没有一行能还原成正常文字。原文可能已经丢失信息，也可能混有正常的汉字。可以只粘贴乱码部分，或手动选择来源编码。', 'Cannot repair it: no line reads as ordinary text afterwards. Information may already be lost, or sound characters are mixed in. Paste only the garbled part, or choose the encoding.'));
    const name = {gbk: 'GBK', big5: 'Big5', 'windows-1252': 'Windows-1252'}[best.encoding];
    return {blob: plain(best.out), name: 'repaired.txt', label: tr('下载文本', 'Download text'),
      title: tr(`已按 ${name} 还原 ${best.fixed} 行`, `Restored ${tally(best.fixed, 'line', 'lines')} from ${name}`), view: excerpt(best.out)};
  }
};

if (page === 'try-on') {
  if (!window.TryOnLooks || !window.TryOnView || !window.TryOnTool || !window.TryOnPreview ||
      !window.TryOnWardrobe || window.TryOnLooks.looks?.length !== 81) {
    const retry = text('button',tr('试衣间加载中断，点此重新加载','Loading interrupted. Reload the fitting room'));
    retry.type = 'button';
    retry.onclick = () => location.reload();
    $('#fit-loading').replaceChildren(retry);
    return;
  }
  window.TryOnTool({$,tr,canvas,encode,decode,complete});
  return;
}

// The diagram editor keeps the last good graph while its source is being edited.
if (page === 'architecture') {
  window.ArchitectureTool({$,tr,crc32,message,complete});
  return;
}

// Additional tool sets are loaded only on the pages that use them.
// Each takes the helpers of the site and gives back its tools.
const kitHelpers = {$, tr, fail, busy, canvas, encode, crc32, md5, message, MB, bytes, text, table, number, limit,
  area, line, count, pick, check, colour, drop, sectioned, excerpt, plain, decode, needFiles, landscape, readRows, reset, zipStore, read, timing, ms};
for (const kit of [window.PDFKIT, window.MARKKIT, window.STUDIOKIT, window.UTILITYKIT, window.AVATARKIT, window.AIKIT, window.VIDEOLINGO]) if (kit) Object.assign(simple, kit(kitHelpers));

// Every declarative tool reads its form and runs with the same workbench as the others.
for (const key of Object.keys(simple)) tools[key] = {run: state => simple[key].run(readForm(simple[key]), state)};

window.addEventListener('hashchange', render);
render();
})();
