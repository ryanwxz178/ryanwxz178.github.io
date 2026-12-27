'use strict';
// All text interpolated into the template is defined here. User files only become image sources.
window.TryOnView = ({$, tr:t, canvas, encode}) => {
  const paths = {
    plus:'M12 5v14M5 12h14',
    folder:'M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v1M3 7v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-1.6l2-8.4H7l-2 8.5',
    upload:'M12 16V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    download:'M12 3v13m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
    close:'M6 6l12 12M18 6 6 18',
    compare:'M3 4h7v16H3zM14 4h7v16h-7z',
    slide:'M12 3v18M7 9l-3 3 3 3M17 9l3 3-3 3',
    mirror:'M12 3v18M3 18h5V6zM21 18h-5V6z',
    enlarge:'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
    smaller:'M4 12h16',
    layers:'M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
    spark:'M10 4c-.9 6-2.4 7.6-8 9 5.6 1.2 7.1 3.1 8 9 .9-5.9 2.4-7.8 8-9-5.6-1.4-7.1-3-8-9ZM19 2v6m-3-3h6',
    settings:'M4 7h5m5 0h6M4 17h9m5 0h2M14 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    heart:'M12 20 4 12C-3 4 8 0 12 7c4-7 15-3 8 5Z',
    check:'M4 12l5 5L20 6',
    grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    right:'m9 6 6 6-6 6', left:'m15 6-6 6 6 6',
    edit:'M4 20l4-1L20 7l-4-4L4 15zM13 6l4 4',
    reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
    copy:'M8 8h12v13H8zM4 16V3h12',
    photo:'M3 4h18v16H3zM4 17l5-5 4 4 3-4 5 5M11 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
    hanger:'M9 6a3 3 0 1 1 5 2c-1 .9-2 1-2 3l-9 6a1.4 1.4 0 0 0 .9 2.5H20a1.4 1.4 0 0 0 .9-2.5L12 11',
  };
  const icon = key => `<svg class="fit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  const button = (id, key, label, className = '', onlyIcon = false) =>
    `<button id="fit-${id}" type="button" class="${className}" title="${label}" aria-label="${label}">${key ? icon(key) : ''}${onlyIcon ? '' : `<span>${label}</span>`}</button>`;
  const small = (id, key, label) => button(id, key, label, 'fit-small', true);
  const categories = {tops:t('上装','Tops'), bottoms:t('下装','Bottoms'), 'one-pieces':t('连体装','One-pieces')};
  const types = {'flat-lay':t('平铺图','Flat lay'), model:t('模特图','On model')};
  const group = (id, options, label, active = '') =>
    `<div class="fit-options" id="fit-${id}" role="group" aria-label="${label}">${Object.entries(options).map(([key,value]) =>
      `<button type="button" data-value="${key}" aria-pressed="${active === key}">${value}</button>`).join('')}</div>`;
  const photoLabel = t('人物照','Photo');
  const garmentLabel = t('服装图','Garment');
  const resultLabel = t('试穿','Try-on');
  const before = t('原图','Before');
  const board = t('搭配板','Board');
  const regions = {all:t('全身','Full'),upper:t('上身','Upper'),lower:t('下身','Lower')};
  const inspect = t('同步查看细节','Inspect everyone together');
  const save = $('#save');
  const accept = 'image/jpeg,image/png,image/webp';
  const heading = $('.heading');
  heading.querySelector('.heading-actions').prepend($('.layout > nav'));
  $('#workbench').classList.add('fit');
  $('#inputs').innerHTML = `
    <div class="fit-space">
      <div class="fit-proof">
        <div class="fit-row fit-layout-bar">
          ${group('layout',{batch:t('多套对比','Compare looks'),single:t('单件试穿','Single')},t('试穿方式','Fitting mode'),'batch')}
          <span id="fit-collection-label" role="status"></span>
          ${button('expand','enlarge',t('放大对比','Expand'))}
        </div>
        <div id="fit-collection" aria-label="${t('同屏试穿','Outfit comparison')}">
          <div id="fit-batch" data-region="all"></div>
          <div id="fit-batch-actions" class="fit-actions">
            ${group('crop',regions,inspect,'all')}
            <span id="fit-instruction"></span>
            ${button('draft','folder',t('载入进度','Resume'))}
          </div>
        </div>
        <div class="fit-studio">
          <div class="fit-stage" id="fit-stage">
            <canvas id="fit-image" role="img" width="576" height="864"></canvas>
            <div id="fit-split" hidden>
              <div class="fit-seam"><span>${icon('slide')}</span></div>
              <input id="fit-divider" type="range" value="50" min="0" max="100" aria-label="${t('拖动查看试穿前后','Slide to compare before and after')}">
            </div>
            <div class="fit-caption"><span id="fit-label"></span><span id="fit-after" hidden>${resultLabel}</span></div>
            <div class="fit-float">
              ${small('mirror','mirror',t('镜像查看 (H)','Mirror view (H)'))}
              ${small('enlarge','enlarge',t('放大查看 (Z)','Enlarge (Z)'))}
              ${button('peek','compare',t('查看对比','Compare looks'))}
            </div>
            <div id="fit-progress" role="status" hidden><span></span><strong></strong><time></time></div>
          </div>
          <div class="fit-stage-controls">
            ${small('prev','left',t('上一件','Previous item'))}
            ${group('mode',{original:before, result:resultLabel, split:t('滑动对比','Slider'), board},t('预览方式','Preview'))}
            ${small('next','right',t('下一件','Next item'))}
          </div>
        </div>
        <div class="fit-actions" id="fit-single-actions">
          ${button('pin','compare',t('加入对比','Compare'))}
          ${button('reuse','layers',t('继续搭配','Use as photo'))}
        </div>
      </div>
      <div class="fit-inspector">
        <section id="fit-subject" class="fit-zone" aria-label="${photoLabel}">
          <div class="fit-row"><h2>${t('选择人物','Choose a person')}</h2>
            ${button('person-file','upload',t('上传人物照','Add photo'),'fit-upload')}
            <input id="fit-person" hidden type="file" accept="${accept}" aria-label="${photoLabel}">
          </div>
          <div class="fit-people" id="fit-people"></div>
        </section>
        <section id="fit-closet" class="fit-zone" aria-label="${garmentLabel}">
          <div class="fit-row"><h2>${t('我的衣橱','Wardrobe')} <span id="fit-total"></span></h2>
            ${button('browse','grid',t('查看全部','View all'))}
            ${button('garment-file','plus', t('添加服装','Add garment'),'fit-upload')}
            <input id="fit-garment" hidden type="file" accept="${accept}" aria-label="${garmentLabel}">
          </div>
          <div id="fit-sets" role="group" aria-label="${t('一键换组','Choose a style')}"></div>
          <div class="fit-filters">
            ${group('filter',{all:t('全部','All'),...categories},t('筛选服装','Filter garments'),'all')}
            ${small('liked','heart',t('只看收藏','Show favourites'))}
          </div>
          <div id="fit-items" aria-label="${t('挑选款式','Choose an item')}"></div>
          <div id="fit-bag">
            <div><strong id="fit-size" aria-live="polite"></strong><small id="fit-replace"></small></div>
            <div id="fit-picks"></div>
            ${button('unpick','reset',t('重选','Clear'))}
          </div>
          <div id="fit-detail" hidden>
            <button type="button" id="fit-inspect"><img alt="${t('查看服装细节','Show garment details')}"></button>
            <div><h3>${t('服装配色','Colour palette')}</h3>
              <div id="fit-swatches" class="fit-palette"></div></div>
          </div>
          <div class="fit-selection">${small('heart','heart',t('收藏这件服装','Favourite this garment'))}<strong id="fit-name" aria-live="polite"></strong>
             <span id="fit-type"></span>${small('edit','edit',t('查看或编辑服装','Inspect or edit garment'))}
          </div>
          ${button('review','compare',t('查看待试穿搭配','Review selection'),'fit-upload')}
        </section>
        <div id="fit-submit">
          <div id="fit-info" role="status" hidden></div>
          <p id="fit-consent" hidden></p>
          <div class="fit-row">
            ${button('tune','settings',t('设置','Settings'),'fit-tune')}
            ${button('batch-run','spark',t('一键试穿','Try on'),'primary')}
            ${button('run','spark', t('在线试穿','Try on online'),'primary run')}
            ${button('cancel','close',t('停止等待','Stop waiting'),'ghost')}
          </div>
          <p id="fit-disclosure"></p>
        </div>
      </div>
    </div>
    <section class="fit-tray" id="fit-tray" hidden>
      <div class="fit-row"><h2>${t('穿搭对比','Compare looks')} <span id="fit-count"></span></h2>
        ${button('show-compare','grid',t('同屏查看','View together'),'fit-upload')}
      </div>
      <div id="fit-chosen"></div>
    </section>
    <section class="fit-recent" id="fit-recent" hidden>
      <div class="fit-row"><h2>${t('本页试穿','Recent looks')}</h2><span>${t('仅当前页面','This tab only')}</span></div>
      <div id="fit-history"></div>
    </section>
    <div class="fit-foot"><p>${t('AI 效果仅供搭配参考，不能判断尺码。','AI styling previews cannot predict fit.')}</p>
      ${button('clear','trash',t('清空本页','Clear session'))}
    </div>`;
  // Reuse the workshop download target for keyboard users and the common browser checks.
  $('#fit-batch-actions').append(save);
  $('#fit-batch-run').setAttribute('aria-describedby','fit-consent fit-disclosure');
  save.className = 'fit-download';
  $('#result').remove();
  $('#fit-cancel').hidden = true;
  const dialogs = document.createElement('div');
  dialogs.className = 'fit fit-modals';
  const dialog = (id, title, content) => `<dialog id="fit-${id}" aria-labelledby="fit-${id}-title">
    <div class="fit-row fit-dialog-head"><h2 id="fit-${id}-title">${title}</h2>${small('close-'+id,'close',t('关闭','Close'))}</div>
    ${content}</dialog>`;
  const field = (label,content) => `<div class="fit-field"><strong>${label}</strong>${content}</div>`;
  const dataHint = t('只用获许可的成年人照片。请勿提交私密图片。','Use photos of consenting adults only. Avoid sensitive images.');
  dialogs.innerHTML = [
    dialog('progress-dialog',t('试衣进度','Fitting progress'),`
      <div id="fit-file-strip"></div>
      <strong id="fit-file-status" aria-live="polite"></strong>
      <p id="fit-file-note"></p>
      <p id="fit-file-error" role="alert" hidden></p>
      <input id="fit-progress-input" type="file" hidden accept=".json,application/json" aria-label="${t('试衣进度文件','Progress file')}">
      <div class="fit-buttons" id="fit-file-actions">
        ${button('open-progress','folder',t('打开文件','Open file'),'ghost')}
        ${button('save-progress','download',t('保存进度','Save progress'),'primary')}
      </div>
      <div class="fit-buttons" id="fit-file-confirm" hidden>
        ${button('file-back','',t('返回','Back'),'ghost')}
        ${button('file-apply','check',t('确认载入','Open looks'),'primary')}
      </div>`),
    dialog('catalog',t('全部服装','All garments'),`
      <div id="fit-library"></div>
      <div class="fit-row fit-catalog-foot">
        <div><strong id="fit-library-count" aria-live="polite"></strong><small id="fit-library-slot"></small></div>
        ${button('library-clear','reset',t('重选','Clear'))}
        ${button('library-apply','check',t('选用','Apply'),'primary')}
      </div>`),
    dialog('confirm',t('确认在线试穿','Confirm online try-on'),`
      <div class="fit-pair"></div><p id="fit-details"></p>
      <p>${t('确认后，浏览器会将这两张图片的副本和生成参数发送到 Hugging Face 上的 FASHN 公共服务。服务方可能暂存图片，持有临时链接的人可能查看。','Your browser will send copies of both images and the settings to the public FASHN Space on Hugging Face. The provider may cache images. Anyone with the temporary link may be able to view them.')}</p>
      <p>${dataHint} ${t('共享算力有额度限制，可能需要排队。','Shared GPUs have usage limits and queues.')}</p>
      <div class="fit-buttons">${button('back','',t('返回','Back'),'ghost')}${button('approve','spark',t('确认发送并试穿','Send and try on'),'primary')}</div>`),
    dialog('settings',t('生成设置','Generation settings'),`
      ${field(t('采样步数','Sampling steps'),group('steps',{'20':t('快速 20','Fast 20'),'30':t('均衡 30','Balanced 30'),'50':t('精细 50','Fine 50')},t('步数','Steps'),'30'))}
      ${field(t('换装方式','Clothing mode'),group('free',{off:t('替换原衣','Replace clothing'),on:t('自由生成','Maskless')},t('换装方式','Clothing mode'),'off'))}
      <p>${t('连衣裙推荐替换原衣。若身形变化明显，可试试自由生成。','Replace clothing works well for dresses. Try Maskless if the body shape changes.')}</p>
      <label class="fit-field"><strong>${t('服装引导强度','Garment guidance')} <output id="fit-strength">1.5</output></strong>
        <input type="range" id="fit-guide" min="1" max="3" step="0.1" value="1.5"></label>
      <label class="fit-field"><strong>${t('随机种子','Seed')}</strong>
        <input type="number" id="fit-seed" min="0" max="2147483647" step="1" inputmode="numeric" value="42" required></label>
      <p>${t('改变种子可以再试一种效果。设置仅用于在线生成。','Change the seed for a different result. Settings apply to online generation only.')}</p>
      <div class="fit-buttons">${button('defaults','reset',t('恢复默认','Reset'),'ghost')}${button('apply','',t('完成','Done'),'primary')}</div>`),
    dialog('item',t('服装详情','Garment details'),`
      <img id="fit-product" alt="${garmentLabel}">
      <div id="fit-palette" class="fit-palette"></div>
      <div id="fit-custom">
        ${field(t('服装类别','Category'),group('category',categories,t('服装类别','Category'),'tops'))}
        ${field(t('图片类型','Photo type'),group('kind',types,t('图片类型','Photo type'),'flat-lay'))}
        <p>${t('平铺图适合单件商品。衣服穿在人身上时，请选模特图。','Use Flat lay for product images. Choose On model if a person is wearing the garment.')}</p>
      </div>
      <div class="fit-buttons">${button('remove','trash',t('移除','Remove'),'ghost')}${button('choose','check',t('选用这件','Use garment'),'primary')}</div>`),
    dialog('upload-choice',t('把这张图片用作…','Use this image as…'),`
      <div class="fit-buttons">${button('as-person','photo',photoLabel,'ghost')}${button('as-garment','hanger',garmentLabel,'ghost')}</div>`),
    dialog('reset-dialog',t('清空本页？','Clear this session?'),`
      <p>${t('本页添加的照片、收藏、对比和生成记录都会清除。此操作无法撤回已发送的图片，请先下载想保留的结果。','This removes your photos, favourites, comparisons and history from the page. It cannot retract images already sent. Download anything you want to keep first.')}</p>
      <div class="fit-buttons">${button('keep','',t('取消','Cancel'),'ghost')}${button('discard','trash',t('清空','Clear'),'primary')}</div>`),
    dialog('compare',t('穿搭对比','Compare looks'),`
      <div id="fit-lineup"></div>
      <div class="fit-buttons">
        ${group('region',regions,inspect,'all')}
        ${button('compare-copy','copy',t('复制拼图','Copy sheet'),'ghost')}
        ${button('compare-save','download',t('下载拼图','Save sheet'),'primary')}
      </div>`),
    dialog('lens',t('查看细节','Inspect details'),`
      <div id="fit-zoom"></div><div class="fit-controls">
        ${small('minus','smaller',t('缩小','Zoom out'))}<output id="fit-scale">100%</output>${small('plus','plus',t('放大','Zoom in'))}
        ${button('normal','reset',t('复位','Reset'))}
      </div>`)
  ].join('');
  document.body.append(dialogs);
  dialogs.querySelectorAll('dialog').forEach(d => {
    d.querySelector('.fit-dialog-head button').onclick = () => d.close();
    d.addEventListener('click', e => {
      if (e.target !== d) return;
      const box = d.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) d.close();
    });
  });
  return {icon, categories, types};
};

// The same canvas is used in the fitting room and the zoom dialog. Exports always
// use the source pixels, independently of the current zoom, split or mirror.
window.TryOnPreview = ({$, tr:t, canvas, encode}) => {
  const stage = $('#fit-stage'), display = $('#fit-image'), split = $('#fit-divider'), lens = $('#fit-lens');
  const zoomArea = $('#fit-zoom'), controls = $('.fit-stage-controls');
  let current, zoom = 1, dx = 0, dy = 0, mirrored = false, position = 50;
  const touches = new Map();
  const limit = (n, lo, hi) => Math.max(lo, Math.min(n,hi));

  function paint(ctx, source, left, top, width, height, extend = false) {
    const image = source.img;
    if (!image?.naturalWidth) return;
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    const x = left + (width - w) / 2, y = top + (height - h) / 2;
    // Extend only the plain backdrop of studio examples, never warp a user's photo.
    if (extend && source.sample && x > left) {
      const side = image.naturalWidth * .18;
      const inset = w * .18;
      ctx.drawImage(image, 0, 0, side, image.naturalHeight, left, y, x-left+inset+1, h);
      ctx.drawImage(image, image.naturalWidth-side, 0, side, image.naturalHeight, x+w-inset-1, y, x-left+inset+1, h);
      ctx.drawImage(image, side, 0, image.naturalWidth-2*side, image.naturalHeight, x+inset,y,w-2*inset,h);
      return;
    }
    ctx.drawImage(image, x, y, w, h);
  }

  function render() {
    if (!current) return;
    const {person, item, look, mode} = current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(stage.clientWidth * dpr), h = Math.round(stage.clientHeight * dpr);
    if (!w || !h) return;
    if (display.width !== w || display.height !== h) { display.width = w; display.height = h; }
    const ctx = display.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0,0,w,h);
    ctx.save();
    const draw = fn => {
      ctx.save();
      ctx.translate(w/2 + dx * dpr,h/2 + dy * dpr);
      ctx.scale(mirrored ? -zoom : zoom, zoom);
      ctx.translate(-w/2,-h/2);
      fn();
      ctx.restore();
    };
    if (mode === 'board') {
      draw(() => {
        paint(ctx,person,0,0,w*.61,h);
        ctx.fillStyle='#f8f8f6';
        const side = Math.min(w*.355,h*.68);
        ctx.beginPath();
        ctx.roundRect(w*.8-side/2,h/2-side/2,side,side,Math.min(side/8,24));
        ctx.fill();
        paint(ctx,item,w*.8-side*.46,h/2-side*.46,side*.92,side*.92);
      });
    } else {
      const photo = mode === 'original' ? person : look;
      draw(() => paint(ctx,photo,0,0,w,h,true));
      if (mode === 'split') {
        ctx.beginPath();
        ctx.rect(0,0,w*position/100,h);
        ctx.clip();
        ctx.clearRect(0,0,w,h);
        draw(() => paint(ctx,person,0,0,w,h,true));
      }
    }
    ctx.restore();
  }
  function refresh() {
    position = Number(split.value);
    $('#fit-split').style.setProperty('--split',position+'%');
    split.setAttribute('aria-valuetext', t('原图占 ','Before ') + position + '%');
    render();
  }
  function show(state) {
    const changed = current && (current.person !== state.person || current.item !== state.item || current.look !== state.look);
    current = state;
    const {mode, item, look} = state;
    stage.classList.toggle('fit-studio-photo',!!(mode==='original' ? state.person.sample : look?.sample));
    const after = mode === 'split';
    $('#fit-split').hidden = !after;
    $('#fit-after').hidden = !after;
    $('#fit-label').textContent = mode === 'board' ? t('本机搭配板','Reference board') :
      mode === 'original' || after ? t('原图','Before') : look.sample ?
      (look.fashn ? t('FASHN 样片','FASHN sample') : t('AI 样片','AI sample')) : look.restored ? t('从进度载入','From file') : t('在线生成','Generated');
    $('#fit-after').textContent = look?.sample ? t('样片','Sample') : t('试穿','After');
    display.setAttribute('aria-label',$('#fit-label').textContent + ' · ' + item.name);
    $('#fit-stage').classList.toggle('fit-board', mode === 'board');
    if (after) split.value = '50';
    refresh();
    if (changed && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      display.animate([{opacity:.7},{opacity:1}], {duration:170, easing:'ease-out'});
    }
  }
  split.oninput = refresh;
  // Native range semantics, with edge-to-edge alignment for mouse and touch.
  function slide(e) {
    const box = stage.getBoundingClientRect();
    split.value = Math.round((e.clientX - box.left) / box.width * 100);
    refresh();
  }
  split.onpointerdown = e => {
    split.focus({preventScroll:true});
    split.setPointerCapture(e.pointerId);
    e.preventDefault();
    slide(e);
  };
  split.onpointermove = e => { if (split.hasPointerCapture(e.pointerId)) slide(e); };
  const mirror = $('#fit-mirror');
  mirror.onclick = () => {
    mirrored = !mirrored;
    mirror.setAttribute('aria-pressed',mirrored);
    render();
  };
  function scale(next, x=0, y=0) {
    next = limit(next,1,4);
    dx = x - (x-dx)*next/zoom;
    dy = y - (y-dy)*next/zoom;
    zoom = next;
    const a = (zoom - 1) * stage.clientWidth/2, b = (zoom - 1) * stage.clientHeight/2;
    dx = limit(dx,-a,a);
    dy = limit(dy,-b,b);
    $('#fit-scale').textContent = Math.round(zoom*100) + '%';
    $('#fit-plus').disabled = zoom >= 4;
    $('#fit-minus').disabled = zoom <= 1;
    stage.classList.toggle('fit-pannable',zoom > 1);
    render();
  }
  const toggle = () => scale(zoom === 1 ? 2 : 1);
  $('#fit-plus').onclick = () => scale(zoom+.5);
  $('#fit-minus').onclick = () => scale(zoom-.5);
  $('#fit-normal').onclick = () => scale(1);
  $('#fit-enlarge').onclick = () => {
    zoomArea.append(stage);
    lens.showModal();
    scale(1);
  };
  lens.onclose = () => {
    controls.before(stage);
    touches.clear();
    scale(1);
    $('#fit-enlarge').focus({preventScroll:true});
  };
  let start, moved = false;
  display.addEventListener('pointerdown',e=>{
    if (lens.open) return;
    moved = false;
    start = {x:e.clientX,y:e.clientY};
    display.setPointerCapture(e.pointerId);
  });
  display.addEventListener('pointerup',e=>{
    if (lens.open || !start) return;
    const x = e.clientX-start.x, y = e.clientY-start.y;
    moved = Math.abs(x)+Math.abs(y)>12;
    if (Math.abs(x)>52 && Math.abs(x)>Math.abs(y)*1.5) $(x>0?'#fit-prev':'#fit-next').click();
    start = null;
  });
  display.onpointercancel = () => { start = null; moved = true; };
  display.onclick = () => { if (!lens.open && !moved) $('#fit-enlarge').click(); };
  stage.ondblclick = e => {
    if (e.target.closest('button,input')) return;
    if (lens.open) toggle();
  };
  lens.onkeydown = e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.target === split && e.key.startsWith('Arrow')) return;
    if (e.key === '0') scale(1);
    else if (e.key.toLowerCase() === 'z') toggle();
    else if (e.key.toLowerCase() === 'h') mirror.click();
    else if (e.key === '+' || e.key === '=') scale(zoom+.5);
    else if (e.key === '-') scale(zoom-.5);
    else if (e.key.startsWith('Arrow')) {
      dx += e.key === 'ArrowLeft' ? 36 : e.key === 'ArrowRight' ? -36 : 0;
      dy += e.key === 'ArrowUp' ? 36 : e.key === 'ArrowDown' ? -36 : 0;
      scale(zoom);
    } else return;
    e.preventDefault();
  };
  stage.addEventListener('wheel',e => {
    if (!lens.open) return;
    e.preventDefault();
    const box = stage.getBoundingClientRect();
    scale(zoom * Math.exp(-e.deltaY/500), e.clientX-box.left-box.width/2, e.clientY-box.top-box.height/2);
  },{passive:false});
  stage.onpointerdown = e => {
    if (!lens.open || e.target.closest('button,input')) return;
    touches.set(e.pointerId,e);
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = e => {
    const prev = touches.get(e.pointerId);
    if (!prev) return;
    touches.set(e.pointerId,e);
    const other = [...touches.values()].find(point=>point!==e);
    if (other) {
      const distance = a => Math.hypot(a.clientX-other.clientX,a.clientY-other.clientY);
      scale(zoom * distance(e) / Math.max(1,distance(prev)));
    } else {
      dx += e.clientX - prev.clientX;
      dy += e.clientY - prev.clientY;
      scale(zoom);
    }
  };
  stage.onpointercancel = stage.onlostpointercapture = stage.onpointerup = e => touches.delete(e.pointerId);
  new ResizeObserver(render).observe(stage);

  async function sheet(entries) {
    const out = canvas(24 + 504*entries.length, 824);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,out.width,out.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.textAlign = 'center';
    entries.forEach(({image,label}, i) => {
      const start = 24 + i*504;
      ctx.fillStyle = '#f4f4f2';
      ctx.fillRect(start,24,480,720);
      paint(ctx,image,start,24,480,720);
      ctx.fillStyle = '#283331';
      ctx.font = '500 24px system-ui, sans-serif';
      ctx.fillText(label,start+240,792,470);
    });
    return encode(out,'image/png');
  }

  async function png(look) {
    const out = canvas(look.img.naturalWidth,look.img.naturalHeight);
    out.getContext('2d').drawImage(look.img,0,0);
    return encode(out,'image/png');
  }

  function palette(item) {
    const ctx = canvas(48,48).getContext('2d');
    ctx.drawImage(item.img,0,0,48,48);
    const pixels = ctx.getImageData(0,0,48,48).data;
    const bins = new Map();
    for (let i=0; i<pixels.length; i+=4) {
      const [r,g,b] = pixels.subarray(i,i+3);
      if (Math.min(r,g,b) > 239) continue;
      const key = (r>>5)*64+(g>>5)*8+(b>>5);
      const bin = bins.get(key) || [0,0,0,0];
      bin[0]+=r; bin[1]+=g; bin[2]+=b; bin[3]++;
      bins.set(key,bin);
    }
    const colours = [];
    for (const [r,g,b,n] of [...bins.values()].sort((a,b)=>b[3]-a[3])) {
      const rgb = [r,g,b].map(c=>Math.round(c/n));
      if (colours.every(old=>Math.hypot(...old.map((v,i)=>v-rgb[i]))>36)) colours.push(rgb);
      if (colours.length===4) break;
    }
    if (!colours.length) colours.push([pixels[0],pixels[1],pixels[2]]);
    return colours.map(rgb => '#' + rgb.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase());
  }
  function clear() {
    current = null;
    display.getContext('2d').clearRect(0,0,display.width,display.height);
  }
  return {show, clear, paint, sheet, png, palette, reset:()=>{ if(mirrored) mirror.click(); }};
};
