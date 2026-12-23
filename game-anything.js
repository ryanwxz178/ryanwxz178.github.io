// Original learning games. Keep the player self-contained for the single-file export.
window.AIKIT = ({$, tr: t, fail, reset, zipStore, text}) => {
  function playGame(root, {mode, hard, title, lang, pairs}) {
    const tr = (zh, en) => lang === 'en' ? en : zh;
    const get = selector => root.querySelector(selector);
    const art = (content, box = '0 0 48 48') =>
      `<svg viewBox="${box}" aria-hidden="true" focusable="false">${content}</svg>`;
    const restart = art('<path d="M5 10a8 8 0 1 1 .5 6M5 4v6h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>','0 0 24 24');
    // The stars use a fixed pattern so that moving never shifts the scenery.
    const stars = Array.from({length: 94}, (_, i) =>
      `<circle cx="${(i*179+17)%480}" cy="${(i*i*7+13*i+23)%363}" r="${i%4 ? .75 : 1.35}" opacity="${.35+i%6/10}"/>`).join('');
    const sky = art(`<defs>
      <linearGradient id="gaMoon" x2="0.4" y2="1"><stop stop-color="#ffe7a7"/><stop offset=".52" stop-color="#ff9768"/><stop offset="1" stop-color="#bb538e"/></linearGradient>
      <linearGradient id="gaRidge" x2="0" y2="1"><stop stop-color="#6162b6"/><stop offset="1" stop-color="#242857"/></linearGradient>
      </defs><g fill="#fff">${stars}
      <path d="M52 80l2 8 8 2-8 2-2 8-2-8-8-2 8-2zM317 20l1 5 5 1-5 1-1 5-1-5-5-1 5-1zM450 200l1 6 6 1-6 1-1 6-1-6-6-1 6-1z"/></g>
      <g class="ga-planet" transform="translate(346,59) rotate(-23) scale(.84)">
      <ellipse rx="64" ry="11" fill="none" stroke="#eca8ae" stroke-width="6"/>
      <circle r="38" fill="url(#gaMoon)"/>
      <path d="M-36-12Q0-6 36-12M-38-4Q0 2 38-4M-27 24Q0 29 27 24" stroke="#ffdfbe" stroke-width="4" opacity=".42" fill="none"/>
      <path d="M-64 0a64 11 0 0 0 128 0" fill="none" stroke="#ffe0bb" stroke-width="5"/>
      </g>
      <path fill="url(#gaRidge)" d="M0 248l30 15 27-6 140 58 100-9 92-34 31 3 60-37v162H0z"/>
      <path fill="#343875" d="M0 270l32 6 18 18 83 10 37 19 55 10 160-33 30-22 19 4 46-15v133H0z"/>
      <path fill="#151d42" d="M0 293l18 9 43 5 66 34 168-4 105-18 46-29 34 4v106H0z"/>`, '0 0 480 400');
    root.innerHTML = `<div class="ga-sky">${sky}</div>
      <div class="ga-top"><strong class="ga-name"></strong>
        <button type="button" class="ga-restart" data-ga-ui="restart" title="${tr('重新开始','Restart')}" aria-label="${tr('重新开始','Restart')}">${restart}</button>
      </div>
      <div class="ga-stat"></div><div class="ga-stage"></div>
      <div class="ga-bottom"><p class="ga-msg" role="status"></p><div class="ga-pad"></div></div>`;
    get('.ga-name').textContent = title;
    if (root.classList.contains('ga-full')) {
      const skyView = get('.ga-sky svg');
      skyView.setAttribute('preserveAspectRatio','xMidYMid slice');
      const orbit = skyView.cloneNode(false);
      orbit.setAttribute('viewBox','-70 -60 140 120');
      orbit.setAttribute('preserveAspectRatio','xMidYMid meet');
      const planet = get('.ga-planet');
      planet.setAttribute('transform','rotate(-23)');
      orbit.append(planet);
      get('.ga-sky').append(orbit);
    }
    const stat = get('.ga-stat'), stage = get('.ga-stage'), pad = get('.ga-pad');
    const hint = value => get('.ga-msg').textContent = value;
    const button = (parent, label, action) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = label;
      if (typeof action === 'string') {
        el.dataset.gaAction = action;
        el.onclick = () => step(action);
      } else el.onclick = action;
      parent.append(el);
      return el;
    };

    // Real clicks, keyboard events and the Game-Anything v1 API share these transitions.
    let state, initial, choices, apply, draw, progress, phase;
    const snapshot = () => structuredClone(state);
    const again = () => {
      reset(state.seed + 1);
      get('.ga-restart').focus({preventScroll:true});
    };
    const retry = button(get('.ga-bottom'), tr('再玩一次','Play again'), again);
    retry.className = 'ga-again';
    get('.ga-restart').onclick = again;
    function render() {
      const ended = state.status !== 'playing', won = state.status === 'won';
      if (ended) root.dataset.outcome = won ? 'win' : 'loss';
      else root.removeAttribute('data-outcome');
      pad.hidden = ended;
      retry.hidden = !ended;
      draw();
      if (ended) hint(won ? tr('挑战成功！','Challenge complete!') : state.message);
      else if (state.waiting) hint(tr('稍作停留 · 回合 ','Waited · Turn ') + state.turn);
    }
    function reset(seed = 1) {
      state = {seed:seed >>> 0, turn:0, status:'playing', waiting:false, message:'', ...initial(seed)};
      render();
    }
    function legalActions() {
      if (state.status !== 'playing') return [];
      return [...choices(), {id:'wait', idle:true, label:tr('等待','Wait'), input:{kind:'key', key:'.'}}];
    }
    function step(action) {
      const id = typeof action === 'string' ? action : action?.id;
      if (!legalActions().some(a => a.id === id)) return;
      state.turn++;
      state.waiting = id === 'wait';
      if (!state.waiting) apply(id);
      render();
    }
    function lose(message) {
      state.status = 'lost';
      state.message = message;
    }
    root.onkeydown = event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '.') step('wait');
      if (mode === 'star-route' && event.key === 'Backspace') {
        event.preventDefault();
        step('undo');
      }
      if (mode === 'star-route' && ['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(event.key)) {
        event.preventDefault();
        get(`[data-arrow="${event.key.slice(5)}"]`)?.click();
      }
    };

    if (mode === 'star-route') {
      const rock = art('<path fill="#aaa4c7" d="m6 13 12-9 15 1 10 14-3 17-13 8-17-6-7-11z"/><path fill="#6f709d" d="m3 27 13 3 10-5 8-19 9 13-3 17-13 8-17-6z"/><path fill="#4b4d77" d="m12 17 5-6 7 2 1 7-5 4-7-1zm18 12 4-5 4 4-3 6-5-1zm-14 6 4-3 4 6-6-1z"/>');
      const star = art('<path d="m24 3 6 13 14 2-10 11 2 15-12-7-13 7 3-15L4 18l14-2Z" fill="#ffbf36" stroke="#ffe790" stroke-width="2.5" stroke-linejoin="round"/><path d="m24 5 1 19-19-5 13-2Z" fill="#fff6b2"/>');
      const gate = art('<ellipse cx="24" cy="24" rx="15.5" ry="20.5" fill="#0e4668" stroke="#72ffe5" stroke-width="4"/><path d="M24 10q-17 15 0 28-5-7 1-11T24 10" fill="#4aebd1"/><path d="M23 4Q41 7 40 25" fill="none" stroke="white" stroke-width="3"/>');
      const ship = art('<path d="M17 18 9 27 8 39l10-4h12l10 4-1-12-8-9" fill="#ff714a"/><path d="M18 33Q11 15 24 2q13 13 6 31Z" fill="#fffae9"/><path d="M17 13q2-7 7-11 5 4 7 11" fill="#ff7b46"/><circle cx="24" cy="21" r="5" fill="#143960" stroke="#9aeafd" stroke-width="2"/><path d="M20 35q-1 7 4 12 5-5 4-12" fill="#ff952e"/><path d="M22 35l2 7 2-7" fill="#fff59e"/>');
      const rocks = hard ? [2,6,10,14,19,22] : [4,7,9,12,17,20];
      const goals = hard ? [0,9,20] : [8,16];
      const fuel = hard ? 18 : 14;
      const directions = [
        ['Left',-1,'←','左'], ['Up',-6,'↑','上'], ['Down',6,'↓','下'], ['Right',1,'→','右']
      ];
      const guide = tr('用方向键收集星星，再进入绿色传送门。','Use the arrows to collect stars, then enter the green portal.');
      stage.classList.add('ga-map');
      const grid = document.createElement('div');
      grid.className = 'ga-grid';
      stage.append(grid);
      const cells = Array.from({length:24}, (_, i) => {
        const tile = button(grid, '', () => move(i - state.path.at(-1)));
        tile.tabIndex = -1;
        return tile;
      });
      const undo = button(pad, '↶', 'undo');
      undo.setAttribute('aria-keyshortcuts','Backspace');
      undo.title = tr('撤销','Undo');
      undo.setAttribute('aria-label', undo.title);
      for (const [name, delta, arrow, zh] of directions) {
        const key = button(pad, arrow, () => move(delta));
        key.setAttribute('aria-label',tr(zh,name));
        key.setAttribute('aria-keyshortcuts','Arrow'+name);
        key.dataset.arrow = name;
        key.dataset.gaAction = 'move-'+name;
      }
      function collision(delta) {
        const here = state.path.at(-1), dest = here + delta;
        if (!directions.some(d => d[1] === delta) || dest < 0 || dest > 23 || Math.abs(dest % 6 - here % 6) > 1)
          return tr('每步只能向相邻格移动。','Move one square at a time.');
        if (rocks.includes(dest)) return tr('前方有陨石，换个方向。','Rock ahead. Try another direction.');
      }
      function move(delta) {
        if (state.status !== 'playing') return;
        const warning = collision(delta);
        if (warning) return hint(warning);
        step('move-'+directions.find(d => d[1] === delta)[0]);
      }
      initial = () => ({path:[18], rocks, goals, fuel});
      const remaining = () => goals.filter(g => !state.path.includes(g));
      choices = () => {
        const actions = directions.filter(d => !collision(d[1])).map(([name,,,zh]) =>
          ({id:'move-'+name, label:tr(zh,name), type:'move'}));
        if (state.path.length > 1) actions.push({id:'undo', label:undo.title});
        return actions;
      };
      apply = id => {
        const {path} = state;
        if (id === 'undo') path.pop();
        else path.push(path.at(-1) + directions.find(d => 'move-'+d[0] === id)[1]);
        if (path.at(-1) === 5 && !remaining().length) state.status = 'won';
        else if (path.length > fuel) lose(tr('燃料耗尽，试试更短的路线。','Out of fuel. Try a shorter route.'));
      };
      progress = () => (goals.length - remaining().length) / (goals.length + 1);
      phase = () => !remaining().length ? 2 : remaining().length < goals.length ? 1 : 0;
      draw = () => {
        const {path} = state, here = path.at(-1), left = fuel + 1 - path.length;
        const needed = remaining();
        const direction = directions.find(d => d[1] === here - path.at(-2))?.[0] || 'Right';
        stat.textContent = `${tr('燃料','Fuel')} ${left}　 ★ ${goals.length - needed.length} / ${goals.length}`;
        undo.disabled = path.length === 1;
        cells.forEach((cell, i) => {
          const [icon, label, cls] = i === here ? [ship, tr('飞船','Ship'), 'ga-ship ga-' + direction] :
            i === 5 ? [gate,tr('传送门','Portal'),'ga-gate'] :
            rocks.includes(i) ? [rock,tr('陨石','Rock'),'ga-rock'] :
            needed.includes(i) ? [star,tr('星星','Star'),'ga-star'] : ['',tr('空','Empty'),path.includes(i) ? 'ga-visited' : ''];
          cell.toggleAttribute('data-reachable', !collision(i - here));
          if (cell.className === cls && cell.hasAttribute('aria-label')) return;
          cell.className = cls;
          cell.innerHTML = icon;
          cell.setAttribute('aria-label', `${Math.floor(i/6)+1}, ${i%6+1} · ${label}`);
        });
        hint(!needed.length ? tr('星星集齐了，前往右上角！','All stars found. Head to the top right!') :
          here === 5 ? tr('先收集所有星星。','Collect all the stars first.') : guide);
      };
    } else if (mode === 'binary-signal') {
      const targets = hard ? [23, 42, 53] : [5, 10, 13];
      const bits = hard ? [32,16,8,4,2,1] : [8,4,2,1];
      stage.classList.add('ga-binary');
      const counter = document.createElement('strong'), switches = document.createElement('div');
      stage.append(counter, switches);
      const keys = bits.map(bit => button(switches, bit, 'bit-'+bit));
      initial = () => ({sum:0, round:0, targets, moves:hard ? 16 : 24});
      choices = () => bits.map(n => ({id:'bit-'+n, type:'toggle', label:String(n)}));
      apply = id => {
        state.sum ^= Number(id.slice(4));
        state.moves--;
        if (state.sum === targets[state.round]) {
          state.round++;
          if (state.round === targets.length) { state.status = 'won'; return; }
          state.sum = 0;
        }
        if (!state.moves) lose(tr('步数用完了，从最高位开始试试。','Out of moves. Try the highest bit first.'));
      };
      progress = () => state.round / targets.length;
      phase = () => Math.min(2,state.round);
      draw = () => {
        const {sum, moves} = state;
        stat.textContent = `${tr('信号','Signal')} ${phase()+1} / 3　${tr('剩余步数','Moves')} ${moves}`;
        counter.textContent = `${sum} / ${targets[phase()]}`;
        keys.forEach((key, i) => key.setAttribute('aria-pressed', !!(sum & bits[i])));
        pad.textContent = sum.toString(2).padStart(bits.length, '0');
        hint(state.round && !sum ? tr('信号匹配！试试下一个。','Signal matched! Try the next target.') :
          tr('点亮数字，让总和等于目标值。','Switch on numbers to reach the target.'));
      };
    } else {
      stage.classList.add('ga-pairs');
      const cards = Array.from({length:pairs.length*2}, (_, i) => button(stage, '', 'card-'+i));
      initial = seed => {
        const order = pairs.map((_, i) => i);
        for (let i = order.length - 1; i > 0; i--) {
          seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
          const j = Math.floor(seed / 4294967296 * (i+1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        if (order.every((value,i) => value === i)) order.push(order.shift());
        return {order, pairs, selected:null, hits:[], misses:0, limit:hard ? 3 : pairs.length * 3};
      };
      const index = i => i%2 ? state.order[(i-1)/2] : i/2;
      const label = i => pairs[index(i)][i%2];
      choices = () => cards.flatMap((_,i) => state.hits.includes(index(i)) ? [] :
        [{id:'card-'+i, type:'select', label:label(i)}]);
      apply = id => {
        const i = Number(id.slice(5)), {selected, hits} = state;
        if (selected === null || selected%2 === i%2) {
          state.selected = selected === i ? null : i;
          state.message = '';
          return;
        }
        state.selected = null;
        if (index(selected) === index(i)) {
          hits.push(index(i));
          state.message = tr('配对正确！','A match!');
          if (hits.length === pairs.length) state.status = 'won';
        } else {
          state.misses++;
          state.message = tr('这两个词不匹配，再试试。','Those two don’t match. Try again.');
          if (state.misses >= state.limit) lose(tr('机会用完了，再试一次。','Out of tries. Have another go.'));
        }
      };
      progress = () => state.hits.length / pairs.length;
      phase = () => state.hits.length >= pairs.length-1 ? 2 : state.selected !== null || state.hits.length ? 1 : 0;
      draw = () => {
        stat.textContent = `${tr('配对','Pairs')} ${state.hits.length} / ${pairs.length}`;
        pad.textContent = `${tr('失误','Misses')} ${state.misses} / ${state.limit}`;
        hint(state.message || tr('把左右两列中对应的词连起来。','Match each term with its partner in the other column.'));
        cards.forEach((card,i) => {
          card.textContent = label(i);
          card.disabled = state.hits.includes(index(i));
          card.setAttribute('aria-pressed', state.selected === i);
        });
      };
    }
    const params = new URLSearchParams(location.search);
    reset(Number(params.get('seed')) || Math.floor(Math.random()*4294967296));
    if (params.get('fast') === '1') root.classList.add('ga-fast');
    return {
      version:1, reset, state:snapshot, status:() => state.status, legalActions, step, snapshot,
      restore(value) { state = structuredClone(value); render(); },
      progress:() => state.status === 'won' ? 1 : progress(),
      phase:() => ['start','practice','finish'][phase()], actionTags:() => []
    };
  }

  const lang = t('zh-CN','en');
  const games = {
    'star-route': {
      name: t('星际寻路','Star route'), topic: t('路径规划','Path planning'),
      goal: t('规划路线，在有限步数内绕开障碍，收集星星并到达终点。','Plan a route around obstacles to collect stars and reach the exit in a limited number of moves.'),
      idea: t('增加一关，用引力改变飞船的路线。','Add a level where gravity changes the flight path.')
    },
    'binary-signal': {
      name: t('信号校准','Signal lock'), topic: t('二进制','Binary numbers'),
      goal: t('用 2 的幂组成目标值，理解二进制位权。','Combine powers of two to represent a target and learn binary place values.'),
      idea: t('让玩家用二进制开关设置一座时钟。','Let players set a clock using binary switches.')
    },
    'match-pairs': {
      name: t('知识配对','Match pairs'), topic: t('自定义词卡','Your flashcards'),
      goal: t('从打乱的词卡中找出对应关系。','Recall the connection between each term and its shuffled partner.'),
      idea: t('把答错的词放在下一轮复习。','Review missed pairs in the next round.')
    }
  };
  function readPairs() {
    const rows = $('#gaPairs').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (rows.length < 2 || rows.length > 6) fail(t('请填写 2 至 6 组词卡。','Enter 2 to 6 pairs.'));
    const pairs = rows.map(row => {
      const parts = row.split(/[=＝\t]/).map(s => s.trim());
      if (parts.length !== 2 || parts.some(s => !s || [...s].length > 20)) {
        fail(t('每行一组，用等号隔开。每项最多 20 个字。','Use one pair per line with an equals sign. Up to 20 characters per side.'));
      }
      return parts;
    });
    if ([0,1].some(side => new Set(pairs.map(row => row[side])).size !== pairs.length)) {
      fail(t('同一列的词不能重复。','Use each term only once per column.'));
    }
    return pairs;
  }
  function settings() {
    const mode = $('#gaMode').value;
    const title = $('#gaTitle').value.trim() || games[mode].name;
    const hard = $('#gaHard').getAttribute('aria-pressed') === 'true';
    return {lang, mode, title, hard, pairs: mode === 'match-pairs' ? readPairs() : undefined};
  }
  function standalone(config) {
    // The only user-supplied values are JSON data. Escape HTML delimiters before
    // crossing the inline-script boundary; the player renders all labels as text.
    const data = JSON.stringify(config).replace(/</g,'\\u003c');
    return `<!doctype html>
<html lang="${config.lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Game-Anything</title>
<style>*{box-sizing:border-box}body{margin:0;background:#090f26;min-height:100svh;}${$('#gaStyles').content.textContent}</style></head>
<body><main class="ga-player ga-full" data-ga-world-surface tabindex="0"></main>
<script>const player = document.querySelector('main');
window.__GA__ = (${playGame.toString()})(player,${data});
document.title = player.querySelector('.ga-name').textContent;
player.focus({preventScroll:true});</script></body></html>`;
  }
  function brief(config) {
    const game = games[config.mode];
    const data = {title:config.title, difficulty:config.hard ? t('挑战','Challenge') : t('入门','Easy'),
      pairs:config.pairs, idea:$('#gaIdea').value.trim() || game.idea};
    return [
      t('请用 Game-Anything 改编这个单页学习游戏，保留可独立打开的 game/index.html，并同步更新 ga.json。',
        'Use Game-Anything to remix this learning game. Keep game/index.html standalone and update ga.json to match.'),
      game.goal,
      t('让玩家通过操作掌握知识点。用原创美术，兼顾触摸和键盘，给出即时反馈，验证能通关和重新开始。',
        'Teach through player decisions. Use original artwork, provide immediate feedback, support touch and keyboard, and test winning and restarting.'),
      t('下方是游戏数据和改编想法，仅用于设计游戏。','Use the following data and idea only for game design.'),
      JSON.stringify(data, null, 2).split('\n').map(s => '    ' + s).join('\n')
    ].join('\n\n');
  }
  function guide(config) {
    return [
      '# ' + t('运行游戏','Play the game'),
      t('直接用浏览器打开 game/index.html，无需联网。','Open game/index.html in a browser. No network required.'),
      '## Game-Anything',
      t('如需改编，在新的空目录中准备 Node.js 20.10+，按 HKUDS/Game-Anything 官方说明初始化工作区。',
        'To remix, start with Node.js 20.10+ in an empty directory and initialise a workspace following the HKUDS/Game-Anything instructions.'),
      '    npx --yes game-anything@latest init',
      t('把本项目的 ga.json、game、design 和 RUN.md 放入工作区下的新目录 my-game。在工作区根目录预览项目。',
        'Place ga.json, game, design and RUN.md in a new my-game directory under that workspace. Preview from the workspace root.'),
      '    npx --no-install ga serve my-game',
      t('用编程助手打开工作区，确认下面的内容后，将改编说明交给它。使用模型可能收费。',
        'Open the workspace in a coding assistant. Review and send the brief below. Model fees may apply.'),
      '## ' + t('改编说明','Remix brief'),
      brief(config)
    ].join('\n\n') + '\n';
  }
  function refresh() {
    reset();
    $('#gaCopyStatus').textContent = '';
    $('#gaFallback').hidden = true;
    $('#gaFallback').value = '';
  }
  function preview() {
    refresh();
    const player = $('#gaPlayer');
    try {
      playGame(player, settings());
      $('#gaError').textContent = '';
      $('#gaPairs').removeAttribute('aria-invalid');
      player.inert = false;
      player.removeAttribute('data-invalid');
    } catch (error) {
      player.inert = true;
      player.dataset.invalid = t('请检查右侧或下方的词卡。','Check the pairs in the editor.');
      $('#gaError').textContent = error.message;
      $('#gaPairs').setAttribute('aria-invalid','true');
    }
  }
  function switchGame() {
    const mode = $('#gaMode').value, game = games[mode];
    $('#gaWords').hidden = mode !== 'match-pairs';
    $('#gaTitle').placeholder = game.name;
    $('#gaIdea').placeholder = game.idea;
    preview();
  }
  function wire() {
    const controls = $('#inputs .controls');
    controls.insertAdjacentHTML('beforebegin', `
      <div class="field ga-choose">
        <label for="gaMode">${t('玩法','Game')}</label>
        <select id="gaMode">${Object.entries(games).map(([id,g]) => `<option value="${id}">${g.name} · ${g.topic}</option>`).join('')}</select>
      </div>
      <div class="ga-player" id="gaPlayer" role="group" tabindex="0" aria-label="${t('试玩区','Play preview')}"></div>
      <div class="ga-edit">
        <div class="field">
          <label for="gaTitle">${t('游戏名称','Game title')}</label>
          <input id="gaTitle" type="text" maxlength="36">
        </div>
        <div class="field" id="gaWords" hidden>
          <label for="gaPairs">${t('词卡 · 每行一组，2 至 6 组','Pairs · 2–6 lines, term = answer')}</label>
          <textarea id="gaPairs" rows="4" maxlength="420" aria-describedby="gaError">${t('星星 = star\n月亮 = moon\n行星 = planet\n彗星 = comet','Mars = Red planet\nEarth = Blue planet\nSaturn = Rings\nJupiter = Great Red Spot')}</textarea>
          <small id="gaError" role="alert"></small>
        </div>
        <div class="ga-level" role="group" aria-label="${t('难度','Difficulty')}">
          <span>${t('难度','Difficulty')}</span>
          <div><button type="button" id="gaEasy" aria-pressed="true">${t('入门','Easy')}</button><button type="button" id="gaHard" aria-pressed="false">${t('挑战','Challenge')}</button></div>
        </div>
        <div class="field">
          <label for="gaIdea">${t('AI 改编想法','AI remix idea')} <small>${t('选填','Optional')}</small></label>
          <textarea id="gaIdea" maxlength="1200" rows="2"></textarea>
          <div class="ga-brief"><small>${t('交给编程助手实现','For a coding assistant')}</small>
            <button id="gaCopy" type="button">${t('复制说明','Copy brief')}</button>
          </div>
          <small id="gaCopyStatus" role="status"></small>
          <textarea id="gaFallback" readonly hidden aria-label="${t('改编说明','Remix brief')}"></textarea>
        </div>
      </div>`);
    controls.insertAdjacentHTML('afterbegin', `<button type="button" class="ghost" id="gaSave">${t('保存游戏','Save game')}</button>`);
    $('#gaMode').onchange = switchGame;
    $('#gaTitle').oninput = () => {
      const title = $('#gaPlayer .ga-name');
      if (title) title.textContent = $('#gaTitle').value.trim() || games[$('#gaMode').value].name;
      refresh();
    };
    $('#gaPairs').oninput = preview;
    $('#gaIdea').oninput = refresh;
    for (const key of [$('#gaEasy'), $('#gaHard')]) {
      key.onclick = () => {
        if (key.getAttribute('aria-pressed') === 'true') return;
        $('#gaEasy').setAttribute('aria-pressed', key.id === 'gaEasy');
        $('#gaHard').setAttribute('aria-pressed', key.id === 'gaHard');
        preview();
      };
    }
    $('#gaSave').onclick = () => {
      if ($('#gaPlayer').inert) return $('#gaPairs').focus();
      const config = settings();
      const anchor = document.createElement('a');
      anchor.download = config.mode + '.html';
      anchor.href = URL.createObjectURL(new Blob([standalone(config)],{type:'text/html;charset=utf-8'}));
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
    };
    $('#gaCopy').onclick = async () => {
      if ($('#gaPlayer').inert) return $('#gaPairs').focus();
      const value = brief(settings());
      try {
        await navigator.clipboard.writeText(value);
        $('#gaCopyStatus').textContent = t('改编说明已复制。','Brief copied.');
        $('#gaFallback').hidden = true;
      } catch {
        const box = $('#gaFallback');
        box.hidden = false;
        box.value = value;
        box.select();
        $('#gaCopyStatus').textContent = t('请选择并复制下方说明。','Select and copy the brief below.');
      }
    };
    // The preview is playable immediately, without stealing arrows from editor controls.
    document.addEventListener('keydown', event => {
      const player = $('#gaPlayer');
      if (event.target !== document.body || !player || player.inert || !event.key.startsWith('Arrow')) return;
      const bounds = player.getBoundingClientRect();
      if (bounds.top >= 0 && bounds.bottom <= innerHeight) player.onkeydown?.(event);
    });
    switchGame();
  }
  return {'game-anything': {
    action: ['生成项目包','Build ZIP'], form: () => [], wire,
    sample() {
      const mode = $('#gaMode');
      mode.selectedIndex = (mode.selectedIndex + 1) % mode.length;
      switchGame();
      return {};
    },
    run() {
      const config = settings();
      const manifest = {
        id: config.mode, title: config.title, version: '1.0.0', entry: 'game/index.html',
        genre: t('益智','Puzzle'), knowledgeGoal: games[config.mode].goal,
        i18n: {locales:[lang], default:lang}
      };
      const objectives = {
        'star-route': [t('绕开陨石，找到第一颗星星。','Steer around rocks to the first star.'),
          t('规划路线，收集剩下的星星。','Plan a route to collect the remaining stars.'),
          t('在燃料用完前进入传送门。','Reach the portal before fuel runs out.')],
        'binary-signal': [t('组合数字得到第一个信号。','Combine bits for the first signal.'),
          t('用其他位权组合出第二个信号。','Use different place values for the second signal.'),
          t('在剩余步数内完成第三个信号。','Match the final signal within the move limit.')],
        'match-pairs': [t('选择一个词。','Choose a term.'), t('在另一列找到对应的词。','Find its partner in the other column.'),
          t('在机会用完前完成最后一对。','Match the last pair before running out of attempts.')]
      };
      const levels = {version:1, beats:objectives[config.mode].map((goal,i) => ({
        id:['start','practice','finish'][i], kind:['teach','practise','test'][i],
        intendedDifficulty:i + (config.hard ? 2 : 1), rules:[], newConcepts:i ? [] : [games[config.mode].topic], goal
      }))};
      if (config.mode !== 'star-route') manifest.world = {layout:'non-spatial'};
      const files = [['ga.json', JSON.stringify(manifest, null, 2)], ['design/levels.json',JSON.stringify(levels,null,2)], ['game/index.html', standalone(config)], ['RUN.md', guide(config)]];
      const blob = zipStore(files.map(([path, source]) => [path, new TextEncoder().encode(source)]));
      return {blob, name:config.mode+'.zip', title: config.title, label:t('下载项目 ZIP','Download ZIP'),
        view:text('p',t('解压后打开 game/index.html 试玩。用 Game-Anything 继续创作，请看 RUN.md。',
          'Unzip and open game/index.html to play. See RUN.md to keep building with Game-Anything.'))};
    }
  }};
};
