(() => {
'use strict';

window.STUDIOKIT = ({$, tr, fail, canvas, encode, text, table, bytes, line, count, pick, check, colour, drop,
                     number, needFiles, decode, landscape, message, reset}) => {
  const specs = {};
  const node = (tag, className) => Object.assign(document.createElement(tag), {className});
  const action = (label, fn) => Object.assign(node('button', 'compact-action'), {type: 'button', textContent: label, onclick: fn});
  const imageTypes = 'image/png,image/jpeg,image/webp';
  const chooseImage = () => drop(['选择图片', 'Choose an image'], imageTypes, ['JPG、PNG 或 WebP，最大 24 MB', 'JPG, PNG or WebP up to 24 MB']);
  const chooseSet = () => drop(['选择多张图片', 'Choose images'], imageTypes,
    ['2 至 24 张，单张不超过 16 MB，合计不超过 64 MB', '2–24 images, 16 MB each, 64 MB total'], true);
  const file = state => needFiles(state.files[0])[0];
  const pngFile = async (c, name) => new File([await encode(c, 'image/png')], name + '.png', {type: 'image/png'});
  const still = () => pngFile(landscape(960, 680), 'coast');
  const photos = () => Promise.all([0, 1, 2, 3].map(async i => {
    const c = landscape(540, 390), x = c.getContext('2d');
    x.resetTransform();
    x.fillStyle = ['#194f7105', '#f378472a', '#73354b61', '#11295599'][i];
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(60 + 115*i, 85);
    x.lineTo(123 + 115*i, 68);
    x.lineTo(90 + 115*i, 103);
    x.lineTo(84 + 115*i, 91);
    x.fill();
    return pngFile(c, 'coast-' + (i+1));
  }));
  const rgb = value => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) fail(tr('请填写六位色值，如 #075C50。', 'Use a six-digit colour such as #075C50.'));
    return value;
  };
  const integer = (value, min, max) => {
    const n = number(value, '数值', 'Value', min, max);
    if (!Number.isInteger(n)) fail(tr('请填写整数。', 'Enter a whole number.'));
    return n;
  };
  const bounds = (w, h) => {
    if (w * h > 24000000 || Math.max(w, h) > 16384 || Math.min(w, h) < 1)
      fail(tr('输出最大 2400 万像素，最长边 16384 像素。请先缩小尺寸。', 'Reduce dimensions to 24 MP and a maximum edge of 16,384 px.'));
    return canvas(w, h);
  };
  const saveImage = async (out, name) => {
    const blob = await encode(out, 'image/png');
    return {blob, name: name + '.png', title: out.width + ' × ' + out.height + ' · PNG · ' + bytes(blob.size),
      label: tr('下载 PNG', 'Download PNG')};
  };
  function stage(label) {
    const box = node('div', 'media-editor'), view = node('canvas', 'edit-view'), bar = node('div', 'edit-bar');
    const note = text('span', label);
    view.setAttribute('aria-label', label);
    bar.append(note);
    box.append(view, bar);
    box.hidden = true;
    $('.f-drop').after(box);
    return {box, view, bar, note};
  }
  // Keep one preview bitmap. Export always reads the original at its own resolution.
  async function showImage(editor, f) {
    editor.box.hidden = true;
    editor.src = null;
    const bitmap = await decode(f);
    try {
      const w = bitmap.width, h = bitmap.height, scale = Math.min(1, 1200 / Math.max(w, h));
      const src = canvas(w * scale, h * scale);
      src.getContext('2d').drawImage(bitmap, 0, 0, src.width, src.height);
      Object.assign(editor, {src, w, h});
      editor.view.width = src.width;
      editor.view.height = src.height;
      editor.box.hidden = false;
    } finally { bitmap.close(); }
  }
  const point = (editor, e) => {
    const r = editor.view.getBoundingClientRect();
    return [Math.min(editor.w, Math.max(0, Math.round((e.clientX - r.left) * editor.w / r.width))),
      Math.min(editor.h, Math.max(0, Math.round((e.clientY - r.top) * editor.h / r.height)))];
  };

  // Selection coordinates are always original pixels, including on a phone or after a resize.
  const fields = ['left', 'top', 'width', 'height'];
  const rectFields = () => [count('left', ['左边距（px）', 'Left (px)'], 0, 0, 32000000),
    count('top', ['上边距（px）', 'Top (px)'], 0, 0, 32000000),
    count('width', ['选区宽度（px）', 'Width (px)'], 1, 1, 32000000),
    count('height', ['选区高度（px）', 'Height (px)'], 1, 1, 32000000)];
  function hideArea(x, original, region, scaleX, scaleY, kind, block) {
    const [left, top, width, height] = region;
    const l = Math.floor(left * scaleX), t = Math.floor(top * scaleY);
    const w = Math.ceil((left + width) * scaleX) - l, h = Math.ceil((top + height) * scaleY) - t;
    x.fillStyle = '#171d21';
    x.fillRect(l, t, w, h);
    if (kind === 'mosaic') {
      // The caller supplies an independent source, so overlapping boxes never
      // reintroduce an unmasked portion of the original at their edges.
      const temp = canvas(Math.max(1, Math.floor(width / block)), Math.max(1, Math.floor(height / block)));
      const small = temp.getContext('2d');
      small.fillStyle = '#171d21';
      small.fillRect(0, 0, temp.width, temp.height);
      small.drawImage(original, l, t, w, h, 0, 0, temp.width, temp.height);
      x.imageSmoothingEnabled = false;
      x.drawImage(temp, l, t, w, h);
    }
  }
  function boxTool(redact) {
    let ed, boxes = [], anchor, selected, example;
    const current = () => fields.map(id => Number($('#' + id).value));
    const valid = r => r.every(Number.isInteger) && r[0] >= 0 && r[1] >= 0 && r[2] > 0 && r[3] > 0 &&
      r[0] + r[2] <= ed.w && r[1] + r[3] <= ed.h;
    function draw() {
      if (!ed?.src) return;
      const x = ed.view.getContext('2d'), {width:w,height:h} = ed.src, sx = w / ed.w, sy = h / ed.h;
      x.clearRect(0, 0, w, h);
      x.drawImage(ed.src, 0, 0);
      const r = current();
      if (redact) {
        const size = Math.max(6, Math.min(100, Number($('#pixel').value) || 16));
        for (const region of [...boxes, ...(selected && valid(r) ? [r] : [])]) hideArea(x, ed.src, region, sx, sy, $('#cover').value, size);
        $('#pixel').closest('.field').hidden = $('#cover').value !== 'mosaic';
      }
      if (!selected || !valid(r)) return;
      const l = sx * r[0], t = sy * r[1], a = sx * r[2], b = sy * r[3];
      x.save();
      if (!redact) {
        x.fillStyle = 'rgba(8,16,20,.54)';
        x.beginPath(); x.rect(0, 0, w, h); x.rect(l, t, a, b); x.fill('evenodd');
        x.strokeStyle = 'rgba(255,255,255,.6)';
        for (const n of [1, 2]) {
          x.beginPath(); x.moveTo(l + a * n / 3, t); x.lineTo(l + a * n / 3, t + b);
          x.moveTo(l, t + b * n / 3); x.lineTo(l + a, t + b * n / 3); x.stroke();
        }
      }
      x.lineWidth = Math.max(2, w / 450);
      x.strokeStyle = '#fff'; x.strokeRect(l, t, a, b);
      x.strokeStyle = '#273432'; x.setLineDash([6, 6]); x.strokeRect(l, t, a, b);
      x.restore();
    }
    function set(r, show = true) {
      selected = show;
      fields.forEach((id, i) => { $('#' + id).value = String(r[i]); });
      reset(); draw();
    }
    function centred() {
      const ratio = redact ? 0 : Number($('#ratio').value);
      if (!ratio) return [0, 0, ed.w, ed.h];
      const w = Math.max(1, Math.min(ed.w, Math.floor(ed.h * ratio)));
      const h = Math.min(ed.h, Math.max(1, Math.round(w / ratio)));
      return [Math.floor((ed.w - w) / 2), Math.floor((ed.h - h) / 2), w, h];
    }
    return {
      action: redact ? ['导出遮挡后的图片', 'Apply redactions'] : ['裁剪图片', 'Crop image'],
      form: () => [chooseImage(), ...(redact ? [
        pick('cover', ['遮挡方式', 'Cover'], [['solid','实色遮挡','Solid cover'],['mosaic','马赛克','Pixelate']], 'solid'),
        count('pixel', ['色块边长（px）','Block size (px)'], 18, 6, 100)] : [
        pick('ratio', ['裁剪比例', 'Crop ratio'], [['0','自由裁剪','Free'], ['1','1 ∶ 1','1 ∶ 1'],
          ['1.3333333333333333','4 ∶ 3','4 ∶ 3'],['1.7777777777777777','16 ∶ 9','16 ∶ 9'],['0.5625','9 ∶ 16','9 ∶ 16']], '0'),
        pick('turn', ['裁剪后旋转', 'Rotate after cropping'], [['0','不旋转','None'],['90','90°','90°'],['180','180°','180°'],['270','270°','270°']], '0')]),
        ...rectFields()],
      wire: () => {
        ed = stage(redact ? tr('拖动框选，可连续添加多个区域。', 'Drag to cover an area. Draw again to add another.') :
          tr('拖动选取画面，或在下方输入像素。', 'Drag to select or enter pixels below.'));
        if (redact) {
          $('#pixel').closest('.field').hidden = true;
          ed.bar.append(action(tr('追加选区', 'Add box'), () => {
            if (boxes.length >= 31 || !valid(current())) return;
            if (selected) boxes.push(current());
            set([0, 0, Math.max(1, Math.floor(ed.w / 4)), Math.max(1, Math.floor(ed.h / 6))]);
          }), action(tr('撤销上一区', 'Undo box'), () => {
            if (boxes.length) set(boxes.pop()); else set(current(),false);
          }));
        } else {
          $('#ratio').onchange = () => { if (ed.src) set(centred()); };
          ed.bar.append(action(tr('重新居中', 'Recenter'), () => set(centred())));
        }
        $('#inputs').addEventListener('input', e => {
          if (fields.includes(e.target.id)) selected = true;
          if (!redact && ['width', 'height'].includes(e.target.id)) $('#ratio').value = '0';
          draw();
        });
        ed.view.onpointerdown = e => {
          if (e.button || !ed.src || $('#inputs').disabled || anchor) return;
          if (redact && boxes.length >= 31) { message(tr('最多可遮挡 32 处。','Up to 32 boxes.'), true); return; }
          anchor = {start: point(ed, e), prior: current(), id:e.pointerId, moved:false};
          ed.view.setPointerCapture(e.pointerId);
        };
        ed.view.onpointermove = e => {
          if (!anchor || anchor.id !== e.pointerId) return;
          const [a,b] = anchor.start, [u,v] = point(ed,e);
          let w = Math.abs(u-a), h = Math.abs(v-b);
          if (!w || !h) return;
          if (redact && !anchor.moved && selected && valid(anchor.prior)) boxes.push(anchor.prior);
          anchor.moved = true;
          const ratio = redact ? 0 : Number($('#ratio').value);
          if (ratio) {
            w = Math.max(1, Math.min(w, Math.round(h * ratio)));
            h = Math.max(1, Math.min(h, Math.round(w / ratio)));
          }
          set([u<a ? a-w : a, v<b ? b-h : b, w, h]);
        };
        ed.view.onlostpointercapture = () => { anchor = null; };
      },
      files: {mb: 24, picked: async (_,files) => {
        await showImage(ed, files[0]);
        boxes = []; anchor = null;
        set(redact ? [Math.floor(ed.w*.28), Math.floor(ed.h*.40), Math.max(1,Math.floor(ed.w*.44)), Math.max(1,Math.floor(ed.h*.2))] : centred(), !redact || files[0] === example);
      }},
      sample: () => ({file:async () => (example = await still()), values:redact ? {cover:'solid', pixel:18} : {ratio:'1',turn:'0'}}),
      run: async (v,state) => {
        const f = file(state), r = current();
        if (!selected) fail(tr('请先在图片上拖出要遮挡的区域。','Select an area to cover first.'));
        if (!ed.src || !valid(r)) fail(tr('选区须位于图片内，宽高请填正整数。', 'Use a whole-pixel rectangle inside the image.'));
        const image = await decode(f);
        try {
          if (redact) {
            const out = bounds(image.width, image.height), x = out.getContext('2d');
            x.drawImage(image, 0, 0);
            const block = v.cover === 'mosaic' ? integer(v.pixel, 6, 100) : 18;
            for (const rect of [...boxes, r]) hideArea(x, image, rect, 1, 1, v.cover, block);
            return saveImage(out, 'redacted');
          }
          const [l, t, w, h] = r, swap = Number(v.turn) % 180;
          const out = bounds(swap ? h : w, swap ? w : h), x = out.getContext('2d');
          x.translate(out.width / 2, out.height / 2); x.rotate(Number(v.turn) * Math.PI / 180);
          x.drawImage(image, l, t, w, h, -w/2, -h/2, w, h);
          return saveImage(out, 'cropped');
        } finally { image.close(); }
      }
    };
  }
  specs['image-crop'] = boxTool(false);
  specs['image-redact'] = boxTool(true);

  // A shared queue preserves the picker order and the user's edits, even for duplicate filenames.
  function queue() {
    let items = [];
    const list = node('ol','picked');
    function refresh(focus) {
      list.replaceChildren();
      items.forEach((item,i) => {
        const row = document.createElement('li'), moves = node('div','moves'), name = node('span','name');
        name.textContent = item.f.name;
        name.append(text('span', item.w + ' × ' + item.h));
        for (const delta of [-1, 1]) {
          const j = i + delta;
          const btn = Object.assign(node('button','move'), {type:'button', textContent:delta<0 ? '↑' : '↓', disabled: j<0 || j>=items.length});
          btn.setAttribute('aria-label', (delta<0 ? tr('上移 ', 'Move up ') : tr('下移 ', 'Move down ')) + item.f.name);
          btn.onclick = () => {
            [items[i],items[j]] = [items[j],items[i]];
            reset(); refresh(j);
          };
          moves.append(btn);
        }
        row.append(text('b', i+1),name,moves);
        list.append(row);
      });
      if (focus !== undefined) list.children[focus].querySelector('button:enabled')?.focus();
    }
    return {
      wire: () => $('.f-drop').after(list),
      files: {many:true, count:[2,24], mb:16, total:64, picked: async (_,files) => {
        list.replaceChildren();
        items = [];
        const next = [];
        for (const f of files) {
          const image = await decode(f);
          next.push({f, w:image.width, h:image.height});
          image.close();
        }
        items = next;
        refresh();
      }},
      get: () => needFiles(items)
    };
  }
  const collage = queue();
  specs['image-stitch'] = {
    action:['拼接图片','Join images'], files:collage.files, wire:collage.wire,
    form: () => [chooseSet(), pick('layout',['排列方式','Layout'], [['down','竖向长图','Vertical strip'],['across','横向长图','Horizontal strip'],
      ['2','两列网格','Two columns'],['3','三列网格','Three columns']], 'down'),
      count('edge',['单格宽度（横排时为高度）','Cell width (height for horizontal)'],720,32,4096),
      count('gap',['间距（px）','Spacing (px)'],0,0,200), colour('paper',['背景色','Background'],'#FFFFFF')],
    sample: () => ({files:photos,values:{layout:'2',edge:360,gap:10,paper:'#FFFFFF'}}),
    run: async v => {
      const items = collage.get(), side = integer(v.edge,32,4096), gap = integer(v.gap,0,200);
      const across = v.layout === 'across', cols = Number(v.layout);
      let w = 0, h = 0;
      const frames = items.map(({f,w:iw,h:ih}, i) => {
        if (cols) {
          const n = Math.min(items.length,cols);
          w = n*(side+gap)-gap;
          h = Math.ceil(items.length/n)*(side+gap)-gap;
          const scale = side/Math.max(iw,ih), cw = Math.max(1,Math.round(iw*scale)), ch = Math.max(1,Math.round(ih*scale));
          return [f, i%n*(side+gap)+Math.floor((side-cw)/2), Math.floor(i/n)*(side+gap)+Math.floor((side-ch)/2), cw,ch];
        }
        if (across) {
          h = side;
          const l = w + (i ? gap : 0), cw = Math.max(1,Math.round(side*iw/ih));
          w = l + cw;
          return [f,l,0,cw,h];
        }
        w = side;
        const t = h + (i ? gap : 0), ch = Math.max(1,Math.round(side*ih/iw));
        h = t + ch;
        return [f,0,t,w,ch];
      });
      const out = bounds(w,h), x = out.getContext('2d');
      x.fillStyle = rgb(v.paper); x.fillRect(0,0,w,h);
      for (const [f,...rect] of frames) {
        const image = await decode(f);
        try { x.drawImage(image,...rect); } finally { image.close(); }
      }
      return saveImage(out,'joined');
    }
  };

  function stamp(out, src, v) {
    const x = out.getContext('2d'), w = out.width, h = out.height;
    x.clearRect(0,0,w,h);
    x.drawImage(src, 0, 0, w, h);
    const size = Math.max(1, Math.round(Math.min(w,h)*v.size/100));
    x.save();
    x.font = '600 ' + size + 'px system-ui, sans-serif';
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    x.fillStyle = v.ink;
    x.globalAlpha = v.opacity/100;
    const width = Math.min(w*.86, x.measureText(v.caption).width);
    if (v.location === 'tile') {
      const d = Math.hypot(w,h);
      x.translate(w/2,h/2); x.rotate(-Math.PI/6);
      const dx = Math.max(d/16,width+size*2), dy = Math.max(d/22,size*3);
      for (let y = -Math.ceil(d/2/dy); y <= d/2/dy; y++)
        for (let i = -Math.ceil(d/2/dx); i <= d/2/dx; i++) x.fillText(v.caption,(i+(y%2)*.5)*dx,y*dy,width);
    } else {
      const off = Math.min(w,h)*.055;
      const a = v.location === 'center' ? w/2 : v.location === 'left' ? off+width/2 : w-off-width/2;
      x.fillText(v.caption,a,v.location === 'center' ? h/2 : h-off-size*.6,width);
    }
    x.restore();
  }
  let watermark;
  function stampPreview() {
    if (!watermark?.src) return;
    const v = Object.fromEntries(['size','ink','caption','location','opacity'].map(k=>[k,$('#'+k).value]));
    if (!/^#[0-9a-f]{6}$/i.test(v.ink)) return;
    v.size = Math.min(24,Math.max(2,Number(v.size)));
    stamp(watermark.view,watermark.src,v);
  }
  specs['image-watermark'] = {
    action:['添加水印','Add watermark'],
    form: () => [chooseImage(), line('caption',['水印文字','Watermark text'],'',false),
      pick('location',['位置','Position'], [['right','右下角','Bottom right'],['left','左下角','Bottom left'],['center','居中','Centre'],['tile','斜向平铺','Diagonal tiles']], 'right'),
      count('size',['字号（短边百分比）','Size (% of short edge)'],6,2,24),count('opacity',['不透明度（%）','Opacity (%)'],60,5,100),
      colour('ink',['文字颜色','Text colour'],'#FFFFFF')],
    wire: () => {
      watermark = stage(tr('预览会随设置更新。','Preview updates as you edit.'));
      $('#caption').maxLength = 80;
      $('#inputs').addEventListener('input',stampPreview);
    },
    files:{mb:24, picked: async (_,files)=>{await showImage(watermark,files[0]); stampPreview();}},
    sample: () => ({file:still,values:{caption:tr('仅供校对','Proof copy'),location:'tile',size:6,opacity:56,ink:'#FFFFFF'}}),
    run: async (v,state) => {
      if (!v.caption.trim()) fail(tr('请填写水印文字。','Enter the watermark text.'));
      rgb(v.ink); number(v.size,'字号','Size',2,24); number(v.opacity,'不透明度','Opacity',5,100);
      const img = await decode(file(state));
      try {
        const out = bounds(img.width,img.height);
        stamp(out,img,v);
        return saveImage(out,'watermarked');
      } finally { img.close(); }
    }
  };

  const hex = arr => '#' + arr.map(n => n.toString(16).padStart(2,'0')).join('').toUpperCase();
  const swatch = (value) => {
    const sw = canvas(46,46), x = sw.getContext('2d');
    x.fillStyle = value; x.fillRect(0,0,46,46);
    return sw;
  };
  let palette;
  specs['image-palette'] = {
    action:['提取配色','Extract palette'],
    form: () => [chooseImage(), count('swatches',['主色数量','Number of colours'],6,2,12)],
    wire: () => {
      palette = stage(tr('点击图片查看该点色值。','Click the image to sample a colour.'));
      palette.view.onpointerdown = e => {
        if (!palette.src || $('#inputs').disabled) return;
        const [x,y] = point(palette,e);
        const p = palette.src.getContext('2d').getImageData(Math.min(palette.src.width-1,Math.floor(x*palette.src.width/palette.w)),
          Math.min(palette.src.height-1,Math.floor(y*palette.src.height/palette.h)),1,1).data;
        const code = hex(Array.from(p.slice(0,3)));
        palette.note.replaceChildren(swatch(code), code + ' · RGB ' + p.slice(0,3).join(', ') + ' · ' + Math.round(p[3]/2.55) + '%');
      };
    },
    files:{mb:24, picked: async (_,files)=>{
      await showImage(palette,files[0]);
      palette.note.textContent = tr('点击图片查看该点色值。','Click the image to sample a colour.');
      palette.view.getContext('2d').drawImage(palette.src,0,0);
    }},
    sample: () => ({file:still,values:{swatches:6}}),
    run: async (v,state) => {
      file(state);
      if (!palette.src) fail(tr('请重新选择图片。','Choose the image again.'));
      const n = integer(v.swatches,2,12);
      const scale = Math.min(1,360/Math.max(palette.w,palette.h)), c = canvas(palette.w*scale,palette.h*scale);
      const x = c.getContext('2d');
      x.drawImage(palette.src,0,0,c.width,c.height);
      const data = x.getImageData(0,0,c.width,c.height).data, bins = new Map();
      for (let i = 0; i < data.length; i+=4) {
        if (data[i+3] < 128) continue;
        const key = (data[i]>>4)*256 + (data[i+1]>>4)*16 + (data[i+2]>>4);
        if (!bins.has(key)) bins.set(key,[0,0,0,0]);
        const bin = bins.get(key);
        for (let j=0;j<3;j++) bin[j] += data[i+j];
        bin[3]++;
      }
      const colors = [], view = node('div','swatch-grid');
      for (const b of [...bins.values()].sort((a,b)=>b[3]-a[3])) {
        const color = b.slice(0,3).map(k=>Math.round(k/b[3]));
        if (colors.some(a=>Math.hypot(...a.map((v,i)=>v-color[i])) < 38)) continue;
        const label = node('span','colour-chip');
        label.append(swatch(hex(color)),hex(color));
        view.append(label); colors.push(color);
        if (colors.length === n) break;
      }
      if (!colors.length) fail(tr('图中没有足够的不透明像素。','The image has too few opaque pixels.'));
      const css = ':root {\n' + colors.map((c,i)=>'  --color-' + (i+1) + ': ' + hex(c) + ';').join('\n') + '\n}\n';
      view.append(text('pre',css));
      return {blob:new Blob([css],{type:'text/css;charset=utf-8'}),name:'palette.css',view,
        title:tr('已选出 '+colors.length+' 种主色',colors.length+' dominant colours'),label:tr('下载 CSS','Download CSS')};
    }
  };

  specs['image-icon'] = {
    action:['生成 ICO 图标','Make ICO file'],
    form: () => [chooseImage(),pick('fit',['适应方式','Fit'],[['contain','完整保留，透明补边','Fit with transparent padding'],['cover','居中裁成正方形','Centre crop']], 'contain')],
    files:{mb:24,thumb:true},
    sample: () => ({file:still,values:{fit:'cover'}}),
    run: async (v,state) => {
      const img = await decode(file(state)), sizes = [16,32,48,64,128,256];
      const head = new DataView(new ArrayBuffer(6+sizes.length*16)), layers = [], view = node('div','icon-sizes');
      head.setUint16(2,1,true); head.setUint16(4,sizes.length,true);
      let offset = head.byteLength;
      try {
        for (const [i,n] of sizes.entries()) {
          const c = canvas(n,n), s = n/(v.fit === 'contain' ? Math.max(img.width,img.height) : Math.min(img.width,img.height));
          c.getContext('2d').drawImage(img,(n-img.width*s)/2,(n-img.height*s)/2,img.width*s,img.height*s);
          const layer = await encode(c,'image/png'), pos = 6+16*i;
          head.setUint8(pos,n%256); head.setUint8(pos+1,n%256);
          head.setUint16(pos+4,1,true); head.setUint16(pos+6,32,true);
          head.setUint32(pos+8,layer.size,true); head.setUint32(pos+12,offset,true);
          layers.push(layer); offset += layer.size;
          if (n <= 128) { const tile = document.createElement('span'); tile.append(c,n+' px'); view.append(tile); }
        }
      } finally { img.close(); }
      return {blob:new Blob([head,...layers],{type:'application/octet-stream'}),name:'favicon.ico',view,
        title:tr('6 个尺寸 · 16 至 256 px','6 sizes · 16 to 256 px'),label:tr('下载 ICO','Download ICO')};
    }
  };

  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  async function gif(total, durationMs, width, height, next) {
    if (width*height*total > 24000000 || Math.max(width,height)>2048)
      fail(tr('总帧像素超过 2400 万或单边超过 2048 像素，请缩小宽度、帧率或时长。','Reduce width, frame rate or duration to fit 24 MP total and 2,048 px per edge.'));
    const writer = window.GifCodec.GIFEncoder(), c = canvas(width,height), x = c.getContext('2d',{willReadFrequently:true});
    for (let i=0; i<total; i++) {
      x.fillStyle = '#fff'; x.fillRect(0,0,width,height);
      await next(x,i);
      const rgba = x.getImageData(0,0,width,height).data;
      const palette = window.GifCodec.quantize(rgba,256,{format:'rgb444'});
      const indexed = window.GifCodec.applyPalette(rgba,palette,'rgb444');
      const tick = n => Math.round(durationMs * n / total / 10);
      writer.writeFrame(indexed,width,height,{palette,delay:10*(tick(i+1)-tick(i)),repeat:0});
      message(tr('正在编码第 '+(i+1)+' / '+total+' 帧','Encoding frame '+(i+1)+' / '+total));
      await wait(0);
    }
    writer.finish();
    const blob = new Blob([writer.bytes()],{type:'image/gif'});
    return {blob,name:'animation.gif',label:tr('下载 GIF','Download GIF'),
      title:width+' × '+height+' · '+total+tr(' 帧',' frames')+' · '+bytes(blob.size)};
  }
  const animation = queue();
  const gifWidth = () => count('gifWidth',['动图宽度（px）','GIF width (px)'],360,64,720);
  specs['image-gif'] = {
    action:['合成动图','Create GIF'],wire:animation.wire,files:animation.files,
    form: () => [chooseSet(),gifWidth(),count('delay',['每帧停留（毫秒）','Frame delay (ms)'],320,40,5000)],
    sample: () => ({files:photos,values:{gifWidth:360,delay:320}}),
    run: async v => {
      const items = animation.get(), width = integer(v.gifWidth,64,720);
      const height = Math.max(1,Math.round(width*items[0].h/items[0].w));
      return gif(items.length,integer(v.delay,40,5000)*items.length,width,height,async (x,i)=>{
        const img = await decode(items[i].f);
        try {
          const s = Math.min(width/img.width,height/img.height);
          x.drawImage(img,(width-img.width*s)/2,(height-img.height*s)/2,img.width*s,img.height*s);
        } finally { img.close(); }
      });
    }
  };

  function mediaEvent(el, name) {
    return new Promise((resolve,reject)=>{
      const done = () => { clearTimeout(timeout); el.removeEventListener(name,ok); el.removeEventListener('error',bad); };
      const ok = () => { done(); resolve(); };
      const bad = () => { done(); reject(new Error(tr('浏览器无法读取这段媒体，请换一个文件或格式。','Cannot read this media. Try a different file or format.'))); };
      const timeout = setTimeout(bad,15000);
      el.addEventListener(name,ok); el.addEventListener('error',bad);
    });
  }
  async function seek(el,time) {
    const t = Math.min(Math.max(0,el.duration-.001),time);
    if (!el.seeking && el.readyState>=2 && Math.abs(el.currentTime-t)<.0001) return;
    const landed = mediaEvent(el,'seeked');
    el.currentTime = t;
    await landed;
    if (el.readyState < 2) await mediaEvent(el,'loadeddata');
  }
  const startField = () => count('start',['开始时间（秒）','Start time (s)'],0,0,36000);
  const endField = () => count('end',['结束时间（秒）','End time (s)'],'',0,36000);
  function media(kind) {
    let player, url, current;
    const audio = kind==='audio', isFrame = kind==='frame';
    function wire() {
      const box = node('div','media-editor'), bar = node('div','edit-bar');
      player = node(audio ? 'audio' : 'video','studio-player');
      Object.assign(player,{controls:true,playsInline:true,preload:'auto',muted:!audio});
      box.hidden = true; box.append(player,bar);
      $('.f-drop').after(box);
      const stamp = (id,label) => action(label,()=>{
        player.pause();
        $('#'+id).value = player.currentTime.toFixed(3);
        reset();
      });
      bar.append(node('span','media-info'),stamp('start',isFrame?tr('选取当前帧','Use current frame'):tr('设为起点','Set start')));
      if (!isFrame) bar.append(stamp('end',tr('设为终点','Set end')));
    }
    async function picked(_,files) {
      player.pause(); current=null;
      if (url) URL.revokeObjectURL(url);
      player.parentElement.hidden = true;
      url = URL.createObjectURL(files[0]);
      const ready = mediaEvent(player,'loadedmetadata');
      player.src = url; await ready;
      if (!Number.isFinite(player.duration)) {
        const found = mediaEvent(player,'seeked');
        player.currentTime = 1e8; await found;
      }
      const duration = player.duration;
      if (!Number.isFinite(duration) || duration <= 0 || duration> (audio?300:36000))
        fail(audio ? tr('请选择 5 分钟内的音视频。','Choose a clip up to five minutes long.') :
          tr('请使用有明确时长、10 小时内的视频。','Choose a video with a known duration up to ten hours.'));
      if (!audio && (!player.videoWidth || !player.videoHeight))
        fail(tr('没有可用的视频画面。','No video track was found.'));
      if (!audio && player.videoWidth*player.videoHeight > 24000000)
        fail(tr('视频每帧最多 2400 万像素。','Video frames must be 24 MP or smaller.'));
      if (player.currentTime > 0) await seek(player,0);
      if (player.readyState < 2) await mediaEvent(player,'loadeddata');
      current = files[0];
      $('#start').value = 0;
      if (!isFrame) $('#end').value = Math.min(duration,audio?300:4).toFixed(3);
      $('.media-info').textContent = (audio ? '' : player.videoWidth+' × '+player.videoHeight+' · ') + duration.toFixed(2)+' s';
      player.parentElement.hidden = false;
    }
    function range(v,state) {
      if (file(state) !== current) fail(tr('请重新选择文件。','Select a readable file.'));
      player.pause();
      const duration = player.duration;
      const start = number(v.start,'开始时间','Start time',0,duration);
      const end = isFrame ? duration : Math.min(duration,number(v.end,'结束时间','End time',0,duration+.001));
      if (end <= start) fail(tr('起点必须早于结束时间。','Start must be before the end.'));
      return {player,start,end};
    }
    return {wire,files:{mb:audio?80:300,picked},range};
  }

  // Generate a tiny local sample. It uses the same decoding path as a dropped file.
  async function demoClip() {
    const type = window.MediaRecorder && ['video/webm;codecs=vp8','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
    if (!type || !HTMLCanvasElement.prototype.captureStream)
      fail(tr('浏览器不能录制样例，可直接选择本机视频。','This browser cannot record a sample. Choose your own clip.'));
    const scene = landscape(480,320), c = canvas(480,270), x = c.getContext('2d');
    x.drawImage(scene,0,0);
    const stream = c.captureStream(20);
    try {
      const rec = new MediaRecorder(stream,{mimeType:type}), parts = [];
      rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      const stopped = mediaEvent(rec,'stop');
      rec.start();
      for (let i=0;i<26;i++) {
        x.drawImage(scene,0,-i*1.8);
        x.fillStyle = '#fff';
        x.beginPath();
        x.moveTo(30+14*i,85); x.lineTo(110+14*i,50); x.lineTo(76+14*i,95); x.lineTo(68+14*i,80); x.fill();
        await wait(50);
      }
      rec.stop(); await stopped;
      return new File(parts,'flight.'+(type.includes('mp4')?'mp4':'webm'),{type:type.split(';')[0]});
    } finally { stream.getTracks().forEach(track=>track.stop()); }
  }
  const clipField = () => drop(['选择视频','Choose a video'],'video/*,.mov,.m4v,.webm',
    ['浏览器能播放的视频，最大 300 MB','A playable video up to 300 MB']);
  const stills = media('frame'), motion = media('gif');
  specs['video-frame'] = {
    action:['导出截图','Save frames'], wire:stills.wire, files:stills.files,
    form: () => [clipField(),startField(),pick('grid',['导出方式','Output'],[['1','原尺寸单帧','One frame at full size'],
      ['2','四格概览','2 × 2 contact sheet'],['3','九格概览','3 × 3 contact sheet'],['4','十六格概览','4 × 4 contact sheet']], '1')],
    sample: () => ({file:demoClip,values:{grid:'2'}}),
    run: async (v,state) => {
      const {player,start,end} = stills.range(v,state), n = Number(v.grid);
      const w = n===1 ? player.videoWidth : Math.min(480,player.videoWidth), h = Math.max(1,Math.round(player.videoHeight*w/player.videoWidth));
      const out = bounds(w*n,h*n), x = out.getContext('2d');
      for (let i=0; i<n*n; i++) {
        await seek(player, start + (end-start)*i/(n*n));
        x.drawImage(player,i%n*w,Math.floor(i/n)*h,w,h);
      }
      return saveImage(out,n===1 ? 'frame':'contact-sheet');
    }
  };
  specs['video-gif'] = {
    action:['转换为 GIF','Convert to GIF'], wire:motion.wire, files:motion.files,
    form: () => [clipField(),startField(),endField(),gifWidth(),count('fps',['每秒帧数','Frames per second'],8,2,15)],
    sample: () => ({file:demoClip,values:{gifWidth:320,fps:8}}),
    run: async (v,state) => {
      const {player,start,end} = motion.range(v,state), span = end-start;
      if (span < .1 || span>8.0001) fail(tr('请截取 0.1 至 8 秒的片段。','Select a clip between 0.1 and 8 seconds.'));
      const w = integer(v.gifWidth,64,720), h = Math.max(1,Math.round(w*player.videoHeight/player.videoWidth));
      const frames = Math.max(2, Math.round(span*integer(v.fps,2,15)));
      return gif(frames,span*1000,w,h,async (x,i)=>{
        await seek(player,start+span*i/frames);
        x.drawImage(player,0,0,w,h);
      });
    }
  };

  function pcm(channels, rate, from, to) {
    const size = (to-from)*channels.length*2, out = new DataView(new ArrayBuffer(44+size));
    const word = (at,value) => Array.from(value).forEach((ch,i)=>out.setUint8(at+i,ch.charCodeAt(0)));
    const u32 = (at,value) => out.setUint32(at,value,true), u16 = (at,value) => out.setUint16(at,value,true);
    word(0,'RIFF'); u32(4,36+size); word(8,'WAVEfmt '); u32(16,16);
    u16(20,1); u16(22,channels.length); u32(24,rate); u32(28,rate*channels.length*2);
    u16(32,channels.length*2); u16(34,16); word(36,'data'); u32(40,size);
    let pos=44;
    for (let i=from;i<to;i++) for (let ch=0;ch<channels.length;ch++) {
      const sample = Math.min(1,Math.max(-1,channels[ch][i]));
      out.setInt16(pos,Math.round(sample*(sample<0?32768:32767)),true);
      pos += 2;
    }
    return new Blob([out],{type:'audio/wav'});
  }
  const sound = media('audio');
  specs['audio-extract'] = {
    action:['提取 WAV','Extract WAV'], wire:sound.wire, files:sound.files,
    form: () => [drop(['选择音频或带声音的视频','Choose audio or a video with sound'],'audio/*,video/*,.m4a,.mp4,.webm',
      ['最长 5 分钟，最大 80 MB','Up to 5 minutes and 80 MB']),startField(),endField(),
      pick('rate',['输出采样率','Sample rate'],[['44100','44.1 kHz','44.1 kHz'],['48000','48 kHz','48 kHz'],['22050','22.05 kHz','22.05 kHz']],'44100')],
    sample: () => ({values:{rate:'44100'},file:async ()=>{
      const samples = Float32Array.from({length:44100*2},(_,i)=>{
        const t=i/44100, n=t%.5;
        return .18*Math.sin(2*Math.PI*[392,493.88,587.33,783.99][Math.floor(t*2)]*n)*Math.sin(2*Math.PI*n);
      });
      return new File([pcm([samples],44100,0,samples.length)],'chime.wav',{type:'audio/wav'});
    }}),
    run: async (v,state) => {
      const {start,end} = sound.range(v,state);
      const ctx = new OfflineAudioContext(2,1,Number(v.rate));
      let audio;
      try { audio = await ctx.decodeAudioData(await file(state).arrayBuffer()); }
      catch { fail(tr('未解码出音轨。请检查视频是否有声音，或尝试 MP3、WAV 文件。','Cannot decode an audio track. Check the clip for sound or try MP3 or WAV.')); }
      if (audio.numberOfChannels>2 || audio.duration>301)
        fail(tr('仅支持 5 分钟内的单声道或立体声。','Only mono or stereo tracks up to five minutes are supported.'));
      const from = Math.round(start*audio.sampleRate), to = Math.min(audio.length, Math.round(end*audio.sampleRate));
      if (to<=from) fail(tr('选择的范围没有可用音频。','No audio in the chosen range.'));
      const channels = Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
      const blob = pcm(channels,audio.sampleRate,from,to);
      const view = Object.assign(node('audio','studio-player'),{controls:true});
      // The workbench owns the result URL and revokes it on input or replacement.
      return {blob,name:'audio.wav',title:((to-from)/audio.sampleRate).toFixed(2)+' s · '+audio.sampleRate+' Hz · '+bytes(blob.size),
        view,label:tr('下载 WAV','Download WAV')};
    }
  };
  return specs;
};
})();
