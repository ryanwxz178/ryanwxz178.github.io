'use strict';
// No requests from the page. The exported launcher is a separate, user-run Python program.
window.VIDEOLINGO = ({$, tr:t, fail, text, busy, reset, zipStore, area, pick, check, read, MB, timing, ms, excerpt, plain}) => {
  const languages = [
    ['zh','简体中文','Chinese (Simplified)'], ['en','英语','English'], ['ja','日语','Japanese'],
    ['es','西班牙语','Spanish'], ['fr','法语','French'], ['de','德语','German'],
    ['it','意大利语','Italian'], ['ru','俄语','Russian']
  ];
  const fileLimit = 3 * MB;
  const button = (label, onclick) => Object.assign(text('button',label), {type:'button', onclick});
  const hint = value => Object.assign(text('p',value),{className:'ai-hint'});
  const runLabel = ['生成本机任务包','Prepare task ZIP'];
  const steps = [
    t('在 VideoLingo 中配置翻译模型和配音服务。语言选择会写入它的 config.yaml。',
      'Configure translation and voice services in VideoLingo. It saves your language choices to config.yaml.'),
    t('在 VideoLingo 目录启动接口，保持窗口打开。','Start the API in the VideoLingo directory and leave it running.'),
    t('解压任务包，在解压目录运行以下命令并选择视频。','Extract the ZIP, run this in the extracted folder and choose a video.'),
    t('在 VideoLingo 的 output 文件夹查看成品。已有结果时请先备份并移走。',
      'Look in the VideoLingo output folder. Move any prior results to a safe place before a new run.')
  ];
  const start = 'uv run start.py --api', launch = 'uv run --no-project run.py';
  const instructions = [steps[0], steps[1], start, steps[2], launch, steps[3]].join('\n\n');

  function task(v) {
    if (v.sourceLanguage === v.targetLanguage) fail(t('请为原声和译文选择不同的语言。','Choose different source and target languages.'));
    const config = {source_language:v.sourceLanguage, target_language:v.targetLanguage, dubbing:v.dubbing};
    const title = ['#sourceLanguage','#targetLanguage'].map(id => $(id).selectedOptions[0].textContent).join(' → ')
      + (v.dubbing ? t(' · 含配音',' · With dubbing') : t(' · 仅字幕',' · Subtitles only'));
    const note = t('仅连接本机 127.0.0.1:8000。VideoLingo 配置的服务可能接收音频或文本并产生费用。请先核对语音和目标语言是否匹配。',
      'The launcher only contacts 127.0.0.1:8000. Your configured providers may receive audio or text and charge for processing. Check that the voice matches the target language.');
    const readme = ['VideoLingo · '+title, note, instructions,
      t('也可以在解压目录指定视频路径，例如','You can also provide a file path in the extracted folder. For example'), launch+' "video.mp4"',
      'output/src_trans.srt', 'output/trans_src.srt', v.dubbing ? 'output/output_dub.mp4' : ''].join('\n\n');
    const files = [['run.py',$('#vlRunner').content.textContent], ['task.json',JSON.stringify(config,null,2)], ['README.txt',readme]];
    const encoder = new TextEncoder();
    const view = text('div','');
    view.className = 'ai-result';
    view.append(hint(note), text('pre',instructions));
    return {blob:zipStore(files.map(([name,source])=>[name, encoder.encode(source)])), name:'videolingo-task.zip',
      title, label:t('下载任务包','Download task ZIP'), view};
  }

  function cues(value, label) {
    const data = value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    if (!data) fail(t('请导入或粘贴'+label+'。','Load or paste '+label+'.'));
    if (data.includes('\0') || new Blob([value]).size > fileLimit) fail(t('请使用 3 MB 以内的 UTF-8 字幕。','Use UTF-8 subtitles up to 3 MB.'));
    return data.split(/\n(?:[ \t]*\n)+/).map((block,i) => {
      const [number,stamp,...lines] = block.split('\n');
      const times = timing.exec(stamp);
      if (!/^\d+$/.test(number) || !times || ms(times[2]) <= ms(times[1]) ||
          !lines.join('').trim() || lines.some(s => timing.test(s))) {
        fail(t(`${label}第 ${i+1} 段格式或时间码有误。`,`Check ${label}, cue ${i+1} and its timestamps.`));
      }
      return {start: times[1], end: times[2], caption: lines.join('\n')};
    });
  }

  // Video is for checking the merged captions only. It never goes into an exported file.
  function preview(state, pairs, result) {
    const box = text('div','');
    box.className = 'vl-preview';
    const input = Object.assign(document.createElement('input'),{type:'file',accept:'video/*',hidden:true});
    const choose = button(t('选择本地视频试播','Preview with a local video'),()=>input.click());
    choose.className = 'ghost';
    const note = hint(t('可选，视频只在此页播放。','Optional. Video stays in this tab.'));
    const player = text('div','');
    const actions = text('div','');
    actions.className = 'ai-actions';
    actions.append(choose,note);
    box.append(actions,input,player,excerpt(result));
    let url;
    function release() {
      player.querySelector('video')?.pause();
      player.replaceChildren();
      if (url) URL.revokeObjectURL(url);
      url = null;
    }
    state.disposePreview = release;
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return;
      input.value = '';
      release();
      const video = Object.assign(document.createElement('video'),{controls:true, playsInline:true, preload:'metadata'});
      video.onerror = () => {
        if (!player.contains(video)) return;
        release();
        note.textContent = t('无法播放，请换用浏览器支持的 MP4 或 WebM。','Cannot play this video. Try a supported MP4 or WebM.');
      };
      url = URL.createObjectURL(file);
      video.src = url;
      player.append(video);
      note.textContent = file.name;
      const track = video.addTextTrack('subtitles',t('双语字幕','Bilingual subtitles'));
      for (const pair of pairs) track.addCue(new VTTCue(ms(pair.start)/1000,ms(pair.end)/1000,escapeVtt(pair.caption)));
      track.mode = 'showing';
    };
    if (!window.VTTCue) actions.hidden = true;
    return box;
  }
  function escapeVtt(value) {
    return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  }
  function merge(v, state) {
    const source = cues(v.original,t('原文字幕','source subtitles'));
    const translations = cues(v.translation,t('译文字幕','translated subtitles'));
    if (source.length !== translations.length) {
      fail(t(`原文 ${source.length} 段，译文 ${translations.length} 段。请检查缺失或多出的字幕。`,
        `Found ${source.length} source and ${translations.length} translated cues. Check for extra or missing cues.`));
    }
    const pairs = source.map(({start,end,caption},i) => {
      const other = translations[i];
      if (ms(start) !== ms(other.start) || ms(end) !== ms(other.end)) {
        fail(t(`第 ${i+1} 段时间码不一致，请先校时。`,`Timestamps differ at cue ${i+1}. Sync the tracks first.`));
      }
      const lines = [caption,other.caption];
      return {start,end,caption:(v.order === 'translation' ? lines.reverse() : lines).join('\n')};
    });
    const vtt = v.format === 'vtt';
    const result = (vtt ? 'WEBVTT\n\n' : '') + pairs.map(({start,end,caption},i) => {
      const stamp = start+' --> '+end;
      return vtt ? stamp.replaceAll(',','.')+'\n'+escapeVtt(caption) : (i+1)+'\n'+stamp+'\n'+caption;
    }).join('\n\n') + '\n';
    return {blob:vtt ? new Blob([result],{type:'text/vtt;charset=utf-8'}) : plain(result), name:'bilingual.'+v.format,
      title:t(`已合并 ${pairs.length} 段双语字幕`,`${pairs.length} bilingual cues`),
      label:t('下载 ','Download ')+v.format.toUpperCase(), view:preview(state,pairs,result)};
  }

  function addImport(id) {
    const field = $('#'+id);
    field.placeholder = t('粘贴 SRT 或导入文件','Paste SRT or load a file');
    const input = Object.assign(document.createElement('input'),{type:'file',accept:'.srt',hidden:true});
    const open = button(t('导入 SRT','Load SRT'),()=>input.click());
    open.className = 'linkish';
    open.setAttribute('aria-label',field.labels[0].textContent+' · '+open.textContent);
    const row = text('div','');
    row.className = 'vl-file';
    field.before(row);
    row.append(field.labels[0], open, input);
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return;
      input.value = '';
      busy(async () => {
        if (!file.size || file.size > fileLimit) fail(t('每份字幕需非空且不超过 3 MB。','Choose a nonempty SRT up to 3 MB.'));
        const value = await read(file);
        if (value.includes('\0')) fail(t('请使用 UTF-8 字幕。','Use UTF-8 subtitles.'));
        field.value = value;
      });
    };
  }

  let merging = false;
  function show(mergeMode) {
    if (merging !== mergeMode) reset();
    merging = mergeMode;
    $('#vlLocal').setAttribute('aria-pressed', !merging);
    $('#vlMerge').setAttribute('aria-pressed', merging);
    for (const element of document.querySelectorAll('#inputs .field')) {
      element.hidden = element.classList.contains('vl-merge') !== merging;
    }
    $('#vlNote').textContent = merging ?
      t('导入两份时间码一致的 UTF-8 字幕，每份最多 3 MB。也可以粘贴后编辑。','Use two UTF-8 tracks with matching times, up to 3 MB each. Paste or edit them below.') :
      t('需先安装 VideoLingo 并配置模型和语音服务。在电脑上运行任务包后选择视频。',
        'Install VideoLingo and configure translation and voice services first. Run the downloaded task to choose a video on your computer.');
    $('.run').textContent = merging ? t('合并并预览','Merge and preview') : t(...runLabel);
  }
  return {videolingo:{
    action:runLabel,
    form:()=>[
      pick('sourceLanguage',['原声语言','Source language'],[['auto','自动识别','Detect automatically'],...languages],'auto'),
      pick('targetLanguage',['目标语言','Target language'],languages,t('zh','en')),
      check('dubbing',['同时生成 AI 配音视频','Also generate an AI-dubbed video'],true),
      area('original',['原文字幕','Source SRT'],'',6), area('translation',['译文字幕','Translation SRT'],'',6),
      pick('order',['字幕顺序','Line order'],[['source','原文在上','Original first'],['translation','译文在上','Translation first']],'source'),
      pick('format',['导出格式','Output format'],[['srt','SRT','SRT'],['vtt','WebVTT','WebVTT']],'srt')
    ],
    wire() {
      const switches = text('div','');
      switches.className = 'vl-modes';
      switches.setAttribute('role','group');
      switches.setAttribute('aria-label',t('处理方式','Workflow'));
      const local = button(t('本机翻译与配音','Local translation'),()=>show(false));
      const pair = button(t('合并双语字幕','Merge subtitles'),()=>show(true));
      local.id='vlLocal';
      pair.id='vlMerge';
      switches.append(local,pair);
      $('#inputs').prepend(switches, Object.assign(hint(''),{id:'vlNote'}));
      for (const id of ['original','translation','format','order']) $('#'+id).closest('.field').classList.add('vl-merge');
      addImport('original');
      addImport('translation');
      show(false);
    },
    sample() {
      show(true);
      $('#vlMerge').focus({preventScroll:true});
      $('#inputs').scrollIntoView({block:'start'});
      const track = (first,second) => '1\n00:00:00,000 --> 00:00:02,800\n'+first+'\n\n2\n00:00:03,000 --> 00:00:05,500\n'+second+'\n';
      return {values:{order:'source',format:'srt',
        original:track('We made the last ferry.','Look at that sunset!'),
        translation:track(t('我们赶上了末班船。','Llegamos al último ferry.'),t('快看那片晚霞！','¡Mira ese atardecer!'))}};
    },
    run:(values,state)=>merging ? merge(values,state) : task(values)
  }};
};
