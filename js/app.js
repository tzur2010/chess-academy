// אקדמיית שחמט – האפליקציה: ניווט, מסכים, התקדמות, הגדרות.
(function () {
  'use strict';
  const { LEVELS, OPENINGS, ENDGAMES, PUZZLES } = window.ChessData;
  const LESSONS = window.LESSONS;
  const Chess = window.Chess, Board = window.Board, Sound = window.Sound;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const app = $('#app');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ================= הגדרות =================
  const SKEY = 'ca-settings';
  const DEFAULT_SETTINGS = { sound: true, showLegal: true, coords: true, boardTheme: 'green', theme: 'auto' };
  let settings = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(localStorage.getItem(SKEY) || '{}'));
  window.Settings = {
    get: () => settings,
    set(k, v) { settings[k] = v; localStorage.setItem(SKEY, JSON.stringify(settings)); applyTheme(); },
  };
  function applyTheme() {
    document.documentElement.dataset.board = settings.boardTheme;
    const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = dark ? '#12161c' : '#f5f2ec';
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  applyTheme();

  // ================= התקדמות ונקודות =================
  const PKEY = 'ca-progress';
  const blank = () => ({ lessons: {}, openings: {}, endgames: {}, puzzles: {}, games: { w: 0, d: 0, l: 0 }, xp: 0, streak: { last: '', count: 0 }, daily: {}, onboarded: false });
  let progress = Object.assign(blank(), JSON.parse(localStorage.getItem(PKEY) || '{}'));
  // ייבוא התקדמות מהגרסה הקודמת
  try {
    const old = JSON.parse(localStorage.getItem('chess-academy-progress') || 'null');
    if (old && !progress.migrated) { ['openings', 'endgames', 'puzzles'].forEach((k) => Object.assign(progress[k], old[k] || {})); if (old.games) progress.games = old.games; progress.migrated = true; }
  } catch (e) { /* ignore */ }
  const save = () => localStorage.setItem(PKEY, JSON.stringify(progress));
  save();

  const RANKS = [[0, 'טירון'], [100, 'מתלמד'], [300, 'שחקן מועדון'], [700, 'שחקן מתקדם'], [1200, 'מומחה'], [2000, 'מאסטר'], [3200, 'רב-אמן']];
  function rankInfo() {
    let i = 0;
    while (i + 1 < RANKS.length && progress.xp >= RANKS[i + 1][0]) i++;
    const cur = RANKS[i], next = RANKS[i + 1];
    const pct = next ? Math.round(((progress.xp - cur[0]) / (next[0] - cur[0])) * 100) : 100;
    return { name: cur[1], next: next ? next[1] : null, toNext: next ? next[0] - progress.xp : 0, pct, level: i + 1 };
  }
  const today = () => new Date().toISOString().slice(0, 10);
  function touchStreak() {
    const t = today();
    if (progress.streak.last === t) return;
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    progress.streak.count = progress.streak.last === y ? progress.streak.count + 1 : 1;
    progress.streak.last = t;
  }
  function addXp(n) {
    if (!n) return;
    const before = rankInfo().name;
    progress.xp += n; touchStreak(); save();
    toast(`${n}+ נקודות ניסיון`, 'xp');
    const after = rankInfo().name;
    if (after !== before) setTimeout(() => celebrate('🎖️', 'עליתם דרגה!', `הדרגה החדשה שלכם: <b>${after}</b>`, [{ label: 'יש!', primary: true }]), 700);
  }

  // ================= מנוע ברקע =================
  let worker = null, reqId = 0;
  const pending = {};
  try {
    worker = new Worker('js/engine-worker.js');
    worker.onmessage = (e) => { const cb = pending[e.data.id]; delete pending[e.data.id]; if (cb) cb(e.data.result); };
    worker.onerror = () => { worker = null; };
  } catch (e) { worker = null; }
  function think(fen, opts) {
    return new Promise((resolve) => {
      if (worker) { const id = ++reqId; pending[id] = resolve; worker.postMessage({ id, fen, opts }); }
      else setTimeout(() => resolve(window.Engine.search(fen, opts)), 30);
    });
  }

  // ================= רכיבי ממשק =================
  let toastTimer = null;
  function toast(msg, kind) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.className = 'show ' + (kind || '');
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, 2300);
  }
  function celebrate(icon, title, html, buttons) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<div class="modal pop"><div class="modal-icon">${icon}</div><h2>${title}</h2><div class="modal-text">${html}</div>
      <div class="modal-actions">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''}" data-i="${i}">${b.label}</button>`).join('')}</div></div>`;
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b && e.target !== wrap) return;
      wrap.remove();
      if (b && buttons[+b.dataset.i].go) location.hash = buttons[+b.dataset.i].go;
      if (b && buttons[+b.dataset.i].fn) buttons[+b.dataset.i].fn();
    });
    document.body.appendChild(wrap);
  }
  const levelChip = (lv) => `<span class="chip lv-${lv}">${LEVELS[lv]}</span>`;
  const stars = (n) => `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(3 - n)}</span></span>`;
  function ring(done, total, label) {
    const pct = total ? done / total : 0, C = 2 * Math.PI * 22;
    return `<svg class="ring-svg" viewBox="0 0 52 52"><circle cx="26" cy="26" r="22" class="ring-bg"/><circle cx="26" cy="26" r="22" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/>
      <text x="26" y="30" text-anchor="middle">${label || done + '/' + total}</text></svg>`;
  }
  function moveListHtml(game) {
    const hist = game.history;
    if (!hist.length) return '<span class="muted">עוד לא שוחקו מהלכים</span>';
    const parts = game.startFen.split(' ');
    const n0 = parseInt(parts[5] || '1', 10), blackFirst = parts[1] === 'b';
    let out = '';
    hist.forEach((m, i) => {
      const ply = i + (blackFirst ? 1 : 0);
      if (ply % 2 === 0) out += `<span class="num">${n0 + ply / 2}.</span>`;
      else if (i === 0) out += `<span class="num">${n0}…</span>`;
      out += `<span class="mv${i === hist.length - 1 ? ' cur' : ''}">${m.san}</span>`;
    });
    return out;
  }
  function shake(board) { board.el.classList.remove('shake'); void board.el.offsetWidth; board.el.classList.add('shake'); }

  // ================= מסגרת וניווט =================
  const TABS = [
    { id: 'home', icon: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>', label: 'בית' },
    { id: 'learn', icon: '<path d="M3 6c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0zM12 6c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0z"/>', label: 'למידה' },
    { id: 'puzzles', icon: '<path d="M9 3h6v3a2 2 0 1 0 0 4v1h4v6h-3a2 2 0 1 0-4 0H5v-6h1a2 2 0 1 0 0-4H5V3z"/>', label: 'חידות' },
    { id: 'play', icon: '<path d="M8 20h8M9 20l1-6h4l1 6M10 14 8 9h8l-2 5M12 3v3M10.5 4.5h3"/><circle cx="12" cy="8" r="0.1"/>', label: 'משחק' },
    { id: 'profile', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5"/>', label: 'פרופיל' },
  ];
  function shell(opts, body) {
    const top = opts.tab
      ? `<header class="appbar"><h1>${opts.title}</h1>${opts.action || ''}</header>`
      : `<header class="appbar sub"><button class="icon-btn" data-go="${opts.back}" aria-label="חזרה"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><h1>${esc(opts.title)}</h1>${opts.action || ''}</header>`;
    const nav = opts.tab ? `<nav class="tabbar">${TABS.map((t) => `<button class="tab-item${t.id === opts.tab ? ' on' : ''}" data-go="${t.id}"><svg viewBox="0 0 24 24">${t.icon}</svg><span>${t.label}</span></button>`).join('')}</nav>` : '';
    app.className = opts.tab ? 'with-tabs' : 'detail';
    app.innerHTML = top + `<main class="view ${opts.cls || ''}">${body}</main>` + nav;
  }

  let cleanup = null;
  function route() {
    if (cleanup) { cleanup(); cleanup = null; }
    $$('.modal-back').forEach((m) => m.remove());
    const [name, id] = (location.hash.slice(1) || 'home').split('/');
    if (!progress.onboarded && name !== 'welcome') { location.replace('#welcome'); return; }
    const views = { home, learn, lesson, opening, endgame, puzzles, puzzle, daily, play, game: gameView, profile, guide, welcome };
    (views[name] || home)(id);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) { e.preventDefault(); location.hash = b.dataset.go; }
  });

  // ================= מסך פתיחה למשתמש חדש =================
  function welcome() {
    const slides = [
      { icon: '♞', title: 'ברוכים הבאים לאקדמיית שחמט', text: 'המקום ללמוד שחמט מאפס – או להשתפר אם אתם כבר משחקים. הכול בעברית, בלי הרשמה ובלי פרסומות, ועובד גם בלי אינטרנט.' },
      { icon: '📚', title: 'מה מחכה לכם כאן', text: '<b>שיעורים</b> – מהחוקים הבסיסיים ועד טקטיקה, אסטרטגיה ומושגים של מומחים.<br><b>פתיחות</b> – המהלכים הראשונים והרעיונות מאחוריהם.<br><b>סיומים</b> – איך מנצחים בסוף המשחק.<br><b>חידות</b> – אימון ראייה טקטית.<br><b>משחק</b> – נגד המחשב, ב-6 רמות.<br>הכול מחולק לרמות: מתחילים, בינוניים, מתקדמים ומומחים.' },
      { icon: '👆', title: 'איך מזיזים כלים', text: 'לוחצים על כלי – ומופיעות נקודות במקומות שהוא יכול לזוז אליהם. לוחצים על נקודה, וזהו. אפשר גם לגרור את הכלי עם האצבע או העכבר.' },
      { icon: '🏆', title: 'צוברים נקודות ודרגות', text: 'על כל שיעור, חידה וניצחון מקבלים נקודות ניסיון ועולים בדרגה – מטירון ועד רב-אמן. תרגלו כל יום כדי לשמור על הרצף 🔥' },
    ];
    let i = 0;
    app.className = 'detail';
    const render = () => {
      const s = slides[i], last = i === slides.length - 1;
      app.innerHTML = `<main class="welcome">
        <div class="welcome-card pop" key="${i}">
          <div class="welcome-icon">${s.icon}</div><h1>${s.title}</h1><p>${s.text}</p>
        </div>
        <div class="dots">${slides.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
        <div class="welcome-actions">
          ${last ? `<button class="btn primary big" id="w-new">אני מתחיל – תלמדו אותי מההתחלה</button><button class="btn big" id="w-know">אני כבר יודע לשחק</button>`
            : `<button class="btn primary big" id="w-next">הבא</button>${i === 0 ? '' : '<button class="btn ghost" id="w-skip">דלגו</button>'}`}
        </div></main>`;
      const done = (go) => { progress.onboarded = true; save(); location.hash = go; };
      if ($('#w-next')) $('#w-next').onclick = () => { i++; render(); };
      if ($('#w-skip')) $('#w-skip').onclick = () => { i = slides.length - 1; render(); };
      if ($('#w-new')) $('#w-new').onclick = () => done('lesson/board');
      if ($('#w-know')) $('#w-know').onclick = () => done('home');
    };
    render();
  }

  // ================= בית =================
  function nextThing() {
    const l = LESSONS.find((x) => !progress.lessons[x.id]);
    if (l) return { go: 'lesson/' + l.id, kind: 'שיעור', name: l.name, icon: l.icon };
    const o = OPENINGS.find((x) => !progress.openings[x.id]);
    if (o) return { go: 'opening/' + o.id, kind: 'פתיחה', name: o.name, icon: '♜' };
    const e = ENDGAMES.find((x) => !progress.endgames[x.id]);
    if (e) return { go: 'endgame/' + e.id, kind: 'סיום', name: e.name, icon: '♚' };
    return { go: 'play', kind: 'משחק', name: 'שחקו נגד המחשב ברמה גבוהה יותר', icon: '♛' };
  }
  const dailyPuzzle = () => PUZZLES[Math.floor(Date.now() / 864e5) % PUZZLES.length];
  function home() {
    const r = rankInfo(), nx = nextThing(), dp = dailyPuzzle(), dailyDone = !!progress.daily[today()];
    const h = new Date().getHours();
    const greet = h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
    const cnt = (o) => Object.keys(o).length;
    shell({ tab: 'home', title: 'אקדמיית שחמט', action: `<span class="streak" title="ימים ברצף">🔥 ${progress.streak.count}</span>` }, `
      <section class="hero-card">
        <div class="hero-top"><div><div class="muted small">${greet}!</div><div class="rank-name">${r.name}</div></div><div class="xp-badge"><bdi dir="ltr">${progress.xp} XP</bdi></div></div>
        <div class="bar"><span style="width:${r.pct}%"></span></div>
        <div class="muted small">${r.next ? `עוד ${r.toNext} נקודות לדרגת <b>${r.next}</b>` : 'הגעתם לדרגה הגבוהה ביותר!'}</div>
      </section>
      <button class="continue-card" data-go="${nx.go}">
        <span class="cc-icon">${nx.icon}</span>
        <span class="cc-body"><small>להמשיך מכאן · ${nx.kind}</small><strong>${esc(nx.name)}</strong></span>
        <span class="cc-arrow">‹</span>
      </button>
      <section class="daily-card">
        <div class="daily-board" id="dailyBoard"></div>
        <div class="daily-body">
          <small class="muted">חידת היום</small>
          <strong>${esc(dp.name)}</strong>
          <span class="muted small">${esc(dp.theme)}</span>
          <button class="btn ${dailyDone ? '' : 'primary'}" data-go="daily">${dailyDone ? '✓ נפתרה – שוב?' : 'פתרו · <bdi dir="ltr">+25 XP</bdi>'}</button>
        </div>
      </section>
      <h2 class="section-title">ההתקדמות שלי</h2>
      <section class="tiles">
        ${tile('learn/basics', ring(cnt(progress.lessons), LESSONS.length), 'שיעורים')}
        ${tile('learn/openings', ring(cnt(progress.openings), OPENINGS.length), 'פתיחות')}
        ${tile('learn/endgames', ring(cnt(progress.endgames), ENDGAMES.length), 'סיומים')}
        ${tile('puzzles', ring(cnt(progress.puzzles), PUZZLES.length), 'חידות')}
      </section>
      <button class="play-banner" data-go="play"><span>♛</span><div><strong>משחק נגד המחשב</strong><small>${progress.games.w} ניצחונות · ${progress.games.d} תיקו · ${progress.games.l} הפסדים</small></div><b class="btn primary">שחקו</b></button>
      <button class="link-row" data-go="guide">📖 מדריך: איך משתמשים באפליקציה</button>`);
    function tile(go, svg, label) { return `<button class="tile" data-go="${go}">${svg}<span>${label}</span></button>`; }
    const b = new Board($('#dailyBoard'));
    b.interactive = false;
    const g = new Chess(dp.fen);
    b.set(g, dp.fen.split(' ')[1]);
  }

  // ================= למידה =================
  let learnTab = 'basics', levelFilter = 'all';
  function learn(sub) {
    if (sub) learnTab = sub;
    const filters = ['all', 'beginner', 'intermediate', 'advanced', 'expert'];
    const seg = `<div class="segmented">${[['basics', 'שיעורים'], ['openings', 'פתיחות'], ['endgames', 'סיומים']].map(([k, v]) => `<button class="${k === learnTab ? 'on' : ''}" data-go="learn/${k}">${v}</button>`).join('')}</div>`;
    const filterBar = `<div class="chips">${filters.map((f) => `<button class="filter${f === levelFilter ? ' on' : ''}" data-f="${f}">${f === 'all' ? 'הכול' : LEVELS[f]}</button>`).join('')}</div>`;
    let body = '';
    if (learnTab === 'basics') {
      const done = Object.keys(progress.lessons).length;
      let n = 0;
      body = `<p class="lead">מסלול לימוד מלא – מהחוקים הראשונים ועד מושגים של מומחים. התחילו מהמסלול שמתאים לרמה שלכם. ${done}/${LESSONS.length} שיעורים הושלמו.</p>` +
        window.LESSON_TRACKS.map((t) => {
          const list = LESSONS.filter((l) => l.track === t.id);
          const d = list.filter((l) => progress.lessons[l.id]).length;
          return `<section class="track"><div class="track-head"><div><h2>${t.name}</h2><small class="muted">${t.desc}</small></div>${levelChip(t.level)}<span class="track-count">${d}/${list.length}</span></div>
          <div class="lesson-grid">${list.map((l) => { n++; return `
            <button class="lesson-card${progress.lessons[l.id] ? ' done' : ''}" data-go="lesson/${l.id}">
              <span class="lc-num">${n}</span><span class="lc-icon">${l.icon}</span>
              <strong>${l.name}</strong><small>${l.desc}</small>${progress.lessons[l.id] ? '<span class="lc-check">✓</span>' : ''}
            </button>`; }).join('')}</div></section>`;
        }).join('');
    } else {
      const items = learnTab === 'openings' ? OPENINGS : ENDGAMES;
      const shown = items.filter((x) => levelFilter === 'all' || x.level === levelFilter);
      const lead = learnTab === 'openings'
        ? 'כל פתיחה מוסברת מהלך אחר מהלך. במצב <b>לימוד</b> קוראים את ההסברים, ובמצב <b>תרגול</b> משחקים אותה בעצמכם ומקבלים עד 3 כוכבים.'
        : 'עמדות סיום חשובות שמשחקים נגד המחשב. בחלקן אתם תוקפים (צריך לנצח), ובחלקן מגינים (צריך להחזיק תיקו).';
      const sub2 = (x) => learnTab === 'openings'
        ? (x.side === 'w' ? '⚪ משחקים בלבן' : '⚫ משחקים בשחור') + ` · ${x.moves.length} מהלכים`
        : { mate: '🎯 לתת מט', promote: '♛ להכתיר רגלי', capture: '✋ לעצור רגלי', hold: '🛡️ להחזיק תיקו' }[x.goal];
      const doneMap = learnTab === 'openings' ? progress.openings : progress.endgames;
      body = `<p class="lead">${lead}</p>${filterBar}<div class="list">${shown.map((x) => `
        <button class="row" data-go="${learnTab === 'openings' ? 'opening' : 'endgame'}/${x.id}">
          <span class="row-icon">${learnTab === 'openings' ? '♜' : '♚'}</span>
          <span class="row-main"><strong>${esc(x.name)}</strong><small>${sub2(x)}</small></span>
          ${levelChip(x.level)}
          <span class="row-done">${doneMap[x.id] ? (typeof doneMap[x.id] === 'number' ? stars(doneMap[x.id]) : '<span class="check">✓</span>') : ''}</span>
        </button>`).join('') || '<p class="muted center">אין פריטים ברמה הזו</p>'}</div>`;
    }
    shell({ tab: 'learn', title: 'למידה' }, seg + body);
    $$('.filter').forEach((b) => b.addEventListener('click', () => { levelFilter = b.dataset.f; learn(); }));
  }

  // ---------- מסך עם לוח ----------
  function boardShell(opts, panel) {
    shell(opts, `<div class="stage">
      <div class="board-col">${opts.above || ''}<div id="board"></div>${opts.below || ''}</div>
      <section class="panel">${panel}</section></div>`);
  }

  // ================= שיעור יסודות =================
  function lesson(id) {
    const L = LESSONS.find((x) => x.id === id);
    if (!L) return learn('basics');
    let i = 0, solved = false, game;
    boardShell({ back: 'learn/basics', title: L.name, above: '<div class="steps" id="steps"></div>' }, `
      <div class="lesson-text" id="ltext"></div>
      <div class="controls"><button class="btn" id="prev">הקודם</button><button class="btn primary grow" id="next">הבא</button></div>`);
    const board = new Board($('#board'), { onMove, canMove: () => !!L.steps[i].task && !solved });
    function render() {
      const st = L.steps[i];
      solved = false;
      game = new Chess(st.fen);
      board.marks = {}; board.dots = [];
      (st.mark || []).forEach((n) => { board.marks[Chess.nameToSq(n)] = 'mark'; });
      if (st.show) { const f = Chess.nameToSq(st.show); board.dots = game.moves().filter((m) => m.from === f).map((m) => m.to); board.marks[f] = 'mark'; }
      board.interactive = !!st.task;
      board.set(game, 'w');
      board.setArrows(st.arrows || []);
      $('#steps').innerHTML = L.steps.map((_, k) => `<span class="${k < i ? 'done' : k === i ? 'on' : ''}"></span>`).join('');
      $('#ltext').innerHTML = `<p>${esc(st.text)}</p>${st.task ? '<div class="task-badge">🎯 משימה: שחקו על הלוח</div>' : ''}`;
      $('#prev').disabled = i === 0;
      $('#next').disabled = !!st.task;
      $('#next').textContent = i === L.steps.length - 1 ? 'סיום השיעור ✓' : 'הבא';
    }
    function onMove(mv) {
      const st = L.steps[i];
      const test = game.clone(), m = test.move(mv);
      if (!m) return;
      const clean = (s) => s.replace(/[+#]/g, '');
      if (st.task.accept.some((a) => clean(a) === clean(m.san))) {
        game.move(mv); board.dots = []; board.marks = {};
        board.set(game, null, { animate: !mv.dragged });
        Sound.forMove(m, game); setTimeout(() => Sound.good(), 150);
        solved = true;
        $('#ltext').innerHTML = `<p>${esc(st.text)}</p><div class="success">✓ ${esc(st.task.done)}</div>`;
        $('#next').disabled = false;
      } else {
        Sound.bad(); shake(board); toast('לא בדיוק – נסו שוב', 'bad'); board.render();
      }
    }
    $('#prev').onclick = () => { if (i > 0) { i--; render(); } };
    $('#next').onclick = () => {
      if (i < L.steps.length - 1) { i++; render(); return; }
      const first = !progress.lessons[L.id];
      progress.lessons[L.id] = true; save();
      if (first) addXp(20);
      const idx = LESSONS.indexOf(L), nxt = LESSONS[idx + 1];
      celebrate('🎓', 'השיעור הושלם!', `סיימתם את "${esc(L.name)}".${nxt ? `<br>הבא בתור: <b>${esc(nxt.name)}</b>` : '<br>סיימתם את כל היסודות! עכשיו זה הזמן לפתיחות ולחידות.'}`,
        nxt ? [{ label: 'לשיעור הבא', primary: true, go: 'lesson/' + nxt.id }, { label: 'לרשימה', go: 'learn/basics' }]
          : [{ label: 'לפתיחות', primary: true, go: 'learn/openings' }, { label: 'לחידות', go: 'puzzles' }]);
    };
    render();
  }

  // ================= פתיחה =================
  function opening(id) {
    const op = OPENINGS.find((o) => o.id === id);
    if (!op) return learn('openings');
    let mode = 'learn', idx = 0, mistakes = 0, busy = false, alive = true, game = new Chess();
    cleanup = () => { alive = false; };
    boardShell({ back: 'learn/openings', title: op.name }, `
      <div class="segmented small"><button class="on" data-m="learn">📖 לימוד</button><button data-m="practice">🎯 תרגול</button></div>
      <details class="about" open><summary>על הפתיחה</summary><p>${esc(op.intro)}</p><p class="muted small">${levelChip(op.level)} ${op.side === 'w' ? 'אתם בלבן' : 'אתם בשחור'} · ${op.moves.length} מהלכים</p></details>
      <div class="note" id="note"></div>
      <div class="moves" id="moves"></div>
      <div class="controls" id="controls"></div>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => mode === 'practice' && t === op.side && !busy });
    function setTo(n) { game = new Chess(); for (let k = 0; k < n; k++) game.move(op.moves[k].san); idx = n; }
    function render(anim) {
      board.interactive = mode === 'practice';
      board.set(game, op.side, { animate: anim });
      $('#moves').innerHTML = moveListHtml(game);
      const note = $('#note');
      if (mode === 'learn') {
        const nxt = idx < op.moves.length ? game.clone().move(op.moves[idx].san) : null;
        board.setArrows(nxt ? [[nxt.from, nxt.to]] : []);
        note.innerHTML = idx === 0 ? '<b>עמדת הפתיחה.</b> החץ הירוק מראה את המהלך הבא. לחצו "הבא".' : `<b class="san">${Math.ceil(idx / 2)}${idx % 2 ? '.' : '…'} ${op.moves[idx - 1].san}</b> ${esc(op.moves[idx - 1].note)}`;
        $('#controls').innerHTML = `<button class="btn" id="first" title="להתחלה">⏮</button><button class="btn" id="prev">הקודם</button>
          <button class="btn primary grow" id="next">${idx >= op.moves.length ? 'עכשיו לתרגול 🎯' : 'הבא'}</button>`;
        $('#first').onclick = () => { setTo(0); render(); };
        $('#prev').onclick = () => { if (idx > 0) { setTo(idx - 1); render(); } };
        $('#next').onclick = () => {
          if (idx < op.moves.length) { setTo(idx + 1); const m = game.history[game.history.length - 1]; Sound.forMove(m, game); render(true); } else switchMode('practice');
        };
      } else {
        board.setArrows([]);
        if (idx >= op.moves.length) {
          const s = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
          const prev = progress.openings[op.id] || 0;
          progress.openings[op.id] = Math.max(prev, s); save();
          if (s > prev) addXp((s - prev) * 10);
          note.innerHTML = `<b>סיימתם את הפתיחה!</b> ${stars(s)}`;
          Sound.good();
          celebrate('⭐', 'כל הכבוד!', `שיחקתם את ${esc(op.name)} ${mistakes ? `עם ${mistakes} טעויות` : 'בלי אף טעות'}.<br>${stars(s)}`,
            [{ label: 'שוב', fn: startPractice }, { label: 'לרשימת הפתיחות', primary: true, go: 'learn/openings' }]);
        } else if (game.turn === op.side) {
          note.innerHTML = (idx > 0 ? `<b class="san">${op.moves[idx - 1].san}</b> ${esc(op.moves[idx - 1].note)}<br>` : '') + '<span class="prompt">התור שלכם – מה מהלך הפתיחה?</span>';
        }
        $('#controls').innerHTML = `<button class="btn" id="restart">↺ מההתחלה</button><button class="btn" id="hint">💡 רמז</button><span class="muted small grow end">טעויות: ${mistakes}</span>`;
        $('#restart').onclick = startPractice;
        $('#hint').onclick = () => {
          if (idx >= op.moves.length || game.turn !== op.side) return;
          mistakes++;
          const m = game.clone().move(op.moves[idx].san);
          board.setArrows([[m.from, m.to]]);
          toast(`המהלך: ${op.moves[idx].san}`);
        };
      }
      $$('[data-m]').forEach((t) => t.classList.toggle('on', t.dataset.m === mode));
    }
    function autoPlay() {
      if (idx < op.moves.length && game.turn !== op.side) {
        busy = true;
        setTimeout(() => {
          if (!alive) return;
          const m = game.move(op.moves[idx].san); idx++; busy = false; Sound.forMove(m, game); render(true);
        }, 500);
      }
    }
    function startPractice() { setTo(0); mistakes = 0; render(); autoPlay(); }
    function switchMode(m) { mode = m; if (m === 'practice') startPractice(); else { setTo(0); render(); } }
    function userMove(mv) {
      const made = game.clone().move(mv);
      if (!made) return;
      if (made.san.replace(/[+#]/g, '') === op.moves[idx].san.replace(/[+#]/g, '')) {
        const m = game.move(mv); idx++; Sound.forMove(m, game);
        render(!mv.dragged); autoPlay();
      } else {
        mistakes++; Sound.bad(); shake(board);
        toast(`${made.san} – לא המהלך של הפתיחה. נסו שוב`, 'bad');
        render();
      }
    }
    $$('[data-m]').forEach((t) => t.addEventListener('click', () => switchMode(t.dataset.m)));
    render();
  }

  // ================= סיום =================
  function endgame(id) {
    const eg = ENDGAMES.find((x) => x.id === id);
    if (!eg) return learn('endgames');
    let alive = true, busy = false, over = false, game, tipIdx = 0;
    const me = eg.fen.split(' ')[1], opp = me === 'w' ? 'b' : 'w';
    cleanup = () => { alive = false; };
    const goalText = { mate: 'לתת מט', promote: 'להכתיר רגלי למלכה בבטחה', capture: 'לאכול את הרגלי השחור לפני שיוכתר', hold: `להחזיק מעמד ${eg.holdMoves} מהלכים בלי להפסיד` }[eg.goal];
    boardShell({ back: 'learn/endgames', title: eg.name }, `
      <details class="about" open><summary>על העמדה</summary><p>${esc(eg.intro)}</p></details>
      <div class="goal"><span>🎯</span><div><b>המטרה: ${goalText}</b><small>אתם ב${me === 'w' ? 'לבן' : 'שחור'} · המחשב ${eg.goal === 'hold' ? 'תוקף' : 'מגן'}</small></div></div>
      <div class="note" id="note"></div>
      <div class="moves" id="moves"></div>
      <div class="controls"><button class="btn" id="restart">↺ מחדש</button><button class="btn" id="tip">📘 טיפ</button><button class="btn" id="hint">💡 רמז</button></div>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => t === me && !busy && !over });
    const myMoves = () => Math.ceil(game.history.length / 2);
    function start() { game = new Chess(eg.fen); over = false; busy = false; status(); render(); }
    function render(anim) { board.set(game, me, { animate: anim }); board.setArrows([]); $('#moves').innerHTML = moveListHtml(game); }
    function status(t) { $('#note').innerHTML = t || (eg.goal === 'hold' ? `מהלכים שהחזקתם: <b>${myMoves()}/${eg.holdMoves}</b>` : 'התור שלכם.'); }
    function finish(win, text) {
      over = true;
      if (win) {
        const first = !progress.endgames[eg.id];
        progress.endgames[eg.id] = true; save();
        if (first) addXp(30);
        Sound.good();
        status('<b>הצלחתם! 🏆</b>');
        celebrate('🏆', 'הצלחתם!', text, [{ label: 'שוב', fn: start }, { label: 'לרשימת הסיומים', primary: true, go: 'learn/endgames' }]);
      } else {
        Sound.bad();
        status(`<b>לא הפעם.</b> ${text} לחצו "מחדש" – ונסו להיעזר בטיפים.`);
      }
    }
    function check() {
      const oppPawns = game.board.filter((p) => p === (opp === 'w' ? 'P' : 'p')).length;
      const myPawns = game.board.filter((p) => p === (me === 'w' ? 'P' : 'p')).length;
      const oppQueen = game.board.some((p) => p === (opp === 'w' ? 'Q' : 'q'));
      let win = false;
      if (eg.goal === 'mate') win = game.isCheckmate() && game.turn === opp;
      if (eg.goal === 'capture') win = oppPawns === 0;
      if (eg.goal === 'promote') {
        const last = game.history[game.history.length - 1];
        win = !!(last && last.promotion && !game.isStalemate() && !game.moves().some((m) => m.to === last.to));
      }
      if (eg.goal === 'hold') win = (game.isDraw() && !game.isCheckmate()) || (game.turn === me && myMoves() >= eg.holdMoves && !oppQueen && !game.isCheckmate());
      if (win) { finish(true, eg.goal === 'hold' ? 'הגנתם כמו מאסטר – העמדה תיקו.' : eg.goal === 'mate' ? 'מט! שלטתם בטכניקה.' : 'מכאן הניצחון כבר קל.'); return true; }
      let fail = '';
      if (eg.goal === 'hold' && oppQueen && game.turn === opp) fail = 'היריב הכתיר מלכה.';
      else if (game.isCheckmate()) fail = 'קיבלתם מט.';
      else if (game.isDraw()) fail = game.resultText() + '.';
      else if (eg.goal === 'promote' && myPawns === 0) fail = 'הרגלי שלכם נאכל.';
      else if (eg.goal === 'capture' && oppQueen) fail = 'הרגלי הוכתר.';
      if (fail) { finish(false, fail); return true; }
      return false;
    }
    async function reply() {
      busy = true; status('<span class="thinking">המחשב חושב</span>');
      const res = await think(game.fen(), { depth: 5, timeMs: 700, avoidPositions: game.positions });
      if (!alive) return;
      const m = res ? game.move({ from: res.from, to: res.to, promotion: res.promotion }) : null;
      busy = false;
      if (m) Sound.forMove(m, game);
      render(true);
      if (!check()) status();
    }
    function userMove(mv) {
      const m = game.move(mv);
      if (!m) return;
      Sound.forMove(m, game); render(!mv.dragged);
      if (!check()) reply();
    }
    $('#restart').onclick = start;
    $('#tip').onclick = () => { toast(eg.tips[tipIdx % eg.tips.length]); tipIdx++; };
    $('#hint').onclick = async () => {
      if (over || busy || game.turn !== me) return;
      busy = true; status('<span class="thinking">מחפש מהלך טוב</span>');
      const res = await think(game.fen(), { depth: 6, timeMs: 1200, avoidPositions: game.positions });
      busy = false; status();
      if (alive && res) board.setArrows([[res.from, res.to]]);
    };
    start();
  }

  // ================= חידות =================
  function puzzles() {
    const dp = dailyPuzzle(), dailyDone = !!progress.daily[today()];
    const filters = ['all', 'beginner', 'intermediate', 'advanced', 'expert'];
    const shown = PUZZLES.filter((x) => levelFilter === 'all' || x.level === levelFilter);
    const solved = Object.keys(progress.puzzles).length;
    shell({ tab: 'puzzles', title: 'חידות טקטיות' }, `
      <button class="daily-strip" data-go="daily"><span>📅</span><div><strong>חידת היום: ${esc(dp.name)}</strong><small>${dailyDone ? '✓ נפתרה היום' : 'בונוס <bdi dir="ltr">+25 XP</bdi>'}</small></div><span class="cc-arrow">‹</span></button>
      <p class="lead">בכל חידה יש מהלך מנצח – מט, זכייה בכלי או טקטיקה אחרת. חידה שנפתרת בניסיון הראשון מסומנת ב-✓ ונותנת נקודות. פתרתם ${solved}/${PUZZLES.length}.</p>
      <div class="chips">${filters.map((f) => `<button class="filter${f === levelFilter ? ' on' : ''}" data-f="${f}">${f === 'all' ? 'הכול' : LEVELS[f]}</button>`).join('')}</div>
      <div class="puzzle-grid">${shown.map((p) => `
        <button class="puzzle-card${progress.puzzles[p.id] ? ' done' : ''}" data-go="puzzle/${p.id}">
          <div class="pz-board" data-fen="${p.fen}"></div>
          <div class="pz-info"><strong>${esc(p.name)}</strong><small>${esc(p.theme)}</small>${levelChip(p.level)}</div>
          ${progress.puzzles[p.id] ? '<span class="lc-check">✓</span>' : ''}
        </button>`).join('')}</div>`);
    $$('.filter').forEach((b) => b.addEventListener('click', () => { levelFilter = b.dataset.f; puzzles(); }));
    $$('.pz-board').forEach((el) => { const b = new Board(el); b.interactive = false; const g = new Chess(el.dataset.fen); b.set(g, g.turn); });
  }
  function daily() { const p = dailyPuzzle(); puzzle(p.id, true); }
  function puzzle(id, isDaily) {
    const pz = PUZZLES.find((x) => x.id === id);
    if (!pz) return puzzles();
    let alive = true, busy = false, step = 0, game, failed = false;
    const me = pz.fen.split(' ')[1];
    cleanup = () => { alive = false; };
    const next = PUZZLES[PUZZLES.indexOf(pz) + 1];
    boardShell({ back: isDaily ? 'home' : 'puzzles', title: isDaily ? 'חידת היום' : pz.name }, `
      <div class="goal"><span>${me === 'w' ? '⚪' : '⚫'}</span><div><b>${me === 'w' ? 'הלבן' : 'השחור'} משחק ומנצח</b><small>${esc(pz.theme)} · ${LEVELS[pz.level]}</small></div></div>
      <div class="note" id="note"></div>
      <div class="controls"><button class="btn" id="restart">↺ מחדש</button><button class="btn" id="hint">💡 רמז</button><button class="btn" id="show">👁 פתרון</button>
      ${next && !isDaily ? `<button class="btn primary grow" data-go="puzzle/${next.id}">לחידה הבאה</button>` : ''}</div>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => t === me && !busy && step < pz.solution.length });
    const options = (st) => [].concat(pz.solution[st]);
    const clean = (s) => s.replace(/[+#]/g, '');
    function start() {
      game = new Chess(pz.fen); step = 0;
      $('#note').innerHTML = '<span class="prompt">התור שלכם. מצאו את המהלך הטוב ביותר!</span>';
      board.set(game, me); board.setArrows([]);
    }
    async function opponent() {
      busy = true;
      await new Promise((r) => setTimeout(r, 450));
      const san = pz.solution[step];
      let m;
      if (san === '*' || !game.clone().move(san)) {
        const res = await think(game.fen(), { depth: 4, timeMs: 600 });
        m = game.move({ from: res.from, to: res.to, promotion: res.promotion });
      } else m = game.move(san);
      if (!alive) return;
      step++; busy = false;
      Sound.forMove(m, game);
      board.set(game, null, { animate: true });
      $('#note').innerHTML = `היריב שיחק <b class="san">${m.san}</b>. <span class="prompt">מה המהלך הבא?</span>`;
    }
    function userMove(mv) {
      const test = game.clone(), made = test.move(mv);
      if (!made) return;
      // אם הפתרון הרשום הוא מט – חייבים לתת מט בפועל; וכל מט בצעד האחרון מתקבל
      const ok = options(step).some((s) => clean(s) === clean(made.san) && (!s.includes('#') || test.isCheckmate())) || (step === pz.solution.length - 1 && test.isCheckmate());
      if (!ok) {
        failed = true; Sound.bad(); shake(board);
        toast(`${made.san} – לא המהלך הנכון. נסו שוב`, 'bad');
        board.render();
        return;
      }
      const m = game.move(mv); step++;
      Sound.forMove(m, game);
      board.set(game, null, { animate: !mv.dragged }); board.setArrows([]);
      if (step < pz.solution.length) { opponent(); return; }
      Sound.good();
      let xp = 0;
      if (!failed && !progress.puzzles[pz.id]) { progress.puzzles[pz.id] = true; xp += 10; }
      if (isDaily && !progress.daily[today()]) { progress.daily[today()] = true; xp += 25; }
      save(); addXp(xp);
      $('#note').innerHTML = `<div class="success">✓ ${game.isCheckmate() ? 'מט! ' : ''}נכון!</div><p class="explain"><b>למה זה עובד:</b> ${esc(pz.explain)}</p>`;
    }
    $('#restart').onclick = start;
    $('#hint').onclick = () => { failed = true; toast(pz.hint || 'חפשו שח, אכילה או איום.'); };
    $('#show').onclick = () => {
      if (step >= pz.solution.length || game.turn !== me) return;
      failed = true;
      // הפתרון הראשון שחוקי כאן (ואם צריך מט – שבאמת נותן מט)
      let m = null;
      for (const o of options(step)) { const c = game.clone(), r = c.move(o); if (r && (!o.includes('#') || c.isCheckmate())) { m = r; break; } }
      if (!m && step === pz.solution.length - 1) m = game.moves().find((x) => x.san.endsWith('#')) || null;
      if (m) board.setArrows([[m.from, m.to]]);
    };
    start();
  }

  // ================= משחק נגד המחשב =================
  const LEVEL_OPTS = {
    1: { depth: 1, timeMs: 300, noise: 350 },
    2: { depth: 2, timeMs: 500, noise: 150 },
    3: { depth: 3, timeMs: 800, noise: 50 },
    4: { depth: 4, timeMs: 1200, noise: 0 },
    5: { depth: 7, timeMs: 2500, noise: 0 },
    6: { depth: 12, timeMs: 5000, noise: 0 },
  };
  const LEVEL_INFO = {
    1: ['מתחיל', 'עושה הרבה טעויות. מושלם לשיעורים הראשונים.'],
    2: ['קל', 'מכיר את החוקים, אבל מפספס דברים.'],
    3: ['בינוני', 'לא מוותר על כלים בחינם.'],
    4: ['חזק', 'רואה כמה מהלכים קדימה.'],
    5: ['מומחה', 'חושב לעומק – אתגר אמיתי.'],
    6: ['אלוף', 'חושב עד 5 שניות על כל מהלך. רק לאמיצים.'],
  };
  const GKEY = 'ca-game';
  const playPrefs = Object.assign({ color: 'w', level: 2 }, JSON.parse(localStorage.getItem('ca-play') || '{}'));
  function play() {
    const saved = JSON.parse(localStorage.getItem(GKEY) || 'null');
    shell({ tab: 'play', title: 'משחק נגד המחשב' }, `
      ${saved ? `<button class="continue-card" data-go="game"><span class="cc-icon">♟</span><span class="cc-body"><small>משחק פתוח</small><strong>להמשיך את המשחק (${saved.moves.length} מהלכים)</strong></span><span class="cc-arrow">‹</span></button>` : ''}
      <h2 class="section-title">בחרו צבע</h2>
      <div class="color-pick">${[['w', 'לבן', 'K'], ['b', 'שחור', 'k'], ['r', 'אקראי', null]].map(([c, n, p]) => `
        <button class="color-opt${playPrefs.color === c ? ' on' : ''}" data-c="${c}">${p ? Board.pieceSvg(p) : '<span class="rnd">?</span>'}<span>${n}</span></button>`).join('')}</div>
      <h2 class="section-title">בחרו רמה</h2>
      <div class="level-list">${[1, 2, 3, 4, 5, 6].map((l) => `
        <button class="level-opt${playPrefs.level === l ? ' on' : ''}" data-l="${l}"><span class="lvl-num">${l}</span><span class="row-main"><strong>${LEVEL_INFO[l][0]}</strong><small>${LEVEL_INFO[l][1]}</small></span></button>`).join('')}</div>
      <button class="btn primary big block" id="start">התחילו משחק חדש</button>
      <p class="muted small center">ניצחונות: ${progress.games.w} · תיקו: ${progress.games.d} · הפסדים: ${progress.games.l}</p>`);
    const persist = () => localStorage.setItem('ca-play', JSON.stringify(playPrefs));
    $$('[data-c]').forEach((b) => b.addEventListener('click', () => { playPrefs.color = b.dataset.c; persist(); $$('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
    $$('[data-l]').forEach((b) => b.addEventListener('click', () => { playPrefs.level = +b.dataset.l; persist(); $$('[data-l]').forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#start').onclick = () => {
      const color = playPrefs.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : playPrefs.color;
      localStorage.setItem(GKEY, JSON.stringify({ color, level: playPrefs.level, moves: [] }));
      location.hash = 'game';
    };
  }

  const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  function gameView() {
    const st = JSON.parse(localStorage.getItem(GKEY) || 'null');
    if (!st) { location.replace('#play'); return; }
    let alive = true, busy = false, over = false;
    const game = new Chess();
    st.moves.forEach((s) => game.move(s));
    cleanup = () => { alive = false; };
    const youColor = st.color, cpuColor = youColor === 'w' ? 'b' : 'w';
    const bar = (who) => `<div class="player-bar" id="bar-${who}"><span class="avatar">${who === 'cpu' ? '🤖' : '🙂'}</span><span class="pname">${who === 'cpu' ? 'מחשב · ' + LEVEL_INFO[st.level][0] : 'אתם'}</span><span class="captured" id="cap-${who}"></span></div>`;
    boardShell({ back: 'play', title: 'משחק', above: bar('cpu'), below: bar('you') }, `
      <div class="note" id="note"></div>
      <div class="moves tall" id="moves"></div>
      <div class="controls">
        <button class="btn" id="undo">↶ בטל מהלך</button><button class="btn" id="hint">💡 רמז</button>
        <button class="btn" id="flip">⇅ סובב</button><button class="btn" id="resign">🏳️ כניעה</button>
      </div>
      <button class="btn primary block" id="new">משחק חדש</button>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => t === youColor && !busy && !over });
    const persist = () => { if (!over) localStorage.setItem(GKEY, JSON.stringify(Object.assign(st, { moves: game.history.map((m) => m.san) }))); };
    function captured() {
      const count = { w: {}, b: {} };
      const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
      for (const p of game.board) if (p) { const c = Chess.colorOf(p), t = p.toLowerCase(); count[c][t] = (count[c][t] || 0) + 1; }
      let mat = { w: 0, b: 0 };
      const lost = { w: '', b: '' };
      for (const c of ['w', 'b']) for (const t of ['q', 'r', 'b', 'n', 'p']) {
        const miss = Math.max(0, start[t] - (count[c][t] || 0));
        for (let k = 0; k < miss; k++) lost[c] += Board.pieceSvg(c === 'w' ? t.toUpperCase() : t);
        mat[c] += (count[c][t] || 0) * VALUES[t];
      }
      const diff = mat[youColor] - mat[cpuColor];
      $('#cap-you').innerHTML = lost[cpuColor] + (diff > 0 ? `<b>+${diff}</b>` : '');
      $('#cap-cpu').innerHTML = lost[youColor] + (diff < 0 ? `<b>+${-diff}</b>` : '');
      $('#bar-cpu').classList.toggle('turn', game.turn === cpuColor && !over);
      $('#bar-you').classList.toggle('turn', game.turn === youColor && !over);
    }
    function status() {
      const note = $('#note');
      if (game.isGameOver()) {
        if (!over) {
          over = true;
          localStorage.removeItem(GKEY);
          if (game.isCheckmate()) {
            const youWon = game.turn === cpuColor;
            progress.games[youWon ? 'w' : 'l']++; save();
            if (youWon) { Sound.good(); addXp(st.level * 15); celebrate('🏆', 'ניצחתם!', `ניצחתם את המחשב ברמת <b>${LEVEL_INFO[st.level][0]}</b>.`, [{ label: 'משחק חדש', primary: true, go: 'play' }, { label: 'לנתח את הלוח' }]); }
            else { Sound.bad(); celebrate('🤖', 'המחשב ניצח', 'לא נורא – כל הפסד הוא שיעור. נסו רמה קלה יותר או חזרו על השיעורים.', [{ label: 'משחק חדש', primary: true, go: 'play' }, { label: 'לראות את הלוח' }]); }
          } else { progress.games.d++; save(); addXp(st.level * 5); }
        }
        note.innerHTML = `<b>${game.resultText()}</b>`;
      } else if (busy) note.innerHTML = '<span class="thinking">המחשב חושב</span>';
      else note.innerHTML = game.inCheck() ? '<b class="warn">שח!</b> התור שלכם – הצילו את המלך.' : 'התור שלכם.';
      captured();
    }
    function render(anim) {
      board.set(game, null, { animate: anim }); board.setArrows([]);
      const mv = $('#moves'); mv.innerHTML = moveListHtml(game); mv.scrollTop = mv.scrollHeight;
      status();
    }
    async function computer() {
      if (game.isGameOver() || game.turn !== cpuColor || over) return;
      busy = true; status();
      const fenAt = game.fen();
      const res = await think(fenAt, Object.assign({ avoidPositions: game.positions }, LEVEL_OPTS[st.level]));
      if (!alive || game.fen() !== fenAt) return;
      const m = res ? game.move({ from: res.from, to: res.to, promotion: res.promotion }) : null;
      busy = false; if (m) Sound.forMove(m, game);
      persist(); render(true);
    }
    function userMove(mv) {
      const m = game.move(mv);
      if (!m) return;
      Sound.forMove(m, game); persist(); render(!mv.dragged); computer();
    }
    $('#new').onclick = () => { location.hash = 'play'; };
    $('#flip').onclick = () => board.flip();
    $('#undo').onclick = () => {
      if (busy || over || !game.history.length) return;
      game.undo();
      if (game.turn !== youColor && game.history.length) game.undo();
      persist(); render();
      if (game.turn === cpuColor) computer();
    };
    $('#hint').onclick = async () => {
      if (busy || over || game.turn !== youColor) return;
      busy = true; $('#note').innerHTML = '<span class="thinking">מחפש מהלך טוב</span>';
      const res = await think(game.fen(), { depth: 5, timeMs: 1200 });
      busy = false; if (!alive) return;
      status(); if (res) board.setArrows([[res.from, res.to]]);
    };
    $('#resign').onclick = () => {
      if (over) return;
      celebrate('🏳️', 'להיכנע?', 'המשחק ייספר כהפסד.', [{ label: 'כן, להיכנע', fn: () => { over = true; busy = false; progress.games.l++; save(); localStorage.removeItem(GKEY); $('#note').innerHTML = '<b>נכנעתם.</b> לחצו "משחק חדש" כדי לנסות שוב.'; captured(); } }, { label: 'להמשיך לשחק', primary: true }]);
    };
    board.set(game, youColor);
    render();
    computer();
  }

  // ================= פרופיל והגדרות =================
  function profile() {
    const r = rankInfo(), cnt = (o) => Object.keys(o).length;
    const g = progress.games, total = g.w + g.d + g.l;
    const toggle = (k, label, desc) => `<label class="setting-row"><span><strong>${label}</strong><small>${desc}</small></span><input type="checkbox" class="switch" data-k="${k}" ${settings[k] ? 'checked' : ''}></label>`;
    const themes = [['green', 'ירוק'], ['wood', 'עץ'], ['blue', 'כחול'], ['gray', 'אפור']];
    shell({ tab: 'profile', title: 'פרופיל' }, `
      <section class="hero-card center">
        <div class="avatar-big">♞</div>
        <div class="rank-name">${r.name}</div>
        <div class="muted small">דרגה ${r.level} מתוך ${RANKS.length} · <bdi dir="ltr">${progress.xp} XP</bdi></div>
        <div class="bar"><span style="width:${r.pct}%"></span></div>
      </section>
      <section class="stats">
        <div><b>🔥 ${progress.streak.count}</b><small>ימים ברצף</small></div>
        <div><b>${cnt(progress.lessons)}/${LESSONS.length}</b><small>שיעורים</small></div>
        <div><b>${cnt(progress.puzzles)}/${PUZZLES.length}</b><small>חידות</small></div>
        <div><b>${cnt(progress.openings)}/${OPENINGS.length}</b><small>פתיחות</small></div>
        <div><b>${cnt(progress.endgames)}/${ENDGAMES.length}</b><small>סיומים</small></div>
        <div><b>${total ? Math.round((g.w / total) * 100) : 0}%</b><small>ניצחונות (${g.w}/${total})</small></div>
      </section>
      <h2 class="section-title">הגדרות</h2>
      <section class="settings">
        ${toggle('sound', 'צלילים', 'צליל לכל מהלך, אכילה ושח')}
        ${toggle('showLegal', 'הצגת מהלכים אפשריים', 'נקודות על המשבצות שהכלי יכול לזוז אליהן')}
        ${toggle('coords', 'אותיות ומספרים על הלוח', 'שמות המשבצות (a–h, 1–8)')}
        <div class="setting-row col"><span><strong>צבעי הלוח</strong></span><div class="swatches">${themes.map(([k, n]) => `<button class="swatch sw-${k}${settings.boardTheme === k ? ' on' : ''}" data-theme-b="${k}" title="${n}"><i></i><i></i><i></i><i></i></button>`).join('')}</div></div>
        <div class="setting-row col"><span><strong>מצב תצוגה</strong></span><div class="segmented small">${[['auto', 'אוטומטי'], ['light', 'בהיר'], ['dark', 'כהה']].map(([k, n]) => `<button class="${settings.theme === k ? 'on' : ''}" data-theme-m="${k}">${n}</button>`).join('')}</div></div>
      </section>
      <section class="settings">
        <button class="link-row" data-go="guide">📖 מדריך לאפליקציה</button>
        <button class="link-row" data-go="welcome">👋 להציג שוב את מסך הפתיחה</button>
        <button class="link-row danger" id="reset">🗑️ איפוס כל ההתקדמות</button>
      </section>
      <p class="muted small center">אקדמיית שחמט · גרסה 3.0 · עובדת גם בלי אינטרנט</p>`);
    $$('.switch').forEach((s) => s.addEventListener('change', () => window.Settings.set(s.dataset.k, s.checked)));
    $$('[data-theme-b]').forEach((b) => b.addEventListener('click', () => { window.Settings.set('boardTheme', b.dataset.themeB); profile(); }));
    $$('[data-theme-m]').forEach((b) => b.addEventListener('click', () => { window.Settings.set('theme', b.dataset.themeM); profile(); }));
    $('#reset').onclick = () => celebrate('⚠️', 'לאפס הכול?', 'כל השיעורים, החידות, הכוכבים והנקודות יימחקו. אי אפשר לבטל את זה.', [
      { label: 'כן, לאפס', fn: () => { progress = blank(); progress.onboarded = true; progress.migrated = true; save(); localStorage.removeItem(GKEY); profile(); toast('ההתקדמות אופסה'); } },
      { label: 'ביטול', primary: true }]);
  }

  // ================= מדריך =================
  function guide() {
    const sec = (icon, title, html) => `<details class="guide-sec"><summary><span>${icon}</span>${title}</summary><div>${html}</div></details>`;
    shell({ back: 'profile', title: 'מדריך לאפליקציה' }, `<div class="guide">
      <p class="lead">כל מה שצריך לדעת על האפליקציה. לחצו על נושא כדי לפתוח אותו.</p>
      ${sec('👆', 'איך מזיזים כלים', '<p>לוחצים על כלי שלכם – הוא מסומן, ונקודות מופיעות על המשבצות שהוא יכול לזוז אליהן (עיגול = אכילה). לוחצים על המשבצת הרצויה. אפשר גם לגרור את הכלי.</p><p>כשרגלי מגיע לשורה האחרונה – נפתח חלון לבחירת הכלי החדש.</p>')}
      ${sec('🎓', 'שיעורים – לכל הרמות', `<p>${LESSONS.length} שיעורים, מחולקים ל-6 מסלולים:</p><ul>${window.LESSON_TRACKS.map((t) => `<li><b>${t.name}</b> (${LEVELS[t.level]}) – ${t.desc}</li>`).join('')}</ul><p>בחלק מהשלבים יש <b>משימה</b>: צריך לבצע מהלך על הלוח כדי להמשיך. כל שיעור שהושלם נותן 20 נקודות. מי שכבר יודע לשחק יכול לדלג ישר למסלול שמתאים לו.</p>`)}
      ${sec('📶', 'הרמות', '<p>כל התוכן מסומן ב-4 רמות: <b>מתחילים</b> (חוקים ורעיונות בסיסיים), <b>בינוניים</b> (טקטיקה ודפוסי מט), <b>מתקדמים</b> (אסטרטגיה ותורת הסיומים) ו<b>מומחים</b> (פתיחות עמוקות, קומבינציות היסטוריות וטכניקות קשות). בכל רשימה אפשר לסנן לפי רמה.</p><p>המחשב משחק ב-6 רמות, מ"מתחיל" ועד "אלוף".</p>')}
      ${sec('♜', 'פתיחות', '<p>הפתיחה היא תחילת המשחק. לכל פתיחה שני מצבים:</p><ul><li><b>לימוד</b> – עוברים מהלך-מהלך. החץ הירוק מראה מה יקרה, וההסבר אומר למה.</li><li><b>תרגול</b> – אתם משחקים את המהלכים שלכם, והמחשב משחק את הצד השני. 0 טעויות = 3 כוכבים.</li></ul><p>רמז בתרגול נספר כטעות.</p>')}
      ${sec('♚', 'סיומים', '<p>עמדות מסוף המשחק שכל שחקן צריך להכיר. יש שני סוגים:</p><ul><li><b>תקיפה</b> – לתת מט, להכתיר רגלי או לעצור רגלי של היריב.</li><li><b>הגנה</b> – המחשב תוקף, ואתם צריכים להחזיק מעמד מספר מהלכים בלי להפסיד.</li></ul><p>"טיפ" נותן הסבר על השיטה, "רמז" מראה מהלך טוב.</p>')}
      ${sec('🧩', 'חידות', '<p>בכל חידה יש מהלך מנצח. כשתמצאו אותו, היריב יגיב (אם צריך) ותמשיכו עד הסוף. אחרי הפתרון מופיע הסבר: <b>למה זה עובד</b>.</p><p>חידה שנפתרת בניסיון הראשון בלי רמזים מסומנת ב-✓. כל יום יש <b>חידת יום</b> עם בונוס.</p>')}
      ${sec('♛', 'משחק נגד המחשב', '<p>בוחרים צבע ורמה (1 עד 5). אפשר לבטל מהלך, לבקש רמז ולסובב את הלוח. המשחק נשמר אוטומטית – אפשר לסגור ולחזור אליו.</p><p>בפסים שמעל ומתחת ללוח רואים את הכלים שנאכלו ומי מוביל בחומר (+3 = יתרון של 3 נקודות).</p>')}
      ${sec('🏆', 'נקודות, דרגות ורצף', '<p>מקבלים נקודות ניסיון (XP): שיעור 20, כוכב בפתיחה 10, סיום 30, חידה 10, חידת היום 25, ניצחון 15 כפול הרמה.</p><p>הדרגות: ' + RANKS.map((r) => r[1]).join(' ← ') + '.</p><p>🔥 הרצף סופר כמה ימים ברציפות צברתם נקודות.</p>')}
      ${sec('📱', 'התקנה בטלפון', '<p><b>אנדרואיד (Chrome):</b> תפריט ⋮ ← "הוספה למסך הבית" / "התקנת אפליקציה".</p><p><b>אייפון (Safari):</b> כפתור השיתוף ← "הוסף למסך הבית".</p><p>אחרי ההתקנה האפליקציה נפתחת במסך מלא ועובדת גם בלי אינטרנט.</p>')}
      ${sec('⚙️', 'הגדרות ופרטיות', '<p>בפרופיל אפשר לכבות צלילים, לשנות צבעי לוח ולעבור למצב כהה.</p><p>כל ההתקדמות נשמרת רק במכשיר שלכם – אין הרשמה ואין שליחת מידע.</p>')}
      ${sec('📝', 'כתיב שחמט – איך קוראים מהלכים', '<p>כל מהלך נכתב באות של הכלי ושם המשבצת: <b>K</b> מלך, <b>Q</b> מלכה, <b>R</b> צריח, <b>B</b> רץ, <b>N</b> פרש, ולרגלי אין אות.</p><ul><li><b>Nf3</b> – פרש זז ל-f3</li><li><b>e4</b> – רגלי זז ל-e4</li><li><b>x</b> – אכילה (Bxc6)</li><li><b>+</b> שח, <b>#</b> מט</li><li><b>O-O</b> הצרחה קצרה, <b>O-O-O</b> ארוכה</li><li><b>=Q</b> – הכתרה למלכה</li></ul>')}
    </div>`);
  }

  // ================= הפעלה =================
  route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
