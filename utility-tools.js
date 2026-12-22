(() => {
'use strict';

window.UTILITYKIT = ({$, tr, fail, canvas, encode, text, table, limit, area, line, pick, check, drop, plain,
                       excerpt, decode, readRows, needFiles, bytes}) => {
  const specs = {};
  const empty = () => fail(tr('请先输入内容，或点击「试用样例」。', 'Enter some text or try the example.'));
  const download = (value, name, title, preview) => {
    const view = document.createElement('div');
    const copy = Object.assign(document.createElement('button'), {type: 'button', className: 'compact-action',
      textContent: tr('复制结果', 'Copy result')});
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value);
        copy.textContent = tr('已复制', 'Copied');
      } catch {
        copy.textContent = tr('无法复制，请下载文件', 'Copy unavailable. Download the file.');
      }
    };
    view.append(copy, excerpt(value));
    if (preview) view.append(preview);
    return {blob: plain(value), name, title, label: tr('下载文件', 'Download file'), view};
  };
  const demo = tr('小件工坊 · 借阅台 08', 'Little Workshop · Desk 08');
  function qrImage(value, size, ecc) {
    if (!value.trim()) empty();
    if (new TextEncoder().encode(value).length > 2000)
      fail(tr('内容超过 2000 字节，请缩短后再试。', 'Shorten the text to at most 2,000 bytes.'));
    let cells;
    try { cells = window.QRCodec.encode(value, ecc); }
    catch { fail(tr('当前纠错等级无法容纳这些内容，请缩短文字或降低纠错等级。', 'Shorten the text or choose a lower correction level.')); }
    const step = Math.floor(size / cells.length), start = Math.floor((size - step * cells.length) / 2);
    if (step < 3) fail(tr('二维码太密，请选择更大的尺寸。', 'Choose a larger size for this much data.'));
    const out = canvas(size, size), x = out.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, size, size);
    x.fillStyle = '#000';
    cells.forEach((row, y) => row.forEach((on, col) => {
      if (on) x.fillRect(start + col * step, start + y * step, step, step);
    }));
    return out;
  }
  specs['qr-generate'] = {
    action: ['生成二维码', 'Create QR code'],
    form: () => [area('content', ['链接或文字', 'Link or text'], '', 4, false),
      pick('size', ['图片边长', 'Image size'], [384, 768, 1536].map(n => [String(n), n + ' px', n + ' px']), '768'),
      pick('ecc', ['纠错等级', 'Error correction'], [['low', 'L · 容量优先', 'L · More data'], ['medium', 'M · 日常使用', 'M · Everyday use'],
        ['quartile', 'Q · 适合打印', 'Q · Print'], ['high', 'H · 高纠错', 'H · High redundancy']], 'medium')],
    sample: () => ({values: {content: demo, size: '768', ecc: 'medium'}}),
    run: async v => {
      const out = qrImage(v.content, Number(v.size), v.ecc);
      const blob = await encode(out, 'image/png');
      return {blob, name: 'qr.png', title: out.width + ' × ' + out.height + ' · PNG · ' + bytes(blob.size),
        label: tr('下载二维码', 'Download PNG')};
    }
  };
  specs['qr-read'] = {
    action: ['识别二维码', 'Read QR code'],
    form: () => [drop(['选择二维码截图', 'Choose an image with a QR code'], 'image/png,image/jpeg,image/webp',
      ['JPG、PNG 或 WebP，最大 16 MB', 'JPG, PNG or WebP up to 16 MB'])],
    files: {mb: 16, thumb: true},
    sample: () => ({file: async () => new File([await encode(qrImage(demo, 384, 'medium'), 'image/png')], 'desk-08.png', {type: 'image/png'})}),
    run: async (_, state) => {
      const image = await decode(needFiles(state.files[0])[0]);
      try {
        const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
        const out = canvas(image.width * scale, image.height * scale), x = out.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, out.width, out.height);
        x.drawImage(image, 0, 0, out.width, out.height);
        const frame = x.getImageData(0, 0, out.width, out.height);
        let value;
        for (let pass = 0; pass < 2; pass++) {
          if (pass) for (let i = 0; i < frame.data.length; i++) if (i % 4 !== 3) frame.data[i] = 255 - frame.data[i];
          try { value = window.QRCodec.decode(frame); break; } catch { /* Try reversed contrast once. */ }
        }
        if (!value) fail(tr('没找到可读的二维码。请裁到只剩一个完整的码，并保留白边。', 'No readable QR code. Crop to one full code and keep the quiet border.'));
        return download(value, 'qr-text.txt', tr('已识别 · 链接不会自动打开', 'Decoded · Links stay closed'));
      } finally { image.close(); }
    }
  };

  specs['list-clean'] = {
    action: ['整理列表', 'Clean list'],
    form: () => [area('source', ['列表，每行一项', 'List, one item per line'], '', 9, false),
      pick('order', ['输出顺序', 'Order'], [['keep', '保留原顺序', 'Original order'], ['asc', '自然升序', 'Natural ascending'],
        ['desc', '自然降序', 'Natural descending']], 'keep'),
      pick('mode', ['保留内容', 'Keep'], [['unique', '每项保留一次', 'One of each item'], ['repeats', '只列出重复项', 'Repeated items only'],
        ['singles', '只保留未重复的项', 'Items occurring once']], 'unique'),
      check('trim', ['去掉首尾空格', 'Trim surrounding spaces'], true),
      check('fold', ['忽略大小写', 'Ignore case'])],
    sample: () => ({values: {source: 'A-10\nA-2\n A-2 \nB-7\na-10\n\n', fold: true, trim: true, mode: 'unique', order: 'asc'}}),
    run: v => {
      limit(v.source, 1000000);
      const seen = new Map();
      let total = 0;
      for (const raw of v.source.split(/\r\n?|\n/)) {
        if (!raw.trim()) continue;
        const name = v.trim ? raw.trim() : raw, key = v.fold ? name.toLowerCase() : name;
        if (!seen.has(key)) seen.set(key, {name, n: 0});
        seen.get(key).n++;
        if (++total > 100000) fail(tr('列表超过 10 万行，请分批处理。', 'Split this list into batches of at most 100,000 lines.'));
      }
      if (!total) empty();
      const values = [...seen.values()].filter(o => v.mode === 'unique' || (v.mode === 'singles' ? o.n === 1 : o.n > 1)).map(o => o.name);
      if (!values.length) fail(tr('没有符合当前条件的行，请切换保留方式。', 'No matching lines. Try another option under Keep.'));
      if (v.order !== 'keep') {
        const compare = new Intl.Collator(tr('zh-CN', 'en'), {numeric: true}).compare;
        values.sort((a, b) => v.order === 'asc' ? compare(a, b) : compare(b, a));
      }
      return download(values.join('\n'), 'list.txt', tr('输入 ' + total + ' 行 · 输出 ' + values.length + ' 行',
        total + ' lines in · ' + values.length + ' out'));
    }
  };

  specs['table-markdown'] = {
    action: ['生成 Markdown 表格', 'Build Markdown table'],
    form: () => [area('source', ['粘贴表格或 CSV', 'Paste spreadsheet cells or CSV']),
      pick('delimiter', ['分隔符', 'Delimiter'], [['tab', '制表符（Excel）', 'Tabs (spreadsheet)'], ['comma', '逗号', 'Comma'], ['semi', '分号', 'Semicolon']], 'tab'),
      pick('align', ['列对齐', 'Alignment'], [['---', '默认', 'Default'], [':---', '居左', 'Left'], [':---:', '居中', 'Centre'], ['---:', '居右', 'Right']], '---'),
      check('headers', ['首行作为表头', 'Use first row as headers'], true)],
    sample: () => ({values: {source: tr('品名\t数量\n帆布袋\t12\n贴纸 | 蓝\t8', 'Item\tCount\nTote bag\t12\nSticker | Blue\t8'),
      delimiter: 'tab', align: '---', headers: true}}),
    run: v => {
      if (!v.source.trim()) empty();
      limit(v.source, 500000);
      const rows = readRows(v.source.replace(/^\uFEFF/, ''), {tab: '\t', comma: ',', semi: ';'}[v.delimiter]);
      const n = rows[0].length;
      if (rows.length > 5000 || n > 100 || rows.length * n > 100000)
        fail(tr('请限制在 5000 行、100 列和 10 万个单元格以内。', 'Use at most 5,000 rows, 100 columns and 100,000 cells.'));
      const bad = rows.findIndex(r => r.length !== n);
      if (bad !== -1) fail(tr('第 ' + (bad + 1) + ' 行列数不一致，请核对分隔符和引号。',
        'Row ' + (bad + 1) + ' has a different number of cells. Check separators and quotes.'));
      const headers = v.headers ? rows.shift() : Array.from({length:n}, (_, i) => tr('列 ', 'Column ') + (i + 1));
      const cell = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/([\\|\x60*_[\]~])/g, '\\$1').replace(/\r\n?|\n/g, '<br>');
      const line = r => '| ' + r.map(cell).join(' | ') + ' |';
      const output = [line(headers), line(Array(n).fill(v.align)), ...rows.map(line)].join('\n');
      return download(output, 'table.md', tr(rows.length + ' 行数据 · ' + n + ' 列', rows.length + ' data rows · ' + n + ' columns'),
        table(headers.slice(0, 10), rows.slice(0, 8).map(r => r.slice(0, 10))));
    }
  };

  const DAY = 86400000;
  const asDay = date => date.toISOString().slice(0, 10);
  const today = new Date();
  const dayZero = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  specs['date-calc'] = {
    action: ['计算日期', 'Calculate dates'],
    form: () => [line('startDate', ['开始日期', 'Start date'], asDay(new Date(dayZero))),
      line('endDate', ['结束日期', 'End date'], asDay(new Date(dayZero + DAY * 30))),
      check('inclusive', ['计入结束当天', 'Include the end date'])],
    wire: () => {
      for (const input of [$('#startDate'), $('#endDate')]) Object.assign(input, {type: 'date', min: '0001-01-01', max: '9999-12-31'});
    },
    sample: () => ({values: {startDate: '2024-02-28', endDate: '2024-03-04', inclusive: false}}),
    run: v => {
      const start = Date.parse(v.startDate), end = Date.parse(v.endDate);
      if (![start, end].every(Number.isFinite) || end < start)
        fail(tr('请选择完整的日期，结束日期不能早于开始日期。', 'Choose both dates with the end on or after the start.'));
      const span = (end - start) / DAY + Number(v.inclusive);
      const weeks = Math.floor(span / 7), rem = span % 7;
      let weekdays = weeks * 5;
      for (let i = 0; i < rem; i++) if ((new Date(start).getUTCDay() + i + 6) % 7 < 5) weekdays++;
      const rows = [[tr('开始日期', 'Start date'), v.startDate], [tr('结束日期', 'End date'), v.endDate],
        [tr('计入结束日', 'Include end'), v.inclusive ? tr('是', 'Yes') : tr('否', 'No')],
        [tr('总天数', 'Total days'), span], [tr('完整周和余天', 'Full weeks and days'), tr(weeks + ' 周 ' + rem + ' 天', weeks + ' weeks ' + rem + ' days')],
        [tr('周一至周五', 'Monday to Friday'), weekdays], [tr('周末', 'Weekend days'), span - weekdays]];
      return {blob: plain(rows.map(r => r.join('\t')).join('\n')), name:'days.txt', title: tr('共 ' + span + ' 天', span + ' days'),
        label: tr('下载明细', 'Download details'), view: table([tr('统计项','Item'), tr('结果','Result')],rows)};
    }
  };
  return specs;
};
})();
