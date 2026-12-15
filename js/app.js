// אקדמיית שחמט – האפליקציה: ניווט, מסכים, התקדמות, הגדרות.
(function () {
  'use strict';
  const { LEVELS, OPENINGS, ENDGAMES, PUZZLES } = window.ChessData;
  const LESSONS = window.LESSONS;
  const Chess = window.Chess, Board = window.Board, Sound = window.Sound;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const app = $('#app');
  // גרסת הקבצים (מ-index.html) – מועברת גם למנוע שרץ ברקע
  const VQ = (/\?v=[^&]+/.exec((document.querySelector('script[src*="app.js"]') || {}).src || '') || [''])[0];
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
    worker = new Worker('js/engine-worker.js' + VQ);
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
  // onDismiss – נקרא כשסוגרים את החלון בלחיצה מחוצה לו (בלי לבחור כפתור)
  function celebrate(icon, title, html, buttons, onDismiss) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<div class="modal pop"><div class="modal-icon">${icon}</div><h2>${title}</h2><div class="modal-text">${html}</div>
      <div class="modal-actions">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''}" data-i="${i}">${b.label}</button>`).join('')}</div></div>`;
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b && e.target !== wrap) return;
      wrap.remove();
      if (!b && onDismiss) onDismiss();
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
  function moveListHtml(game, cur) {
    const hist = game.history;
    if (cur === undefined) cur = hist.length - 1;
    if (!hist.length) return '<span class="muted">עוד לא שוחקו מהלכים</span>';
    const parts = game.startFen.split(' ');
    const n0 = parseInt(parts[5] || '1', 10), blackFirst = parts[1] === 'b';
    let out = '';
    hist.forEach((m, i) => {
      const ply = i + (blackFirst ? 1 : 0);
      if (ply % 2 === 0) out += ` <span class="num">${n0 + ply / 2}.</span>`;
      else if (i === 0) out += `<span class="num">${n0}…</span>`;
      out += `<span class="mv${i === cur ? ' cur' : ''}" data-i="${i}">${m.san}</span> `;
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
    // משתמש ותיק שעוד לא בחר רמה – בוחר עכשיו (פעם אחת)
    if (progress.onboarded && !progress.level && ['home', 'learn', 'puzzles'].includes(name || 'home')) { levelView(); return; }
    const views = { home, learn, lesson, opening, endgame, puzzles, puzzle, daily, play, game: gameView, analysis, profile, guide, welcome, level: levelView, opguide: opGuide, surprise, rush, mine, mypz: (id) => (id ? puzzle(id, 'mine') : myPzList()) };
    (views[name] || home)(id);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) { e.preventDefault(); location.hash = b.dataset.go; }
  });

  // ================= רמה אישית: כל משתמש בוחר בהתחלה =================
  const LEVEL_META = {
    beginner: { icon: '🌱', who: 'עוד לא יודעים לשחק, או מכירים רק את החוקים', get: 'החוקים, איך הכלים זזים, מט ראשון ופתיחות פשוטות', cpu: 1 },
    intermediate: { icon: '🌿', who: 'יודעים לשחק, אבל מפסידים כלים ולא מכירים פתיחות', get: 'טקטיקה, דפוסי מט, פתיחות מרכזיות וסיומים בסיסיים', cpu: 3 },
    advanced: { icon: '🌳', who: 'משחקים הרבה ורוצים להבין תוכניות', get: 'אסטרטגיה, תורת הסיומים ופתיחות עמוקות יותר', cpu: 4 },
    expert: { icon: '🏆', who: 'שחקנים חזקים שרוצים אתגר אמיתי', get: 'חישוב, הקרבות, פתיחות של אלופים וסיומים קשים', cpu: 5 },
  };
  const levelCards = () => Object.keys(LEVEL_META).map((k) => `
    <button class="lvpick${progress.level === k ? ' on' : ''}" data-lv="${k}">
      <span class="lvpick-icon">${LEVEL_META[k].icon}</span>
      <span class="row-main"><strong>${LEVELS[k]}</strong><small>${LEVEL_META[k].who}</small><small class="lvpick-get">תלמדו: ${LEVEL_META[k].get}</small></span>
    </button>`).join('');
  function chooseLevel(k) {
    progress.level = k; progress.onboarded = true; save();
    levelFilter = k;
    playPrefs.level = LEVEL_META[k].cpu; localStorage.setItem('ca-play', JSON.stringify(playPrefs));
  }
  function levelView() {
    const first = !progress.level;
    shell({ back: first ? 'home' : 'profile', title: first ? 'מה הרמה שלכם?' : 'שינוי רמה' }, `
      <p class="lead">${first ? 'בחרו את הרמה שמתאימה לכם – האפליקציה תציג קודם את השיעורים, הפתיחות, הסיומים והחידות של הרמה הזו, והמחשב ישחק ברמה מתאימה.' : 'אפשר להחליף רמה בכל רגע. ההתקדמות שלכם נשמרת.'}</p>
      <div class="lvpick-list">${levelCards()}</div>
      <p class="muted small center">בכל רשימה אפשר גם לבחור "הכול" ולראות את התוכן של כל הרמות.</p>`);
    $$('[data-lv]').forEach((b) => b.addEventListener('click', () => {
      chooseLevel(b.dataset.lv);
      toast(`הרמה שלכם: ${LEVELS[b.dataset.lv]}`);
      location.hash = first && b.dataset.lv === 'beginner' ? 'lesson/board' : 'learn/basics';
    }));
  }
  const inMyLevel = (lv) => !progress.level || lv === progress.level;

  // ================= מסך פתיחה למשתמש חדש =================
  function welcome() {
    const slides = [
      { icon: '♞', title: 'ברוכים הבאים לאקדמיית שחמט', text: 'המקום ללמוד שחמט מאפס – או להשתפר אם אתם כבר משחקים. הכול בעברית, בלי הרשמה ובלי פרסומות, ועובד גם בלי אינטרנט.' },
      { icon: '📚', title: 'מה מחכה לכם כאן', text: '<b>שיעורים</b> – מהחוקים הבסיסיים ועד טקטיקה, אסטרטגיה ומושגים של מומחים.<br><b>פתיחות</b> – המהלכים הראשונים והרעיונות מאחוריהם.<br><b>סיומים</b> – איך מנצחים בסוף המשחק.<br><b>חידות</b> – אימון ראייה טקטית.<br><b>משחק</b> – נגד המחשב, ב-6 רמות.<br>הכול מחולק לרמות: מתחילים, בינוניים, מתקדמים ומומחים.' },
      { icon: '👆', title: 'איך מזיזים כלים', text: 'לוחצים על כלי – ומופיעות נקודות במקומות שהוא יכול לזוז אליהם. לוחצים על נקודה, וזהו. אפשר גם לגרור את הכלי עם האצבע או העכבר.' },
      { icon: '🏆', title: 'צוברים נקודות ודרגות', text: 'על כל שיעור, חידה וניצחון מקבלים נקודות ניסיון ועולים בדרגה – מטירון ועד רב-אמן. תרגלו כל יום כדי לשמור על הרצף 🔥' },
      { icon: '📶', title: 'מה הרמה שלכם?', text: 'בחרו – ונתאים לכם את השיעורים, הפתיחות, הסיומים, החידות ואת רמת המחשב. אפשר לשנות בכל רגע בפרופיל.', pick: true },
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
          ${last ? `<div class="lvpick-list">${levelCards()}</div>`
            : `<button class="btn primary big" id="w-next">הבא</button>${i === 0 ? '' : '<button class="btn ghost" id="w-skip">דלגו</button>'}`}
        </div></main>`;
      app.querySelector('.welcome').classList.toggle('picking', last);
      if ($('#w-next')) $('#w-next').onclick = () => { i++; render(); };
      if ($('#w-skip')) $('#w-skip').onclick = () => { i = slides.length - 1; render(); };
      $$('[data-lv]').forEach((b) => b.addEventListener('click', () => {
        chooseLevel(b.dataset.lv);
        location.hash = b.dataset.lv === 'beginner' ? 'lesson/board' : 'home';
      }));
    };
    render();
  }

  // ================= בית =================
  function nextThing() {
    const trackLv = (l) => (window.LESSON_TRACKS.find((t) => t.id === l.track) || {}).level;
    // קודם מה שבתוך הרמה שלי, ואחר כך כל השאר
    for (const mine of [true, false]) {
      const ok = (lv) => !mine || inMyLevel(lv);
      const l = LESSONS.find((x) => !progress.lessons[x.id] && ok(trackLv(x)));
      if (l) return { go: 'lesson/' + l.id, kind: 'שיעור', name: l.name, icon: l.icon };
      const o = OPENINGS.find((x) => !progress.openings[x.id] && ok(x.level));
      if (o) return { go: 'opening/' + o.id, kind: 'פתיחה', name: o.name, icon: '♜' };
      const e = ENDGAMES.find((x) => !progress.endgames[x.id] && ok(x.level));
      if (e) return { go: 'endgame/' + e.id, kind: 'סיום', name: e.name, icon: '♚' };
      const p = PUZZLES.find((x) => !progress.puzzles[x.id] && ok(x.level));
      if (p) return { go: 'puzzle/' + p.id, kind: 'חידה', name: p.name, icon: '🧩' };
    }
    return { go: 'play', kind: 'משחק', name: 'שחקו נגד המחשב ברמה גבוהה יותר', icon: '♛' };
  }
  const dailyPuzzle = () => PUZZLES[Math.floor(Date.now() / 864e5) % PUZZLES.length];
  function home() {
    const r = rankInfo(), nx = nextThing(), dp = dailyPuzzle(), dailyDone = !!progress.daily[today()];
    const h = new Date().getHours();
    const greet = h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
    const cnt = (o) => Object.keys(o).length;
    shell({ tab: 'home', title: 'אקדמיית שחמט', action: `<span class="streak" title="ימים ברצף">🔥 ${progress.streak.count}</span>` }, `
      <div class="home-grid"><div class="col">
      <section class="hero-card">
        <div class="hero-top"><div><div class="muted small">${greet}!</div><div class="rank-name">${r.name}</div></div><div class="xp-badge"><bdi dir="ltr">${progress.xp} XP</bdi></div></div>
        ${progress.level ? `<button class="my-level" data-go="level">${LEVEL_META[progress.level].icon} הרמה שלי: <b>${LEVELS[progress.level]}</b> <span class="muted">· שינוי</span></button>` : ''}
        <div class="bar"><span style="width:${r.pct}%"></span></div>
        <div class="muted small">${r.next ? `עוד ${r.toNext} נקודות לדרגת <b>${r.next}</b>` : 'הגעתם לדרגה הגבוהה ביותר!'}</div>
      </section>
      <section class="qa-grid">
        <button class="qa qa-next" data-go="${nx.go}"><span class="qa-ico">${nx.icon}</span><small>להמשיך · ${nx.kind}</small><strong>${esc(nx.name)}</strong></button>
        <button class="qa qa-play" data-go="play"><span class="qa-ico">♛</span><strong>משחק נגד המחשב</strong><small>${progress.games.w} נ׳ · ${progress.games.d} ת׳ · ${progress.games.l} ה׳</small></button>
        <button class="qa qa-mine" data-go="mine"><span class="qa-ico">🌐</span><strong>הסגנון שלי</strong><small>חברו את החשבון שלכם וקבלו ניתוח סגנון</small></button>
        <button class="qa qa-rush" data-go="rush"><span class="qa-ico">🔥</span><strong>רצף חידות</strong><small>השיא שלכם: ${progress.rushBest || 0}</small></button>
        <button class="qa qa-learn" data-go="learn/openings"><span class="qa-ico">📘</span><strong>פתיחות</strong><small>${OPENINGS.length} פתיחות עם מדריך מלא</small></button>
        <button class="qa qa-daily" data-go="surprise/random"><span class="qa-ico">🎲</span><strong>יריב מפתיע</strong><small>מה עושים כשיוצאים מהספר</small></button>
      </section>
      </div><div class="col">
      <section class="daily-card">
        <div class="daily-board" id="dailyBoard"></div>
        <div class="daily-body">
          <small class="muted">🧩 חידת היום</small>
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
      <button class="link-row" data-go="guide">📖 מדריך: איך משתמשים באפליקציה <span class="cc-arrow" style="margin-inline-start:auto;font-size:22px">‹</span></button>
      </div></div>`);
    function tile(go, svg, label) { return `<button class="tile" data-go="${go}">${svg}<span>${label}</span></button>`; }
    const b = new Board($('#dailyBoard'));
    b.interactive = false;
    const g = new Chess(dp.fen);
    b.set(g, dp.fen.split(' ')[1]);
  }

  // ================= למידה =================
  let learnTab = 'basics', levelFilter = progress.level || 'all', firstFilter = 'all';
  // סינון לפי רמה – הרמה שלי מסומנת בכוכב
  const levelChips = () => `<div class="chips">${['all', 'beginner', 'intermediate', 'advanced', 'expert'].map((f) => `<button class="filter${f === levelFilter ? ' on' : ''}" data-f="${f}">${f === 'all' ? 'הכול' : (f === progress.level ? '★ ' : '') + LEVELS[f]}</button>`).join('')}</div>`;
  function learn(sub) {
    if (sub) learnTab = sub;
    const filters = ['all', 'beginner', 'intermediate', 'advanced', 'expert'];
    const seg = `<div class="segmented">${[['basics', 'שיעורים'], ['openings', 'פתיחות'], ['endgames', 'סיומים']].map(([k, v]) => `<button class="${k === learnTab ? 'on' : ''}" data-go="learn/${k}">${v}</button>`).join('')}</div>`;
    const filterBar = levelChips();
    let body = '';
    if (learnTab === 'basics') {
      const done = Object.keys(progress.lessons).length;
      let n = 0;
      const tracks = window.LESSON_TRACKS.filter((t) => levelFilter === 'all' || t.level === levelFilter);
      body = `<p class="lead">מסלול לימוד מלא – מהחוקים הראשונים ועד מושגים של מומחים. ${done}/${LESSONS.length} שיעורים הושלמו.</p>${filterBar}` +
        tracks.map((t) => {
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
      const isOp = learnTab === 'openings';
      const shown = items.filter((x) => (levelFilter === 'all' || x.level === levelFilter) && (!isOp || firstFilter === 'all' || firstOf(x) === firstFilter));
      const firsts = isOp ? ['all'].concat([...new Set(OPENINGS.map(firstOf))]) : [];
      const firstBar = isOp ? `<div class="chips">${firsts.map((f) => `<button class="ffilter${f === firstFilter ? ' on' : ''}" data-ff="${f}">${f === 'all' ? 'כל המהלכים הראשונים' : '<bdi dir="ltr">1.' + f + '</bdi>'}</button>`).join('')}</div>` : '';
      const lead = learnTab === 'openings'
        ? 'כל פתיחה מוסברת מהלך אחר מהלך. במצב <b>לימוד</b> קוראים את ההסברים, ובמצב <b>תרגול</b> משחקים אותה בעצמכם ומקבלים עד 3 כוכבים. לכל פתיחה יש גם <b>📘 מדריך מלא</b>: למה היא טובה, הרעיונות, ומה עושים כשהיריב יוצא מהספר.<button class="row og-princ" data-go="opguide/principles"><span class="row-icon">📏</span><span class="row-main"><strong>10 עקרונות הפתיחה</strong><small>עובדים בכל פתיחה – גם כשלא מכירים את המהלכים</small></span></button>'
        : 'עמדות סיום חשובות שמשחקים נגד המחשב. בחלקן אתם תוקפים (צריך לנצח), ובחלקן מגינים (צריך להחזיק תיקו).';
      const sub2 = (x) => learnTab === 'openings'
        ? (x.side === 'w' ? '⚪ משחקים בלבן' : '⚫ משחקים בשחור') + ` · ${x.vars.length + 1} קווים`
        : { mate: '🎯 לתת מט', promote: '♛ להכתיר רגלי', capture: '✋ לעצור רגלי', hold: '🛡️ להחזיק תיקו' }[x.goal] + ` · ${x.alts.length + 1} עמדות`;
      const doneMap = learnTab === 'openings' ? progress.openings : progress.endgames;
      body = `<p class="lead">${lead}</p>${filterBar}${firstBar}<div class="list">${shown.map((x) => `
        <button class="row" data-go="${learnTab === 'openings' ? 'opening' : 'endgame'}/${x.id}">
          <span class="row-thumb" data-thumb="${x.id}"></span>
          <span class="row-main"><strong>${esc(x.name)}</strong><small>${sub2(x)}</small></span>
          ${levelChip(x.level)}
          <span class="row-done">${doneMap[x.id] ? (typeof doneMap[x.id] === 'number' ? stars(doneMap[x.id]) : '<span class="check">✓</span>') : ''}</span>
        </button>`).join('') || '<p class="muted center">אין פריטים ברמה הזו</p>'}</div>`;
    }
    shell({ tab: 'learn', title: 'למידה' }, seg + body);
    $$('.filter').forEach((b) => b.addEventListener('click', () => { levelFilter = b.dataset.f; learn(); }));
    $$('.ffilter').forEach((b) => b.addEventListener('click', () => { firstFilter = b.dataset.ff; learn(); }));
    $$('.row-thumb').forEach((el) => { const isO = learnTab === 'openings'; const x = (isO ? OPENINGS : ENDGAMES).find((o) => o.id === el.dataset.thumb); if (!x) return; let g; if (isO) { g = new Chess(); for (const m of x.moves) { try { g.move(m.san); } catch (e) { break; } } } else g = new Chess(x.fen); const b = new Board(el); b.interactive = false; b.set(g, isO ? x.side : x.fen.split(' ')[1]); });
  }

  // ---------- מסך עם לוח ----------
  // הלוח מקבל את כל הגובה הפנוי: --chrome = כמה גובה תופס כל השאר (כותרת, פסים מעל ומתחת)
  // --bars = גובה הפסים שמעל/מתחת ללוח; --pmin = הגובה המינימלי שהחלונית צריכה בטלפון
  const MOVEBAR = `<div class="movebar">
        <button data-nav="first" aria-label="להתחלה">⏮</button><button data-nav="prev" aria-label="אחורה">◀</button>
        <div class="moves tall" id="moves"></div>
        <button data-nav="next" aria-label="קדימה">▶</button><button data-nav="last" aria-label="לסוף">⏭</button>
      </div>`;
  const wideLayout = () => matchMedia('(min-width: 900px), (min-aspect-ratio: 5/4) and (min-width: 560px)').matches;
  function boardShell(opts, panel) {
    const bars = (opts.above ? (opts.aboveH || 40) + 8 : 0) + (opts.below ? (opts.belowH || 40) + 8 : 0);
    shell(opts, `<div class="stage" style="--bars:${bars}px;--pmin:${opts.pmin || 190}px">
      <div class="board-col">${opts.above || ''}<div class="board-wrap">${opts.side || ''}<div id="board"></div></div>${opts.below || ''}</div>
      <section class="panel">${panel}</section></div>`);
    app.classList.add('fit');
    if (!wideLayout()) $$('details.about').forEach((d) => { d.open = false; });
    // רשימת המהלכים תמיד מראה את המהלך הנוכחי
    const mv = $('#moves');
    if (mv) new MutationObserver(() => {
      const c = $('.cur', mv);
      if (!c) { mv.scrollLeft = 0; return; }
      mv.scrollLeft = c.offsetLeft + c.offsetWidth - mv.clientWidth + 24;
      mv.scrollTop = c.offsetTop - mv.clientHeight / 2;
    }).observe(mv, { childList: true });
  }

  // ================= שיעור יסודות =================
  function lesson(id) {
    const L = LESSONS.find((x) => x.id === id);
    if (!L) return learn('basics');
    let i = 0, solved = false, game;
    boardShell({ back: 'learn/basics', title: L.name, above: '<div class="steps" id="steps"></div>', aboveH: 6, pmin: 186 }, `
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
  // ================= מדריך פתיחה: למה, רעיונות, תוכנית, ומה עושים כשהיריב יוצא מהספר =================
  function opGuide(id) {
    const P = window.OPENING_PRINCIPLES || [];
    const principlesHtml = `<ol class="principles">${P.map(([i, t, d]) => `<li><span class="pr-icon">${i}</span><div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ol>`;
    if (id === 'principles') {
      shell({ back: 'learn/openings', title: 'עקרונות הפתיחה' }, `<div class="opguide">
        <p class="lead">10 כללים שעובדים בכל פתיחה – גם כשהיריב משחק משהו שלא הכרתם. מי שזוכר אותם לא יפסיד בפתיחה.</p>
        ${principlesHtml}
        <div class="og-box"><b>🧩 ואיך בוחרים מהלך כשלא יודעים?</b><p>שאלו את עצמכם 3 שאלות, לפי הסדר: <b>1.</b> מה היריב מאיים? <b>2.</b> איזה כלי שלי עוד לא יצא? <b>3.</b> איזה מהלך מפתח אותו ושולט במרכז? – כמעט תמיד זה המהלך הנכון.</p></div>
        <button class="btn primary block" data-go="learn/openings">לרשימת הפתיחות</button></div>`);
      return;
    }
    const op = OPENINGS.find((o) => o.id === id);
    const g = window.OPENING_GUIDES && window.OPENING_GUIDES[id];
    if (!op || !g) return learn('openings');
    const first = op.moves.slice(0, 6).map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m.san).join(' ');
    const ul = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    shell({ back: 'opening/' + op.id, title: op.name }, `<div class="opguide">
      <p class="og-moves"><bdi dir="ltr">${first}…</bdi> · ${levelChip(op.level)} ${op.side === 'w' ? '⚪ משחקים בלבן' : '⚫ משחקים בשחור'}</p>
      <section class="og-sec"><h2>💡 למה הפתיחה הזו טובה?</h2><p>${esc(g.why)}</p></section>
      <section class="og-sec"><h2>🧠 הרעיונות המרכזיים</h2>${ul(g.ideas)}</section>
      <section class="og-sec"><h2>🗺️ מה עושים אחרי הפתיחה – התוכנית</h2>${ul(g.plan)}</section>
      <section class="og-sec"><h2>🧭 היריב שיחק משהו אחר? ככה מגיבים</h2>
        <div class="og-off">${g.offbook.map(([a, b]) => `<div class="og-if"><span class="og-q">אם ${esc(a)}</span><span class="og-a">← ${esc(b)}</span></div>`).join('')}</div>
        <p class="muted small">ובכל מקרה אחר: חזרו לעקרונות – מרכז, פיתוח, הצרחה, ובדקו מה היריב מאיים.</p><button class="btn block" data-go="surprise/${op.id}">🎲 לתרגל את זה: היריב יסטה מהספר ואתם תגיבו</button></section>
      <section class="og-sec"><h2>⚠️ טעויות נפוצות</h2>${ul(g.mistakes)}</section>
      <div class="og-box"><b>📌 לזכור במשפט אחד:</b><p>${esc(g.remember)}</p></div>
      <details class="og-sec"><summary><b>📏 10 עקרונות הפתיחה – עובדים בכל פתיחה</b></summary>${principlesHtml}</details>
      <div class="og-actions"><button class="btn primary" data-go="surprise/${op.id}">🎲 תרגול: יריב שיוצא מהספר</button><button class="btn" data-go="opening/${op.id}">📖 ללמוד את המהלכים</button><button class="btn" id="ogPlay">♟ לשחק אותה נגד המחשב</button></div>
    </div>`);
    $('#ogPlay').onclick = () => { playPrefs.start = 'o:' + op.id + ':-1'; playPrefs.color = op.side; playPrefs.mode = 'cpu'; localStorage.setItem('ca-play', JSON.stringify(playPrefs)); location.hash = 'play'; };
  }

  // ================= יריב מפתיע: היריב סוטה מהספר, ואתם משחקים לפי העקרונות =================
  const SP_ROUNDS = 4;
  const SP_GRADE = {
    best: { sym: '★', pts: 3, text: 'מצוין! זה בדיוק מה שהמחשב היה משחק.' },
    good: { sym: '✓', pts: 2, text: 'מהלך טוב.' },
    inacc: { sym: '?!', pts: 1, text: 'מהלך סביר, אבל היה טוב יותר:' },
    mistake: { sym: '✗', pts: 0, text: 'טעות – היריב מקבל יתרון. עדיף היה:' },
  };
  // מה המהלך עשה לפי עקרונות הפתיחה (הסבר קצר)
  function principleOf(m, g, ply) {
    const t = Chess.typeOf(m.piece), fromRank = m.from >> 3;
    const back = Chess.colorOf(m.piece) === 'w' ? 7 : 0;
    if (m.san.startsWith('O-O')) return '🏰 הצרחה – המלך בטוח והצריח נכנס למשחק.';
    if (g.isCheckmate()) return '🏆 מט!';
    if (m.captured) return '⚔️ אכילה – תמיד בודקים קודם אכילות ואיומים.';
    if ((t === 'n' || t === 'b') && fromRank === back) return '🐎 פיתוח כלי חדש – בדיוק לפי העקרונות.';
    if (t === 'p' && 'de'.includes(m.san[0])) return '🎯 שליטה במרכז.';
    if (t === 'q' && ply < 16) return '👑 זהירות עם יציאה מוקדמת של המלכה.';
    if (t === 'k') return '⚠️ מזיזים את המלך בלי הצרחה – בדרך כלל לא רצוי.';
    return '';
  }
  function surprise(id) {
    if (id === 'random') { const pool = OPENINGS.filter((o) => !progress.level || o.level === progress.level); const pk = (pool.length ? pool : OPENINGS)[Math.floor(Math.random() * (pool.length || OPENINGS.length))]; location.replace('#surprise/' + pk.id); return; }
    const op = OPENINGS.find((o) => o.id === id);
    if (!op) return learn('openings');
    const me = op.side, cpu = me === 'w' ? 'b' : 'w';
    const bare = (s) => s.replace(/[+#]/g, '');
    let alive = true, busy = true, game = new Chess(), results = [], pre = null, total = 0;
    cleanup = () => { alive = false; };
    boardShell({ back: 'opguide/' + op.id, title: '🎲 יריב מפתיע · ' + op.name, pmin: 250 }, `
      <div class="sp-score" id="spScore"></div>
      <div class="note sp-note" id="note"></div>
      <div class="controls"><button class="btn" data-go="opguide/${op.id}">📘 מדריך</button><button class="btn primary grow" id="again">🎲 הפתעה חדשה</button></div>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => t === me && !busy && results.length < SP_ROUNDS });
    const note = (h) => { $('#note').innerHTML = h; };
    const scoreBar = () => {
      $('#spScore').innerHTML = Array.from({ length: SP_ROUNDS }, (_, i) => {
        const r = results[i];
        return `<span class="sp-dot${r ? ' g-' + r : ''}">${r ? SP_GRADE[r].sym : i + 1}</span>`;
      }).join('') + `<span class="sp-pts">${total} נק׳</span>`;
    };
    const prep = () => { pre = { fen: game.fen(), p: think(game.fen(), { depth: 64, timeMs: 500 }) }; };
    // המהלך המפתיע: קודם מהלך "טבעי" מפתיחה אחרת בספר, אחרת מהלך של המחשב שאינו בספר
    async function deviation(bookSan) {
      const legal = game.moves().filter((m) => bare(m.san) !== bare(bookSan));
      const idx = bookIndex();
      const natural = legal.filter((m) => { const c = game.clone(); c.move(m.san); return idx.has(c.positionKey()); });
      if (natural.length && Math.random() < 0.6) return natural[Math.floor(Math.random() * natural.length)].san;
      for (let t = 0; t < 3; t++) {
        const r = await think(game.fen(), { depth: 3, timeMs: 400, noise: 90 });
        const m = r && legal.find((x) => x.from === r.from && x.to === r.to);
        if (m) return m.san;
      }
      const dev = legal.filter((m) => 'NB'.includes(m.san[0]));
      return (dev.length ? dev : legal)[Math.floor(Math.random() * (dev.length || legal.length))].san;
    }
    async function start() {
      busy = true; results = []; total = 0; board.setArrows([]);
      const lines = [-1].concat(op.vars.map((_, k) => k));
      const k = lines[Math.floor(Math.random() * lines.length)];
      const line = opLine(op, k);
      const cand = [];
      for (let i = me === 'w' ? 1 : 2; i < Math.min(line.length, 12); i++) if ((i % 2 ? 'b' : 'w') === cpu) cand.push(i);
      const at = cand[Math.floor(Math.random() * cand.length)];
      game = new Chess();
      for (let i = 0; i < at; i++) game.move(line[i]);
      board.set(game, me);
      scoreBar();
      note(`<b>${esc(op.name)}${k >= 0 ? ' · ' + esc(op.vars[k].name) : ''}</b> – עד כאן לפי הספר. <span class="thinking">היריב חושב</span>`);
      const san = await deviation(line[at]);
      await new Promise((r) => setTimeout(r, 500));
      if (!alive) return;
      const r = game.move(san);
      Sound.forMove(r, game);
      board.set(game, null, { animate: true });
      board.setArrows([[r.from, r.to, 'bad']]);
      note(`😮 <b>הפתעה!</b> במקום <span class="san">${line[at]}</span> של הספר, היריב שיחק <b class="san">${r.san}</b>.<br>עכשיו ${SP_ROUNDS} מהלכים שלכם לפי העקרונות: איום? פיתוח? מרכז? הצרחה?`);
      busy = false; prep();
    }
    async function userMove(mv) {
      const fenB = game.fen(), before = game.clone();
      const p = pre && pre.fen === fenB ? pre.p : think(fenB, { depth: 64, timeMs: 500 });
      const m = game.move(mv);
      if (!m) return;
      busy = true;
      Sound.forMove(m, game);
      board.set(game, null, { animate: !mv.dragged }); board.setArrows([]);
      note('<span class="thinking">בודקים את המהלך</span>');
      const over = game.isGameOver();
      const [b, a] = await Promise.all([p, over ? null : think(game.fen(), { depth: 64, timeMs: 500 })]);
      if (!alive) return;
      const bS = b ? b.score : 0, aS = a ? -a.score : game.isCheckmate() ? window.Engine.MATE : 0;
      const loss = Math.max(0, winPct(bS) - winPct(aS));
      const isBest = b && b.from === m.from && b.to === m.to;
      const gr = isBest || loss < 4 ? 'best' : loss < 10 ? 'good' : loss < 20 ? 'inacc' : 'mistake';
      results.push(gr); total += SP_GRADE[gr].pts; scoreBar();
      const bestMv = b && before.moves().find((x) => x.from === b.from && x.to === b.to);
      const why = principleOf(m, game, game.history.length);
      let html = `<b class="san">${m.san}</b> – <span class="g-${gr} sp-g">${SP_GRADE[gr].sym}</span> ${SP_GRADE[gr].text}${(gr === 'inacc' || gr === 'mistake') && bestMv ? ` <b class="san">${bestMv.san}</b>` : ''}${why ? `<br><small>${why}</small>` : ''}`;
      if ((gr === 'inacc' || gr === 'mistake') && bestMv) board.setArrows([[bestMv.from, bestMv.to, 'good']]);
      if (results.length >= SP_ROUNDS || over) { note(html); return finishSp(); }
      note(html + '<br><span class="thinking">היריב עונה</span>');
      await new Promise((r) => setTimeout(r, 900));
      if (!alive) return;
      const r = a && game.move({ from: a.from, to: a.to, promotion: a.promotion });
      if (r) { Sound.forMove(r, game); board.set(game, null, { animate: true }); }
      if (game.isGameOver()) { note(html); return finishSp(); }
      note(html + `<br>היריב ענה <b class="san">${r ? r.san : ''}</b>. המהלך שלכם (${results.length + 1}/${SP_ROUNDS}).`);
      busy = false; prep();
    }
    function finishSp() {
      busy = true;
      const max = SP_ROUNDS * 3, s = total >= max - 2 ? 3 : total >= max / 2 ? 2 : 1;
      progress.surprise = progress.surprise || {};
      const first = !progress.surprise[op.id];
      progress.surprise[op.id] = Math.max(progress.surprise[op.id] || 0, s);
      save(); addXp(total * 2 + (first ? 10 : 0));
      if (s === 3) Sound.good();
      setTimeout(() => {
        if (!alive) return;
        celebrate(s === 3 ? '🏆' : s === 2 ? '👍' : '📘', s === 3 ? 'הגבתם כמו אלופים!' : s === 2 ? 'יפה מאוד!' : 'צריך עוד תרגול',
          `${total}/${max} נקודות · ${stars(s)}<br>${s === 3 ? 'גם כשהיריב יצא מהספר – ידעתם מה לעשות.' : 'קראו במדריך את החלק "היריב שיחק משהו אחר?" ונסו שוב.'}`,
          [{ label: '🎲 עוד הפתעה', primary: true, fn: start }, { label: '📘 למדריך', go: 'opguide/' + op.id }]);
      }, 1100);
    }
    $('#again').onclick = () => { if (!busy || results.length >= SP_ROUNDS) start(); };
    start();
  }

  // ================= רצף חידות: כמה חידות ברצף בלי טעות =================
  let rushQ = null;
  function rush() {
    const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    rushQ = { list: [].concat(...['beginner', 'intermediate', 'advanced', 'expert'].map((lv) => shuffle(PUZZLES.filter((p) => p.level === lv)))), i: 0, score: 0 };
    puzzle(rushQ.list[0].id, 'rush');
  }
  function endRush(lastPz) {
    const sc = rushQ.score, best = progress.rushBest || 0, rec = sc > best;
    if (rec) { progress.rushBest = sc; save(); }
    addXp(sc * 3);
    celebrate('🔥', rec && sc ? 'שיא חדש!' : `רצף של ${sc}`, `פתרתם <b>${sc}</b> חידות ברצף${rushQ.i >= rushQ.list.length ? ' – את כולן!' : ''}.<br>השיא שלכם: <b>${Math.max(sc, best)}</b>${lastPz ? `<br><small class="muted">החידה האחרונה: ${esc(lastPz.name)} – החץ הירוק מראה את הפתרון.</small>` : ''}`,
      [{ label: '🔥 עוד רצף', primary: true, fn: () => { if (location.hash === '#rush') rush(); else location.hash = 'rush'; } }, { label: 'לחידות', go: 'puzzles' }]);
  }

  function opening(id) {
    const op = OPENINGS.find((o) => o.id === id);
    if (!op) return learn('openings');
    let mode = 'learn', idx = 0, mistakes = 0, busy = false, alive = true, game = new Chess();
    // קו ראשי (-1) או אחד הווריאנטים: מהלכי הקו הראשי עד נקודת הפיצול + מהלכי הווריאנט
    let lineIdx = -1, line = op.moves;
    progress.opLines = progress.opLines || {};
    const lineKey = (k) => op.id + ':' + k;
    const lineName = (k) => (k < 0 ? 'הקו הראשי' : op.vars[k].name);
    const lineOpts = () => [-1].concat(op.vars.map((_, k) => k)).map((k) => {
      const s = k < 0 ? progress.openings[op.id] : progress.opLines[lineKey(k)];
      return `<option value="${k}"${k === lineIdx ? ' selected' : ''}>${s ? '✓ ' : ''}${esc(lineName(k))}</option>`;
    }).join('');
    cleanup = () => { alive = false; };
    boardShell({ back: 'learn/openings', title: op.name, pmin: 248 }, `
      <div class="op-top"><div class="segmented small"><button class="on" data-m="learn">📖 לימוד</button><button data-m="practice">🎯 תרגול</button></div>
        ${op.vars.length ? `<select id="line" class="line-select" aria-label="בחירת קו">${lineOpts()}</select>` : ''}<button class="btn og-btn" data-go="opguide/${op.id}" title="המדריך המלא לפתיחה">📘 מדריך</button></div>
      <details class="about" open><summary>על הפתיחה</summary><p>${esc(op.intro)} <a class="og-link" href="#opguide/${op.id}">📘 מדריך מלא ←</a></p><p class="muted small">${levelChip(op.level)} ${op.side === 'w' ? 'אתם בלבן' : 'אתם בשחור'} · ${op.vars.length + 1} קווים – בחרו קו ברשימה שלמעלה</p></details>
      <div class="note" id="note"></div>
      <div class="moves" id="moves"></div>
      <div class="controls" id="controls"></div>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => mode === 'practice' && t === op.side && !busy });
    function setTo(n) { game = new Chess(); for (let k = 0; k < n; k++) game.move(line[k].san); idx = n; }
    function render(anim) {
      board.interactive = mode === 'practice';
      board.set(game, op.side, { animate: anim });
      $('#moves').innerHTML = moveListHtml(game);
      const note = $('#note');
      if (mode === 'learn') {
        const nxt = idx < line.length ? game.clone().move(line[idx].san) : null;
        board.setArrows(nxt ? [[nxt.from, nxt.to]] : []);
        const fork = lineIdx >= 0 && idx === op.vars[lineIdx].from ? `<b>כאן הקו מתפצל:</b> במקום ${op.moves[idx] ? `<span class="san">${op.moves[idx].san}</span> של הקו הראשי` : 'להמשיך כרגיל'} – ${esc(op.vars[lineIdx].name)}. ` : '';
        note.innerHTML = idx === 0 ? `<b>עמדת הפתיחה${lineIdx >= 0 ? ' · ' + esc(lineName(lineIdx)) : ''}.</b> החץ הירוק מראה את המהלך הבא. לחצו "הבא".`
          : fork + `<b class="san">${Math.ceil(idx / 2)}${idx % 2 ? '.' : '…'} ${line[idx - 1].san}</b> ${esc(line[idx - 1].note)}`;
        $('#controls').innerHTML = `<button class="btn" id="first" title="להתחלה">⏮</button><button class="btn" id="prev">הקודם</button>
          <button class="btn primary grow" id="next">${idx >= line.length ? 'עכשיו לתרגול 🎯' : 'הבא'}</button>`;
        $('#first').onclick = () => { setTo(0); render(); };
        $('#prev').onclick = () => { if (idx > 0) { setTo(idx - 1); render(); } };
        $('#next').onclick = () => {
          if (idx < line.length) { setTo(idx + 1); const m = game.history[game.history.length - 1]; Sound.forMove(m, game); render(true); } else switchMode('practice');
        };
      } else {
        board.setArrows([]);
        if (idx >= line.length) {
          const s = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
          const store = lineIdx < 0 ? progress.openings : progress.opLines, key = lineIdx < 0 ? op.id : lineKey(lineIdx);
          const prev = store[key] || 0;
          store[key] = Math.max(prev, s);
          if (lineIdx >= 0 && !progress.openings[op.id]) progress.openings[op.id] = s;
          save();
          if (s > prev) addXp((s - prev) * 10);
          note.innerHTML = `<b>סיימתם את הקו!</b> ${stars(s)}`;
          Sound.good();
          if ($('#line')) $('#line').innerHTML = lineOpts();
          const nextK = [-1].concat(op.vars.map((_, k) => k)).find((k) => k !== lineIdx && !(k < 0 ? progress.openings[op.id] : progress.opLines[lineKey(k)]));
          celebrate('⭐', 'כל הכבוד!', `שיחקתם את ${esc(op.name)} – ${esc(lineName(lineIdx))} ${mistakes ? `עם ${mistakes} טעויות` : 'בלי אף טעות'}.<br>${stars(s)}`,
            [{ label: 'שוב', fn: startPractice }].concat(nextK !== undefined
              ? [{ label: `לקו הבא: ${esc(lineName(nextK))}`, primary: true, fn: () => { setLine(nextK); switchMode('learn'); } }]
              : [{ label: 'לרשימת הפתיחות', primary: true, go: 'learn/openings' }]).concat([{ label: '🎲 יריב מפתיע', go: 'surprise/' + op.id }]));
        } else if (game.turn === op.side) {
          note.innerHTML = (idx > 0 ? `<b class="san">${line[idx - 1].san}</b> ${esc(line[idx - 1].note)}<br>` : '') + '<span class="prompt">התור שלכם – מה מהלך הפתיחה?</span>';
        }
        $('#controls').innerHTML = `<button class="btn" id="restart">↺ מההתחלה</button><button class="btn" id="hint">💡 רמז</button><span class="muted small grow end">טעויות: ${mistakes}</span>`;
        $('#restart').onclick = startPractice;
        $('#hint').onclick = () => {
          if (idx >= line.length || game.turn !== op.side) return;
          mistakes++;
          const m = game.clone().move(line[idx].san);
          board.setArrows([[m.from, m.to]]);
          toast(`המהלך: ${line[idx].san}`);
        };
      }
      $$('[data-m]').forEach((t) => t.classList.toggle('on', t.dataset.m === mode));
    }
    function autoPlay() {
      if (idx < line.length && game.turn !== op.side) {
        busy = true;
        setTimeout(() => {
          if (!alive) return;
          const m = game.move(line[idx].san); idx++; busy = false; Sound.forMove(m, game); render(true);
        }, 500);
      }
    }
    function startPractice() { setTo(0); mistakes = 0; render(); autoPlay(); }
    function switchMode(m) { mode = m; if (m === 'practice') startPractice(); else { setTo(0); render(); } }
    function userMove(mv) {
      const made = game.clone().move(mv);
      if (!made) return;
      if (made.san.replace(/[+#]/g, '') === line[idx].san.replace(/[+#]/g, '')) {
        const m = game.move(mv); idx++; Sound.forMove(m, game);
        render(!mv.dragged); autoPlay();
      } else {
        mistakes++; Sound.bad(); shake(board);
        toast(`${made.san} – לא המהלך של הפתיחה. נסו שוב`, 'bad');
        render();
      }
    }
    function setLine(k) {
      lineIdx = k;
      line = k < 0 ? op.moves : op.moves.slice(0, op.vars[k].from).concat(op.vars[k].moves);
      if ($('#line')) $('#line').innerHTML = lineOpts();
    }
    if ($('#line')) $('#line').onchange = (e) => { setLine(+e.target.value); switchMode(mode); };
    $$('[data-m]').forEach((t) => t.addEventListener('click', () => switchMode(t.dataset.m)));
    render();
  }

  // ================= סיום =================
  function endgame(id) {
    const eg = ENDGAMES.find((x) => x.id === id);
    if (!eg) return learn('endgames');
    let alive = true, busy = false, over = false, game, tipIdx = 0, pos = 0;
    const positions = [{ fen: eg.fen, tips: eg.tips }].concat(eg.alts);
    const tips = () => positions[pos].tips || eg.tips;
    const me = eg.fen.split(' ')[1], opp = me === 'w' ? 'b' : 'w';
    cleanup = () => { alive = false; };
    const goalText = { mate: 'לתת מט', promote: 'להכתיר רגלי למלכה בבטחה', capture: 'לאכול את הרגלי השחור לפני שיוכתר', hold: `להחזיק מעמד ${eg.holdMoves} מהלכים בלי להפסיד` }[eg.goal];
    boardShell({ back: 'learn/endgames', title: eg.name, pmin: 226 }, `
      <details class="about" open><summary>על העמדה</summary><p>${esc(eg.intro)}</p></details>
      <div class="goal"><span>🎯</span><div><b>המטרה: ${goalText}</b><small>אתם ב${me === 'w' ? 'לבן' : 'שחור'} · המחשב ${eg.goal === 'hold' ? 'תוקף' : 'מגן'}${positions.length > 1 ? ` · עמדה <b id="posn">1</b>/${positions.length}` : ''}</small></div></div>
      <div class="note" id="note"></div>
      <div class="moves" id="moves"></div>
      <div class="controls"><button class="btn" id="restart">↺ מחדש</button>${positions.length > 1 ? '<button class="btn" id="other">🔄 עמדה אחרת</button>' : ''}<button class="btn" id="tip">📘 טיפ</button><button class="btn" id="hint">💡 רמז</button></div>`);
    const board = new Board($('#board'), { onMove: userMove, canMove: (t) => t === me && !busy && !over });
    const myMoves = () => Math.ceil(game.history.length / 2);
    function start() { game = new Chess(positions[pos].fen); over = false; busy = false; tipIdx = 0; if ($('#posn')) $('#posn').textContent = pos + 1; status(); render(); }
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
        celebrate('🏆', 'הצלחתם!', text, [{ label: 'שוב', fn: start }].concat(positions.length > 1 ? [{ label: '🔄 עמדה אחרת', primary: true, fn: () => { pos = (pos + 1) % positions.length; start(); } }] : [{ label: 'לרשימת הסיומים', primary: true, go: 'learn/endgames' }]));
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
      const res = await think(game.fen(), { depth: 64, timeMs: 700, avoidPositions: game.positions });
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
    $('#tip').onclick = () => { const t = tips(); toast(t[tipIdx % t.length]); tipIdx++; };
    if ($('#other')) $('#other').onclick = () => { pos = (pos + 1) % positions.length; start(); toast(`עמדה ${pos + 1} מתוך ${positions.length}`); };
    $('#hint').onclick = async () => {
      if (over || busy || game.turn !== me) return;
      busy = true; status('<span class="thinking">מחפש מהלך טוב</span>');
      const res = await think(game.fen(), { depth: 64, timeMs: 1200, avoidPositions: game.positions });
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
      <button class="daily-strip rush-strip" data-go="rush"><span>🔥</span><div><strong>רצף חידות</strong><small>כמה חידות תפתרו ברצף בלי טעות? השיא שלכם: ${progress.rushBest || 0}</small></div><span class="cc-arrow">‹</span></button>
      <p class="lead">בכל חידה יש מהלך מנצח – מט, זכייה בכלי או טקטיקה אחרת. חידה שנפתרת בניסיון הראשון מסומנת ב-✓ ונותנת נקודות. פתרתם ${solved}/${PUZZLES.length}.</p>
      ${levelChips()}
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
  function puzzle(id, mode) {
    const isMine = mode === 'mine';
    const LIST = isMine ? myPuzzles() : PUZZLES;
    const pz = LIST.find((x) => x.id === id);
    if (!pz) return isMine ? myPzList() : puzzles();
    const isDaily = mode === true, isRush = mode === 'rush' && !!rushQ;
    let alive = true, busy = false, step = 0, game, failed = false;
    const me = pz.fen.split(' ')[1];
    cleanup = () => { alive = false; };
    const next = LIST[LIST.indexOf(pz) + 1];
    boardShell({ back: isDaily ? 'home' : isMine ? 'mypz' : 'puzzles', title: isRush ? `🔥 רצף חידות · ${rushQ.score}` : isDaily ? 'חידת היום' : isMine ? `🧩 מהמשחק שלכם · ${LIST.indexOf(pz) + 1}/${LIST.length}` : pz.name, pmin: isRush ? 180 : 172 }, `
      <div class="goal"><span>${me === 'w' ? '⚪' : '⚫'}</span><div><b>${isMine ? 'כאן טעיתם. מצאו מהלך טוב יותר' : (me === 'w' ? 'הלבן' : 'השחור') + ' משחק ומנצח'}</b><small>${isRush ? `חידה ${rushQ.i + 1} · ` : ''}${esc(pz.theme)}${isMine ? '' : ' · ' + LEVELS[pz.level]}</small></div></div>
      <div class="note" id="note"></div>
      ${isRush ? `<div class="controls"><span class="rush-info">🔥 ${rushQ.score} ברצף · שיא: ${progress.rushBest || 0}</span><button class="btn" id="giveup">🏳 לסיים</button></div>`
        : `<div class="controls"><button class="btn" id="restart">↺ מחדש</button><button class="btn" id="hint">💡 רמז</button><button class="btn" id="show">👁 פתרון</button>
      ${next && !isDaily ? `<button class="btn primary grow" data-go="${isMine ? 'mypz' : 'puzzle'}/${next.id}">לחידה הבאה</button>` : ''}</div>`}`);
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
        const res = await think(game.fen(), { depth: 64, timeMs: 600 });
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
      if (isMine) {
        if (ok || test.isCheckmate()) { mineSolved(mv, made); return; }
        if (clean(made.san) === clean(pz.played)) { failed = true; Sound.bad(); shake(board); toast(`${made.san} – זה בדיוק המהלך ששיחקתם במשחק. נסו משהו אחר`, 'bad'); board.render(); return; }
        // מהלך אחר – בודקים במנוע אם גם הוא טוב
        busy = true; board.render();
        $('#note').innerHTML = '<span class="thinking">בודקים את המהלך במנוע</span>';
        think(test.fen(), { depth: 64, timeMs: 450 }).then((r) => {
          if (!alive) return;
          busy = false;
          const sc = r ? -r.score : 0, tol = Math.max(90, Math.abs(pz.bestScore) * 0.3);
          if (sc >= pz.bestScore - tol && sc > pz.after + 60) { mineSolved(mv, made); return; }
          failed = true; Sound.bad(); shake(board);
          $('#note').innerHTML = `<b class="warn">${made.san} – לא מספיק טוב</b> (ההערכה: <bdi dir="ltr">${evTxt(sc)}</bdi>). <span class="prompt">נסו שוב!</span>`;
        });
        return;
      }
      if (!ok && isRush) {
        busy = true; Sound.bad(); shake(board); board.render();
        $('#note').innerHTML = `<b class="warn">${made.san} – לא נכון.</b> הרצף נגמר.`;
        showSolution();
        setTimeout(() => { if (alive) endRush(pz); }, 1200);
        return;
      }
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
      if (isRush) {
        rushQ.score++; rushQ.i++;
        $('#note').innerHTML = `<div class="success">✓ נכון! רצף: ${rushQ.score} 🔥</div>`;
        $('.appbar h1').textContent = `🔥 רצף חידות · ${rushQ.score}`;
        setTimeout(() => { if (!alive) return; if (rushQ.i >= rushQ.list.length) endRush(); else puzzle(rushQ.list[rushQ.i].id, 'rush'); }, 900);
        return;
      }
      $('#note').innerHTML = `<div class="success">✓ ${game.isCheckmate() ? 'מט! ' : ''}נכון!</div><p class="explain"><b>למה זה עובד:</b> ${esc(pz.explain)}</p>`;
    }
    function mineSolved(mv, made) {
      const m = game.move(mv); step = pz.solution.length;
      Sound.forMove(m, game); Sound.good();
      board.set(game, null, { animate: !mv.dragged }); board.setArrows([]);
      const sv = JSON.parse(localStorage.getItem(SOLVED_KEY) || '{}');
      if (!sv[pz.key]) { sv[pz.key] = 1; localStorage.setItem(SOLVED_KEY, JSON.stringify(sv)); if (!failed) addXp(5); }
      const alt = clean(made.san) !== clean(pz.best);
      $('#note').innerHTML = `<div class="success">✓ ${alt ? 'מהלך טוב!' : 'נכון!'}</div><p class="explain">${alt ? `גם <b class="san">${esc(pz.best)}</b> היה טוב – זו ההמלצה של המנוע. ` : ''}${pz.explain}</p>`;
    }
    if (isRush) $('#giveup').onclick = () => { if (!busy) { busy = true; showSolution(); endRush(pz); } };
    else {
      $('#restart').onclick = start;
      $('#hint').onclick = () => { failed = true; toast(pz.hint || 'חפשו שח, אכילה או איום.'); };
      $('#show').onclick = () => { failed = true; showSolution(); };
    }
    function showSolution() {
      if (step >= pz.solution.length || game.turn !== me) return;
      // הפתרון הראשון שחוקי כאן (ואם צריך מט – שבאמת נותן מט)
      let m = null;
      for (const o of options(step)) { const c = game.clone(), r = c.move(o); if (r && (!o.includes('#') || c.isCheckmate())) { m = r; break; } }
      if (!m && step === pz.solution.length - 1) m = game.moves().find((x) => x.san.endsWith('#')) || null;
      if (m) board.setArrows([[m.from, m.to]]);
    };
    start();
  }

  // ================= משחק: נגד המחשב / נגד חבר, שעון, ניווט במהלכים =================
  const LEVEL_OPTS = {
    1: { depth: 1, timeMs: 300, noise: 350 },
    2: { depth: 2, timeMs: 500, noise: 150 },
    3: { depth: 3, timeMs: 800, noise: 60 },
    4: { depth: 5, timeMs: 900, noise: 0 },
    5: { depth: 9, timeMs: 2000, noise: 0 },
    6: { depth: 64, timeMs: 5000, noise: 0 },
  };
  const LEVEL_INFO = {
    1: ['מתחיל', 'עושה הרבה טעויות. מושלם לשיעורים הראשונים.'],
    2: ['קל', 'מכיר את החוקים, אבל מפספס דברים.'],
    3: ['בינוני', 'לא מוותר על כלים בחינם.'],
    4: ['חזק', 'רואה כמה מהלכים קדימה.'],
    5: ['מומחה', 'חושב לעומק – אתגר אמיתי.'],
    6: ['אלוף', 'חושב עד 5 שניות על כל מהלך. רק לאמיצים.'],
  };
  const TIME_CONTROLS = [['0', 'בלי שעון'], ['1+0', 'דקה'], ['3+2', '3+2'], ['5+0', '5 דק׳'], ['10+0', '10 דק׳'], ['15+10', '15+10'], ['30+0', '30 דק׳']];
  const parseTC = (tc) => { if (!tc || tc === '0') return null; const [m, inc] = tc.split('+').map(Number); return { base: m * 60000, inc: (inc || 0) * 1000 }; };
  function fmtClock(ms) {
    ms = Math.max(0, ms);
    if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1);
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  const sideName = (c) => (c === 'w' ? 'לבן' : 'שחור');

  function pgnOf(game, headers) {
    const h = Object.assign({ Event: 'Chess Academy', Date: today().replace(/-/g, '.'), White: '?', Black: '?', Result: '*' }, headers);
    if (game.startFen !== Chess.START_FEN) { h.SetUp = '1'; h.FEN = game.startFen; }
    const parts = game.startFen.split(' ');
    const n0 = parseInt(parts[5] || '1', 10), bf = parts[1] === 'b';
    let body = '';
    game.history.forEach((m, i) => {
      const ply = i + (bf ? 1 : 0);
      if (ply % 2 === 0) body += (n0 + ply / 2) + '. ';
      else if (i === 0) body += n0 + '... ';
      body += m.san + ' ';
    });
    return Object.entries(h).map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + body + h.Result;
  }
  function copyText(text, msg) {
    const fallback = () => askText('העתיקו את הטקסט', text, true);
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => toast(msg || 'הועתק ✓'), fallback);
    else fallback();
  }
  // חלון עם תיבת טקסט (להדבקה או להעתקה)
  function askText(title, value, readOnly) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'modal-back';
      wrap.innerHTML = `<div class="modal pop"><div class="modal-title">${title}</div>
        <textarea class="textarea" spellcheck="false" ${readOnly ? 'readonly' : 'placeholder="הדביקו כאן FEN או PGN"'}>${esc(value || '')}</textarea>
        <div class="modal-actions">${readOnly ? '<button class="btn primary" data-a="close">סגירה</button>' : '<button class="btn primary" data-a="ok">טעינה</button><button class="btn" data-a="close">ביטול</button>'}</div></div>`;
      const ta = $('textarea', wrap);
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-a]');
        if (!b && e.target !== wrap) return;
        wrap.remove();
        resolve(b && b.dataset.a === 'ok' ? ta.value : null);
      });
      document.body.appendChild(wrap);
      if (readOnly) { ta.focus(); ta.select(); } else ta.focus();
    });
  }
  // קורא FEN או PGN; מחזיר משחק חדש או הודעת שגיאה
  function parseGameText(t) {
    t = (t || '').trim();
    if (!t) return { error: 'לא הודבק כלום' };
    const fenRe = /^\s*([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+(\s+[wb])?/;
    const valid = (g) => {
      const kings = g.board.filter((p) => p === 'K').length + ':' + g.board.filter((p) => p === 'k').length;
      if (kings !== '1:1') return 'בעמדה חייב להיות מלך אחד לכל צד';
      if (g.inCheck(g.turn === 'w' ? 'b' : 'w')) return 'הצד שלא בתור נמצא בשח – העמדה לא חוקית';
      return null;
    };
    if (fenRe.test(t) && !t.includes('[')) {
      const g = new Chess(t.split('\n')[0]);
      const err = valid(g);
      return err ? { error: err } : { game: g };
    }
    const fenTag = t.match(/\[FEN\s+"([^"]+)"\]/);
    const g = new Chess(fenTag ? fenTag[1] : undefined);
    if (fenTag) { const err = valid(g); if (err) return { error: err }; }
    let body = t.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    let prev; do { prev = body; body = body.replace(/\([^()]*\)/g, ' '); } while (body !== prev);
    body = body.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ');
    const tokens = body.split(/\s+/).filter(Boolean);
    let n = 0;
    for (const tok of tokens) {
      const san = tok.replace(/[!?]+/g, '').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
      if (!g.move(san)) return n ? { game: g, warn: `נטענו ${n} מהלכים; המהלך "${tok}" לא חוקי ולכן העצירה שם.` } : { error: `המהלך "${tok}" לא חוקי` };
      n++;
    }
    if (!n && !fenTag) return { error: 'לא זוהה FEN או PGN' };
    return { game: g };
  }

  // מנוע ניתוח: כל בקשה חדשה מבטלת את הקודמת (כדי שהניתוח תמיד יתאים לעמדה שעל הלוח)
  let aWorker = null;
  function analyse(fen, opts) {
    if (aWorker) { aWorker.terminate(); aWorker = null; }
    return new Promise((resolve) => {
      let w = null;
      try { w = new Worker('js/engine-worker.js' + VQ); } catch (e) { w = null; }
      if (!w) { setTimeout(() => resolve(window.Engine.search(fen, opts)), 30); return; }
      aWorker = w;
      w.onmessage = (e) => { resolve(e.data.result); w.terminate(); if (aWorker === w) aWorker = null; };
      w.onerror = () => { w.terminate(); if (aWorker === w) aWorker = null; resolve(window.Engine.search(fen, opts)); };
      w.postMessage({ id: 1, fen, opts });
    });
  }
  const isMate = (s) => Math.abs(s) > window.Engine.MATE - 1000;
  function fmtEval(s) {
    if (isMate(s)) { const n = Math.ceil((window.Engine.MATE - Math.abs(s)) / 2); return (s > 0 ? '#' : '#-') + n; }
    const v = s / 100;
    return (v > 0 ? '+' : '') + v.toFixed(1);
  }
  function verdict(s) {
    if (isMate(s)) return `ל${s > 0 ? 'לבן' : 'שחור'} יש מט כפוי!`;
    const a = Math.abs(s), who = s > 0 ? 'ללבן' : 'לשחור';
    if (a < 40) return 'העמדה שקולה';
    if (a < 120) return `יתרון קל ${who}`;
    if (a < 300) return `יתרון ברור ${who}`;
    return `יתרון מכריע ${who}`;
  }

  const GKEY = 'ca-game';
  const playPrefs = Object.assign({ color: 'w', level: 2, mode: 'cpu', time: '0', autoFlip: false }, JSON.parse(localStorage.getItem('ca-play') || '{}'));
  function startGame(o) {
    const tc = o.tc === undefined ? parseTC(playPrefs.time) : o.tc;
    localStorage.setItem(GKEY, JSON.stringify(Object.assign({ mode: 'cpu', color: 'w', level: playPrefs.level, autoFlip: false, tc, clock: tc ? { w: tc.base, b: tc.base } : null, moves: [] }, o, { tc })));
    if (location.hash === '#game') route(); else location.hash = 'game';
  }
  // ---- התחלת משחק מפתיחה או ממהלך ראשון לבחירה ----
  const opLine = (op, k) => (k < 0 ? op.moves : op.moves.slice(0, op.vars[k].from).concat(op.vars[k].moves)).map((m) => m.san);
  const FIRST_MOVES = [['e4', 'רגלי המלך'], ['d4', 'רגלי המלכה'], ['c4', 'האנגלית'], ['Nf3', 'רטי'], ['g3', 'פיאנקטו'], ['b3', 'לארסן'], ['f4', 'בירד']];
  const firstOf = (op) => op.moves[0].san;
  function startOptions() {
    const groups = {};
    for (const op of OPENINGS) (groups[firstOf(op)] = groups[firstOf(op)] || []).push(op);
    return '<option value="">רגיל – מהעמדה ההתחלתית</option>' +
      `<optgroup label="רק המהלך הראשון של הלבן">${FIRST_MOVES.map(([m, n]) => `<option value="m:${m}">1.${m} (${n})</option>`).join('')}</optgroup>` +
      Object.keys(groups).map((f) => `<optgroup label="פתיחות שמתחילות ב-1.${f}">${groups[f].map((op) => [-1].concat(op.vars.map((_, k) => k))
        .map((k) => `<option value="o:${op.id}:${k}">${esc(op.name)}${k < 0 ? '' : ' – ' + esc(op.vars[k].name)}</option>`).join('')).join('')}</optgroup>`).join('');
  }
  function startMoves(v) {
    if (!v) return [];
    if (v.startsWith('m:')) return [v.slice(2)];
    const [, id, k] = v.split(':'), op = OPENINGS.find((o) => o.id === id);
    if (!op || (+k >= 0 && !op.vars[+k])) return [];
    return opLine(op, +k);
  }
  const sanLine = (sans) => sans.map((s, i) => (i % 2 ? '' : i / 2 + 1 + '.') + s).join(' ');
  // ---- זיהוי פתיחה: כל עמדה מכל קו בספר → באילו פתיחות וקווים היא מופיעה ----
  const OP_FAMILY = {};
  [['הסיציליאנית', 'najdorf dragon sveshnikov smithmorra alapin closedsicilian'], ['הפתיחה הספרדית', 'ruy marshall'], ['הפתיחה האיטלקית', 'italian twoknights'],
    ['גמביט המלכה', 'qgd qga slav catalan'], ['הגנה הודית', 'nimzo qid bogo kid grunfeld benko benoni budapest']].forEach(([n, ids]) => ids.split(' ').forEach((i) => { OP_FAMILY[i] = n; }));
  let bookIdx = null;
  function bookIndex() {
    if (bookIdx) return bookIdx;
    const map = new Map();
    for (const op of OPENINGS) [-1].concat(op.vars.map((_, k) => k)).forEach((k) => {
      const g = new Chess();
      for (const s of opLine(op, k)) {
        if (!g.move(s)) break;
        const key = g.positionKey();
        let e = map.get(key);
        if (!e) map.set(key, (e = { ops: new Set(), lines: new Set() }));
        e.ops.add(op.id); e.lines.add(op.id + ':' + k);
      }
    });
    return (bookIdx = map);
  }
  // שם הפתיחה של משחק: העמדה האחרונה (עד 30 מהלכים) ששייכת לפתיחה אחת בלבד
  function openingNameOf(g) {
    if (g.startFen !== Chess.START_FEN) return null;
    const idx = bookIndex();
    let name = null;
    for (let i = 1; i < Math.min(g.positions.length, 31); i++) {
      const e = idx.get(g.positions[i]);
      if (!e) continue;
      if (e.ops.size > 1) { const fams = new Set([...e.ops].map((x) => OP_FAMILY[x] || x)); if (fams.size === 1 && OP_FAMILY[[...e.ops][0]]) name = { id: [...e.ops][0], name: [...fams][0] }; continue; }
      const op = OPENINGS.find((o) => o.id === [...e.ops][0]);
      const k = e.lines.size === 1 ? +[...e.lines][0].split(':')[1] : -1;
      name = { id: op.id, name: op.name + (k >= 0 ? ' – ' + op.vars[k].name : '') };
    }
    return name;
  }
  // מציג את שם הפתיחה בכותרת המסך (או את הכותרת הרגילה)
  function opTitle(g, def) {
    const h = $('.appbar h1');
    if (!h) return;
    const n = openingNameOf(g);
    h.textContent = n ? '📖 ' + n.name : def;
    h.title = n ? n.name : '';
  }
  const PIECE_HE = { p: 'הרגלי', n: 'הפרש', b: 'הרץ', r: 'הצריח', q: 'המלכה', k: 'המלך' };

  function play() {
    const saved = JSON.parse(localStorage.getItem(GKEY) || 'null');
    shell({ tab: 'play', title: 'משחק' }, `
      ${saved ? `<button class="continue-card" data-go="game"><span class="cc-icon">♟</span><span class="cc-body"><small>משחק פתוח</small><strong>להמשיך את המשחק (${saved.moves.length} מהלכים)</strong></span><span class="cc-arrow">‹</span></button>` : ''}
      <div class="segmented" id="mode">${[['cpu', '🤖 נגד המחשב'], ['friend', '👥 נגד חבר']].map(([k, v]) => `<button class="${playPrefs.mode === k ? 'on' : ''}" data-m="${k}">${v}</button>`).join('')}</div>
      <div id="cpu-only">
        <h2 class="section-title">בחרו צבע</h2>
        <div class="color-pick">${[['w', 'לבן', 'K'], ['b', 'שחור', 'k'], ['r', 'אקראי', null]].map(([c, n, p]) => `
          <button class="color-opt${playPrefs.color === c ? ' on' : ''}" data-c="${c}">${p ? Board.pieceSvg(p) : '<span class="rnd">?</span>'}<span>${n}</span></button>`).join('')}</div>
        <h2 class="section-title">בחרו רמה</h2>
        <div class="level-list">${[1, 2, 3, 4, 5, 6].map((l) => `
          <button class="level-opt${playPrefs.level === l ? ' on' : ''}" data-l="${l}"><span class="lvl-num">${l}</span><span class="row-main"><strong>${LEVEL_INFO[l][0]}</strong><small>${LEVEL_INFO[l][1]}</small></span></button>`).join('')}</div>
        <section class="settings"><label class="setting-row"><span><strong>🧑‍🏫 מאמן אישי</strong><small>לפני טעות גסה המאמן עוצר אתכם, מסביר מה הבעיה ונותן לחשוב שוב</small></span><input type="checkbox" class="switch" id="coach" ${playPrefs.coach !== false ? 'checked' : ''}></label></section>
      </div>
      <div id="friend-only">
        <p class="lead">שני שחקנים על אותו מכשיר – מעבירים את הטלפון או משחקים מול המחשב על השולחן. הלבן מתחיל.</p>
        <section class="settings"><label class="setting-row"><span><strong>סיבוב אוטומטי של הלוח</strong><small>אחרי כל מהלך הלוח מסתובב לשחקן שתורו</small></span><input type="checkbox" class="switch" id="autoflip" ${playPrefs.autoFlip ? 'checked' : ''}></label></section>
      </div>
      <h2 class="section-title">איך מתחילים?</h2>
      <select class="start-select" id="startPick" aria-label="פתיחה להתחלה">${startOptions()}</select>
      <p class="muted small" style="margin:0" id="startDesc"></p>
      <h2 class="section-title">שעון</h2>
      <div class="chips wrap">${TIME_CONTROLS.map(([k, v]) => `<button class="filter${playPrefs.time === k ? ' on' : ''}" data-t="${k}"><bdi>${v}</bdi></button>`).join('')}</div>
      <p class="muted small" style="margin:0">"3+2" = שלוש דקות לכל שחקן, ועוד 2 שניות על כל מהלך.</p>
      <button class="btn primary big block" id="start">התחילו משחק חדש</button>
      <button class="row" data-go="mine"><span class="row-icon">🌐</span><span class="row-main"><strong>המשחקים שלי ב-chess.com וב-lichess</strong><small>מחברים שם משתמש ומקבלים ניתוח של סגנון המשחק, הפתיחות והטעויות – וכל משחק נפתח בלוח הניתוח</small></span><span class="cc-arrow">‹</span></button>
      <button class="row" data-go="analysis"><span class="row-icon">🔍</span><span class="row-main"><strong>לוח ניתוח</strong><small>מזיזים כלים בחופשיות, טוענים עמדה או משחק, והמחשב מראה מי עדיף ומה המהלך הטוב ביותר</small></span><span class="cc-arrow">‹</span></button>
      <p class="muted small center">נגד המחשב – ניצחונות: ${progress.games.w} · תיקו: ${progress.games.d} · הפסדים: ${progress.games.l}</p>`);
    const persist = () => localStorage.setItem('ca-play', JSON.stringify(playPrefs));
    const showMode = () => { $('#cpu-only').hidden = playPrefs.mode !== 'cpu'; $('#friend-only').hidden = playPrefs.mode !== 'friend'; };
    showMode();
    $$('[data-m]').forEach((b) => b.addEventListener('click', () => { playPrefs.mode = b.dataset.m; persist(); $$('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); showMode(); }));
    $$('[data-c]').forEach((b) => b.addEventListener('click', () => { playPrefs.color = b.dataset.c; persist(); $$('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
    $$('[data-l]').forEach((b) => b.addEventListener('click', () => { playPrefs.level = +b.dataset.l; persist(); $$('[data-l]').forEach((x) => x.classList.toggle('on', x === b)); }));
    $$('[data-t]').forEach((b) => b.addEventListener('click', () => { playPrefs.time = b.dataset.t; persist(); $$('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#autoflip').onchange = (e) => { playPrefs.autoFlip = e.target.checked; persist(); };
    $('#coach').onchange = (e) => { playPrefs.coach = e.target.checked; persist(); };
    const descStart = () => {
      const mv = startMoves(playPrefs.start);
      $('#startDesc').innerHTML = mv.length ? `המשחק יתחיל אחרי: <bdi dir="ltr" class="san">${sanLine(mv)}</bdi>` : 'מהעמדה ההתחלתית – כל המהלכים שלכם.';
    };
    $('#startPick').value = playPrefs.start || '';
    if ($('#startPick').value !== (playPrefs.start || '')) playPrefs.start = '';
    descStart();
    $('#startPick').onchange = (e) => { playPrefs.start = e.target.value; persist(); descStart(); };
    $('#start').onclick = () => {
      const friend = playPrefs.mode === 'friend';
      const color = friend ? 'w' : playPrefs.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : playPrefs.color;
      startGame({ mode: playPrefs.mode, color, level: playPrefs.level, autoFlip: friend && playPrefs.autoFlip, coach: !friend && playPrefs.coach !== false, moves: startMoves(playPrefs.start) });
    };
  }

  const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  function gameView() {
    const st = JSON.parse(localStorage.getItem(GKEY) || 'null');
    if (!st) { location.replace('#play'); return; }
    const friend = st.mode === 'friend';
    let alive = true, busy = false, over = false, overText = '', result = '*', view = null, timer = null;
    const game = new Chess(st.startFen);
    st.moves.forEach((s) => game.move(s));
    cleanup = () => { alive = false; clearInterval(timer); document.removeEventListener('keydown', onKey); };
    const youColor = st.color, cpuColor = friend ? null : youColor === 'w' ? 'b' : 'w';
    const human = (c) => friend || c === youColor;
    const clock = st.clock;
    let tickFrom = Date.now();
    const bar = (pos) => `<div class="player-bar" id="bar-${pos}"><span class="avatar"></span><span class="pname"></span><span class="captured"></span>${clock ? '<span class="clock"></span>' : ''}</div>`;
    boardShell({ back: 'play', title: friend ? 'משחק נגד חבר' : 'משחק נגד המחשב', above: bar('top'), below: bar('bottom'), pmin: 160 }, `
      <div class="note" id="note"></div>
      ${MOVEBAR}
      <div class="toolbar">
        <button class="tool" id="undo"><span>↶</span>ביטול</button>${friend ? '<button class="tool" id="draw"><span>🤝</span>תיקו</button>' : '<button class="tool" id="hint"><span>💡</span>רמז</button>'}
        <button class="tool" id="flip"><span>⇅</span>סיבוב</button><button class="tool" id="resign"><span>🏳️</span>כניעה</button>
        <button class="tool" id="analyze"><span>🔍</span>ניתוח</button><button class="tool" id="pgn"><span>📋</span>PGN</button>
        <button class="tool primary" id="new"><span>＋</span>חדש</button>
      </div>`);
    const board = new Board($('#board'), {
      onMove: userMove,
      canMove: (t) => human(t) && !over && view === null && (t === game.turn ? !busy : !friend),
      onPremove: (p) => { if (p) toast('פרי-מוב נשמר – יבוצע מיד אחרי המחשב. לחיצה על משבצת ריקה מבטלת'); status(); },
    });
    if (!friend) board.premoveColor = youColor;
    const persist = () => { if (!over) { st.moves = game.history.map((m) => m.san); localStorage.setItem(GKEY, JSON.stringify(st)); } };

    // ---- שעון ----
    const running = () => !!clock && !over && game.history.length > 0;
    function charge() {
      const now = Date.now();
      if (running()) clock[game.turn] -= now - tickFrom;
      tickFrom = now;
    }
    function clocks() {
      if (!clock) return;
      for (const pos of ['top', 'bottom']) {
        const el = $('#bar-' + pos), c = el.dataset.color, on = running() && game.turn === c;
        const ms = clock[c] - (on ? Date.now() - tickFrom : 0);
        const ce = $('.clock', el);
        ce.textContent = fmtClock(ms);
        ce.classList.toggle('on', on);
        ce.classList.toggle('low', ms < 20000);
      }
    }
    if (clock) timer = setInterval(() => {
      if (!alive || !running()) return;
      if (clock[game.turn] - (Date.now() - tickFrom) <= 0) { charge(); clock[game.turn] = 0; flag(game.turn); }
      clocks();
    }, 100);
    function flag(c) {
      if (over) return;
      const o = c === 'w' ? 'b' : 'w';
      const onlyKing = !game.board.some((p) => p && Chess.colorOf(p) === o && p.toLowerCase() !== 'k');
      finish(onlyKing ? 'd' : o, onlyKing ? `נגמר הזמן ל${sideName(c)}, אבל ל${sideName(o)} אין חומר לנצח – תיקו.` : `נגמר הזמן ל${sideName(c)}.`);
    }

    // ---- סיום משחק ----
    function finish(winner, text) {
      if (over) return;
      over = true; busy = false; overText = text; clearInterval(timer);
      result = winner === 'd' ? '1/2-1/2' : winner === 'w' ? '1-0' : '0-1';
      localStorage.removeItem(GKEY);
      const after = [{ label: '📊 ניתוח המשחק – איפה טעיתי?', fn: analyze }];
      if (friend) {
        Sound.good();
        celebrate(winner === 'd' ? '🤝' : '🏆', winner === 'd' ? 'תיקו' : `ה${sideName(winner)} ניצח!`, text, [{ label: 'משחק חוזר', primary: true, fn: () => startGame({ mode: 'friend', color: 'w', autoFlip: st.autoFlip, tc: st.tc }) }].concat(after));
      } else if (winner === 'd') {
        progress.games.d++; save(); addXp(st.level * 5);
        celebrate('🤝', 'תיקו', text, [{ label: 'משחק חדש', primary: true, go: 'play' }].concat(after));
      } else if (winner === youColor) {
        progress.games.w++; save(); Sound.good(); addXp(st.level * 15);
        celebrate('🏆', 'ניצחתם!', `${text}<br>ניצחתם את המחשב ברמת <b>${LEVEL_INFO[st.level][0]}</b>.`, [{ label: 'משחק חדש', primary: true, go: 'play' }].concat(after));
      } else {
        progress.games.l++; save(); Sound.bad();
        celebrate('🤖', 'המחשב ניצח', `${text}<br>לא נורא – כל הפסד הוא שיעור. נתחו את המשחק כדי לראות איפה טעיתם.`, [{ label: 'משחק חדש', primary: true, go: 'play' }].concat(after));
      }
      render();
    }

    // ---- תצוגה ----
    function bars() {
      const bottom = board.orientation, top = bottom === 'w' ? 'b' : 'w';
      for (const [pos, c] of [['top', top], ['bottom', bottom]]) {
        const el = $('#bar-' + pos);
        el.dataset.color = c;
        $('.avatar', el).innerHTML = friend ? Board.pieceSvg(c === 'w' ? 'K' : 'k') : c === cpuColor ? '🤖' : '🙂';
        $('.pname', el).textContent = friend ? sideName(c) : c === cpuColor ? 'מחשב · ' + LEVEL_INFO[st.level][0] : 'אתם';
      }
      captured(); clocks();
    }
    function captured() {
      const count = { w: {}, b: {} }, start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
      for (const p of game.board) if (p) { const c = Chess.colorOf(p), t = p.toLowerCase(); count[c][t] = (count[c][t] || 0) + 1; }
      const mat = { w: 0, b: 0 }, lost = { w: '', b: '' };
      for (const c of ['w', 'b']) for (const t of ['q', 'r', 'b', 'n', 'p']) {
        const miss = Math.max(0, start[t] - (count[c][t] || 0));
        for (let k = 0; k < miss; k++) lost[c] += Board.pieceSvg(c === 'w' ? t.toUpperCase() : t);
        mat[c] += (count[c][t] || 0) * VALUES[t];
      }
      for (const pos of ['top', 'bottom']) {
        const el = $('#bar-' + pos), c = el.dataset.color, o = c === 'w' ? 'b' : 'w', diff = mat[c] - mat[o];
        $('.captured', el).innerHTML = lost[o] + (diff > 0 ? `<b>+${diff}</b>` : '');
        el.classList.toggle('turn', game.turn === c && !over);
      }
    }
    function status() {
      const note = $('#note');
      if (!over && game.isGameOver()) {
        finish(game.isCheckmate() ? (game.turn === 'w' ? 'b' : 'w') : 'd', game.resultText());
        return;
      }
      if (over) note.innerHTML = `<b>${overText}</b>`;
      else if (busy) note.innerHTML = '<span class="thinking">המחשב חושב</span>' + (board.premove ? ' · <b>פרי-מוב מוכן</b>' : '<br><small class="muted">אפשר כבר לתכנן את המהלך הבא (פרי-מוב)</small>');
      else if (friend) note.innerHTML = (game.inCheck() ? '<b class="warn">שח!</b> ' : '') + `התור של ה<b>${sideName(game.turn)}</b>.`;
      else note.innerHTML = (game.inCheck() ? '<b class="warn">שח!</b> התור שלכם – הצילו את המלך.' : 'התור שלכם.') + (coachOn ? ' <small class="muted">🧑‍🏫 המאמן שומר עליכם</small>' : '');
      if (view !== null) note.innerHTML += '<br><small class="muted">מציגים עמדה קודמת. ⏭ חוזר לעמדה הנוכחית.</small>';
    }
    function shown() {
      if (view === null) return game;
      const g = new Chess(game.startFen);
      for (let i = 0; i < view; i++) g.move(game.history[i].san);
      return g;
    }
    function render(anim) {
      board.set(shown(), null, { animate: anim }); board.setArrows([]);
      const mv = $('#moves');
      mv.innerHTML = moveListHtml(game, view === null ? game.history.length - 1 : view - 1);
      if (view === null) mv.scrollTop = mv.scrollHeight;
      bars(); status(); opTitle(game, friend ? 'משחק נגד חבר' : 'משחק נגד המחשב');
    }
    function go(to) {
      const n = game.history.length;
      let v = view === null ? n : view;
      if (to === 'first') v = 0; else if (to === 'prev') v = Math.max(0, v - 1); else if (to === 'next') v = Math.min(n, v + 1); else if (to === 'last') v = n; else v = to;
      const newView = v >= n ? null : v;
      if (newView === view) return;
      view = newView; render(to === 'next');
    }
    function onKey(e) {
      if (e.target.closest && e.target.closest('input, textarea') || $('.modal-back')) return;
      const k = { ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', Home: 'first', ArrowDown: 'last', End: 'last' }[e.key];
      if (k) { e.preventDefault(); go(k); }
    }
    document.addEventListener('keydown', onKey);
    $$('[data-nav]').forEach((b) => { b.onclick = () => go(b.dataset.nav); });
    $('#moves').addEventListener('click', (e) => { const m = e.target.closest('[data-i]'); if (m) go(+m.dataset.i + 1); });

    // ---- מהלכים ----
    function applyMove(mv) {
      const mover = game.turn;
      charge();
      const m = game.move(mv);
      if (!m) return null;
      if (clock) clock[mover] += st.tc.inc;
      Sound.forMove(m, game);
      if (st.autoFlip) board.orientation = game.turn;
      persist();
      return m;
    }
    async function computer() {
      if (friend || over || game.isGameOver() || game.turn !== cpuColor) return;
      busy = true; status();
      const fenAt = game.fen(), t0 = Date.now();
      const o = Object.assign({ avoidPositions: game.positions }, LEVEL_OPTS[st.level]);
      if (clock) o.timeMs = Math.max(120, Math.min(o.timeMs, clock[cpuColor] / 30));
      const res = await think(fenAt, o);
      const wait = 350 - (Date.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (!alive || over || game.fen() !== fenAt) return;
      busy = false;
      const keyBefore = game.positions[game.positions.length - 1];
      if (res) applyMove({ from: res.from, to: res.to, promotion: res.promotion });
      render(view === null);
      // המחשב יצא מתורת הפתיחות – מזכירים מה עושים עכשיו
      if (!st.leftBook && game.startFen === Chess.START_FEN && game.history.length >= 2 && game.history.length <= 24 && bookIndex().has(keyBefore) && !bookIndex().has(game.positions[game.positions.length - 1])) {
        st.leftBook = true; persist();
        toast('🧭 המחשב יצא מהספר! עכשיו לפי העקרונות: מה הוא מאיים? מרכז, פיתוח, הצרחה');
      }
      coachPrep();
      // פרי-מוב: אם תכננתם מהלך מראש – הוא מבוצע עכשיו (אם הוא עדיין חוקי)
      const pre = board.premove;
      if (pre) {
        board.premove = null;
        const ok = !over && view === null && game.turn === youColor && game.moves().some((m) => m.from === pre.from && m.to === pre.to);
        if (!ok) { if (!over) { toast('הפרי-מוב כבר לא חוקי – בוטל', 'bad'); board.render(); } return; }
        setTimeout(() => {
          if (!alive || over || game.turn !== youColor) return;
          const mv = Object.assign({}, pre, { promotion: pre.promotion || (game.moves().find((m) => m.from === pre.from && m.to === pre.to).promotion ? 'q' : null) });
          if (!applyMove(mv)) { board.render(); return; }
          render(true);
          computer();
        }, 120);
      }
    }
    // ---- מאמן אישי: בודק כל מהלך שלכם, ועוצר לפני טעות גסה ----
    const coachOn = !friend && !!st.coach;
    let coachPre = null;
    function coachPrep() {
      if (!coachOn || over || game.turn !== youColor || game.isGameOver()) return;
      const fen = game.fen();
      if (coachPre && coachPre.fen === fen) return;
      coachPre = { fen, p: think(fen, { depth: 64, timeMs: 450 }) };
    }
    async function coachCheck(prep) {
      busy = true;
      $('#note').innerHTML = '<span class="thinking">🧑‍🏫 המאמן בודק את המהלך</span>';
      const fenAfter = game.fen(), last = game.history[game.history.length - 1];
      const [b, a] = await Promise.all([prep, think(fenAfter, { depth: 64, timeMs: 450 })]);
      if (!alive || over || game.fen() !== fenAfter) return;
      busy = false;
      if (b && a) {
        const before = winPct(b.score), after = winPct(-a.score);
        const isBest = b.from === last.from && b.to === last.to;
        if (!isBest && before > 30 && before - after >= 18) { coachWarn(last, a); return; }
      }
      computer();
    }
    function coachWarn(last, a) {
      const g = game.clone(), r = g.move({ from: a.from, to: a.to, promotion: a.promotion });
      let why;
      if (isMate(a.score) && a.score > 0) why = `אחרי המהלך הזה ליריב יש <b>מט</b>! הוא מתחיל ב-<b class="san">${r ? r.san : ''}</b>.`;
      else if (r && r.captured) why = `היריב יכול לשחק <b class="san">${r.san}</b> ולאכול לכם את ${PIECE_HE[r.captured.toLowerCase()]}.`;
      else why = `היריב עונה <b class="san">${r ? r.san : ''}</b> ומקבל עמדה הרבה יותר טובה.`;
      board.setArrows([[a.from, a.to, 'bad']]);
      Sound.bad();
      const goOn = () => { board.setArrows([]); computer(); };
      celebrate('🧑‍🏫', 'רגע, המאמן כאן!', `המהלך <b class="san">${last.san}</b> הוא טעות גסה.<br>${why}<br><small class="muted">החץ האדום מראה את התשובה של היריב.</small>`, [
        { label: '↶ לחשוב שוב', primary: true, fn: () => {
          game.undo(); persist(); board.setArrows([]); render(); coachPrep();
          progress.coachSaves = (progress.coachSaves || 0) + 1; save();
          toast('בדקו: האם כל הכלים שלכם מוגנים? מה היריב מאיים?');
        } },
        { label: 'להמשיך בכל זאת', fn: goOn }], goOn);
    }
    function userMove(mv) {
      if (view !== null || over) return;
      const fenB = game.fen();
      const prep = coachOn ? (coachPre && coachPre.fen === fenB ? coachPre.p : think(fenB, { depth: 64, timeMs: 450 })) : null;
      if (!applyMove(mv)) return;
      render(!mv.dragged && !st.autoFlip);
      if (prep && !game.isGameOver()) coachCheck(prep); else computer();
    }
    function analyze() {
      localStorage.setItem(AKEY, JSON.stringify({ startFen: game.startFen, moves: game.history.map((m) => m.san), orient: board.orientation, engine: true, autoReview: game.history.length >= 2 }));
      location.hash = 'analysis';
    }
    $('#new').onclick = () => {
      if (over || !game.history.length) { location.hash = 'play'; return; }
      celebrate('♟', 'משחק חדש?', 'המשחק הנוכחי ייעזב (ולא ייספר).', [{ label: 'כן, משחק חדש', primary: true, fn: () => { localStorage.removeItem(GKEY); location.hash = 'play'; } }, { label: 'ביטול' }]);
    };
    $('#flip').onclick = () => { board.flip(); bars(); };
    $('#pgn').onclick = () => copyText(pgnOf(game, {
      White: friend ? 'לבן' : youColor === 'w' ? 'אני' : 'מחשב ' + st.level, Black: friend ? 'שחור' : youColor === 'b' ? 'אני' : 'מחשב ' + st.level, Result: result,
    }), 'ה-PGN הועתק ✓');
    $('#analyze').onclick = analyze;
    $('#undo').onclick = () => {
      if (busy || over || !game.history.length) return;
      view = null; board.premove = null;
      game.undo();
      if (!friend && game.turn !== youColor && game.history.length) game.undo();
      if (st.autoFlip) board.orientation = game.turn;
      tickFrom = Date.now();
      persist(); render();
      computer(); coachPrep();
    };
    if ($('#hint')) $('#hint').onclick = async () => {
      if (busy || over || game.turn !== youColor || view !== null) return;
      busy = true; $('#note').innerHTML = '<span class="thinking">מחפש מהלך טוב</span>';
      const res = await think(game.fen(), { depth: 64, timeMs: 1200 });
      busy = false; if (!alive) return;
      status(); if (res) board.setArrows([[res.from, res.to]]);
    };
    if ($('#draw')) $('#draw').onclick = () => {
      if (over) return;
      celebrate('🤝', 'להסכים על תיקו?', 'שני השחקנים מסכימים לסיים בתיקו.', [{ label: 'כן, תיקו', primary: true, fn: () => finish('d', 'תיקו בהסכמה.') }, { label: 'להמשיך לשחק' }]);
    };
    $('#resign').onclick = () => {
      if (over) return;
      const loser = friend ? game.turn : youColor;
      celebrate('🏳️', friend ? `ה${sideName(loser)} נכנע?` : 'להיכנע?', friend ? 'המשחק יסתיים בניצחון של היריב.' : 'המשחק ייספר כהפסד.', [
        { label: 'כן, להיכנע', fn: () => finish(loser === 'w' ? 'b' : 'w', `ה${sideName(loser)} נכנע.`) }, { label: 'להמשיך לשחק', primary: true }]);
    };
    board.set(game, st.autoFlip ? game.turn : youColor);
    render();
    computer(); coachPrep();
  }

  // ================= לוח ניתוח + ניתוח משחק מלא =================
  const AKEY = 'ca-analysis';
  // סיכויי ניצחון (0–100) לפי הערכת המנוע – בעזרתם מודדים כמה כל מהלך "עלה"
  const winPct = (s) => (isMate(s) ? (s > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, s)))) - 1));
  const GRADES = {
    book: { sym: '📖', name: 'תורת פתיחות' },
    best: { sym: '★', name: 'המהלך הטוב ביותר' },
    good: { sym: '✓', name: 'מהלך טוב' },
    inacc: { sym: '?!', name: 'אי-דיוק' },
    mistake: { sym: '?', name: 'טעות' },
    blunder: { sym: '??', name: 'טעות חמורה' },
  };
  const BAD = ['inacc', 'mistake', 'blunder'];
  let bookSet = null;
  function bookLines() {
    if (bookSet) return bookSet;
    bookSet = new Set();
    for (const o of OPENINGS) {
      for (const l of [o.moves].concat(o.vars.map((v) => o.moves.slice(0, v.from).concat(v.moves)))) {
        let k = '';
        for (const m of l) { k += (k ? ' ' : '') + m.san.replace(/[+#]/g, ''); bookSet.add(k); }
      }
    }
    return bookSet;
  }
  // ציון לכל מהלך + דיוק לכל צד. rv.ev[i] = הערכה (מצד הלבן) של העמדה i, rv.best[i] = המהלך הטוב ביותר בה
  function gradeGame(rv) {
    const cls = [], acc = { w: [], b: [] }, count = { w: {}, b: {} };
    const book = rv.start === Chess.START_FEN ? bookLines() : new Set();
    let key = '', inBook = true, turn = rv.start.split(' ')[1];
    rv.moves.forEach((san, k) => {
      const bare = san.replace(/[+#]/g, '');
      key += (key ? ' ' : '') + bare;
      inBook = inBook && book.has(key);
      const sign = turn === 'w' ? 1 : -1;
      const loss = Math.max(0, winPct(sign * rv.ev[k]) - winPct(sign * rv.ev[k + 1]));
      const isBest = rv.best[k] && rv.best[k].san.replace(/[+#]/g, '') === bare;
      const c = inBook ? 'book' : isBest || loss < 1 ? 'best' : loss < 5 ? 'good' : loss < 10 ? 'inacc' : loss < 20 ? 'mistake' : 'blunder';
      cls.push(c);
      acc[turn].push(c === 'book' ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669)));
      count[turn][c] = (count[turn][c] || 0) + 1;
      turn = turn === 'w' ? 'b' : 'w';
    });
    const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
    return Object.assign({}, rv, { cls, acc: { w: avg(acc.w), b: avg(acc.b) }, count });
  }
  function analysis() {
    const st = Object.assign({ startFen: Chess.START_FEN, moves: [], orient: 'w', engine: true }, JSON.parse(localStorage.getItem(AKEY) || '{}'));
    let game = new Chess(st.startFen);
    for (const s of st.moves) if (!game.move(s)) break;
    let view = null, alive = true, evalId = 0, evalTimer = null, rvWorker = null;
    const sansNow = () => game.history.map((m) => m.san);
    const sameGame = (r) => r && r.start === game.startFen && r.moves.join(' ') === sansNow().join(' ');
    let rv = sameGame(st.review) ? gradeGame(st.review) : null, reviewing = false;
    const stopRun = () => { if (rvWorker) { rvWorker.terminate(); rvWorker = null; } };
    cleanup = () => { alive = false; clearTimeout(evalTimer); stopRun(); if (aWorker) { aWorker.terminate(); aWorker = null; } document.removeEventListener('keydown', onKey); };
    boardShell({ back: 'play', title: 'לוח ניתוח', above: '<div class="evalbar" id="evalbar"><span class="eval-fill"></span><b class="eval-num">0.0</b></div>', aboveH: 24, pmin: 180 }, `
      <div class="engine-box" id="engbox">
        <label class="engine-toggle"><input type="checkbox" class="switch" id="eng" ${st.engine ? 'checked' : ''}><span><strong>מנוע ניתוח</strong></span><div class="best" id="best"></div></label>
      </div>
      <div class="rv-run" id="rvRun" hidden>
        <div class="rv-run-top"><span class="thinking">המחשב בודק כל מהלך במשחק</span><b id="rvPct">0%</b></div>
        <div class="bar"><span id="rvBar" style="width:0"></span></div>
        <button class="btn" id="rvStop">ביטול</button>
      </div>
      <div class="review" id="review" hidden>
        <div class="rv-sum" id="rvSum"></div>
        <svg class="rv-graph" id="rvGraph" preserveAspectRatio="none" aria-label="גרף ההערכה לאורך המשחק"></svg>
        <div class="note rv-note" id="rvNote"></div>
      </div>
      ${MOVEBAR}
      <div class="toolbar" id="tools">
        <button class="tool" id="undo"><span>↶</span>מחיקה</button><button class="tool" id="flip"><span>⇅</span>סיבוב</button><button class="tool" id="reset"><span>⟲</span>התחלה</button>
        <button class="tool" id="load"><span>📥</span>טעינה</button><button class="tool" id="copy"><span>📋</span>העתקה</button>
        <button class="tool" id="vs"><span>♟</span>לשחק</button><button class="tool primary" id="rv"><span>📊</span>ניתוח</button>
      </div>
      <div class="toolbar" id="rvTools" hidden>
        <button class="tool" id="rvPrev"><span>⏪</span>טעות קודמת</button><button class="tool primary" id="rvNext"><span>⏩</span>הטעות הבאה</button>
        <button class="tool" id="rvFlip"><span>⇅</span>סיבוב</button><button class="tool" id="rvClose"><span>✕</span>סגירה</button>
      </div>
      <p class="muted small hint-text" id="hintText" style="margin:0">מזיזים את שני הצדדים. "ניתוח" – המחשב בודק כל מהלך במשחק, נותן ציון ומראה איפה הייתה טעות ומה היה עדיף.</p>`);
    const board = new Board($('#board'), { onMove });
    const persist = () => {
      st.startFen = game.startFen; st.moves = sansNow();
      if (st.review && !sameGame(st.review)) { st.review = null; rv = null; if (reviewing) { closeReview(true); toast('שיניתם מהלכים – הניתוח נסגר'); } }
      localStorage.setItem(AKEY, JSON.stringify(st));
    };
    function shown() {
      if (view === null) return game;
      const g = new Chess(game.startFen);
      for (let i = 0; i < view; i++) g.move(game.history[i].san);
      return g;
    }
    function setBar(s) {
      const fill = $('#evalbar .eval-fill'), num = $('#evalbar .eval-num');
      if (s === null) { fill.style.width = '50%'; num.textContent = '–'; return; }
      const pct = isMate(s) ? (s > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * s)) - 1);
      fill.style.width = pct + '%';
      num.textContent = fmtEval(s);
    }
    function evaluateNow() {
      clearTimeout(evalTimer);
      const g = shown(), id = ++evalId, best = $('#best');
      if (!st.engine) { best.innerHTML = '<small class="muted">המנוע כבוי.</small>'; setBar(null); board.setArrows([]); if (aWorker) { aWorker.terminate(); aWorker = null; } return; }
      if (g.isGameOver()) {
        best.innerHTML = `<b>${g.resultText()}</b>`;
        setBar(g.isCheckmate() ? (g.turn === 'w' ? -window.Engine.MATE : window.Engine.MATE) : 0);
        board.setArrows([]); return;
      }
      best.innerHTML = '<span class="thinking">מנתח</span>';
      evalTimer = setTimeout(async () => {
        const res = await analyse(g.fen(), { depth: 64, timeMs: 2500 });
        if (!alive || id !== evalId || !res) return;
        const m = g.moves().find((x) => x.from === res.from && x.to === res.to && (!x.promotion || x.promotion === res.promotion));
        const white = g.turn === 'w' ? res.score : -res.score;
        setBar(white);
        board.setArrows([[res.from, res.to]]);
        best.innerHTML = `<div>המהלך הטוב ביותר: <span class="san">${m ? m.san : '?'}</span></div><div><b>${verdict(white)}</b> <bdi dir="ltr" class="muted small">(${fmtEval(white)} · עומק ${res.depth || 1})</bdi></div>`;
      }, 120);
    }
    function render(anim) {
      board.badge = null;
      board.set(shown(), null, { animate: anim });
      const mv = $('#moves');
      mv.innerHTML = moveListHtml(game, view === null ? game.history.length - 1 : view - 1);
      if (reviewing && rv) $$('.mv', mv).forEach((el) => { const c = rv.cls[+el.dataset.i]; el.classList.add('g-' + c); if (BAD.includes(c)) el.insertAdjacentHTML('beforeend', `<sup>${GRADES[c].sym}</sup>`); });
      if (view === null) mv.scrollTop = mv.scrollHeight;
      if (reviewing && rv) showReview(); else evaluateNow(); opTitle(shown(), 'לוח ניתוח');
    }

    // ---- ניתוח משחק מלא ----
    const moveLabel = (k) => {
      const p = game.startFen.split(' '), ply = k + (p[1] === 'b' ? 1 : 0), n = parseInt(p[5] || '1', 10) + Math.floor(ply / 2);
      return n + (ply % 2 ? '…' : '.') + ' ' + game.history[k].san;
    };
    function runReview() {
      const sans = sansNow();
      if (sans.length < 2) { toast('צריך לפחות שני מהלכים כדי לנתח משחק', 'bad'); return; }
      clearTimeout(evalTimer); evalId++; if (aWorker) { aWorker.terminate(); aWorker = null; }
      stopRun();
      const fens = [game.startFen], g = new Chess(game.startFen);
      for (const s of sans) { g.move(s); fens.push(g.fen()); }
      const n = fens.length, T = Math.round(Math.max(150, Math.min(600, 24000 / n)));
      const ev = new Array(n).fill(0), best = new Array(n).fill(null);
      let i = 0;
      $('#rvRun').hidden = false; $('#tools').hidden = true; $('#engbox').hidden = true; $('#hintText').hidden = true;
      const ui = () => { const p = Math.round((i / n) * 100); $('#rvPct').textContent = p + '%'; $('#rvBar').style.width = p + '%'; };
      const handle = (r) => {
        if (!alive) return;
        const gg = new Chess(fens[i]);
        ev[i] = r ? (gg.turn === 'w' ? r.score : -r.score) : 0;
        const m = r && gg.moves().find((x) => x.from === r.from && x.to === r.to && (!x.promotion || x.promotion === r.promotion));
        best[i] = m ? { from: m.from, to: m.to, san: m.san } : null;
        i++; step();
      };
      const step = () => {
        if (!alive) return;
        while (i < n) {
          const gg = new Chess(fens[i]);
          if (!gg.isGameOver()) break;
          ev[i] = gg.isCheckmate() ? (gg.turn === 'w' ? -window.Engine.MATE : window.Engine.MATE) : 0; i++;
        }
        ui();
        if (i >= n) {
          stopRun();
          st.review = { start: game.startFen, moves: sans, ev, best };
          rv = gradeGame(st.review);
          localStorage.setItem(AKEY, JSON.stringify(st));
          $('#rvRun').hidden = true;
          view = 0; openReview();
          return;
        }
        if (rvWorker) rvWorker.postMessage({ id: i, fen: fens[i], opts: { depth: 64, timeMs: T } });
        else setTimeout(() => handle(window.Engine.search(fens[i], { depth: 64, timeMs: T })), 20);
      };
      try {
        rvWorker = new Worker('js/engine-worker.js' + VQ);
        rvWorker.onmessage = (e) => handle(e.data.result);
        rvWorker.onerror = () => { rvWorker = null; step(); };
      } catch (e) { rvWorker = null; }
      step();
    }
    function cancelRun() {
      stopRun();
      $('#rvRun').hidden = true; $('#tools').hidden = false; $('#engbox').hidden = false; $('#hintText').hidden = false;
      evaluateNow();
    }
    function openReview() {
      reviewing = true;
      $('#review').hidden = false; $('#rvTools').hidden = false;
      $('#tools').hidden = true; $('#engbox').hidden = true; $('#hintText').hidden = true; $('#rvRun').hidden = true;
      $('.stage').style.setProperty('--pmin', '312px');
      const c = (s) => {
        const cnt = rv.count[s];
        return `<div class="rv-side"><span class="rv-who">${s === 'w' ? '⚪ לבן' : '⚫ שחור'}</span><b class="rv-acc">${rv.acc[s] === null ? '–' : rv.acc[s] + '%'}</b><small class="muted">דיוק</small>
          <span class="rv-counts">${['best', 'good', 'inacc', 'mistake', 'blunder'].map((g) => `<span class="g-${g}" title="${GRADES[g].name}">${GRADES[g].sym}<b>${cnt[g] || 0}</b></span>`).join('')}</span></div>`;
      };
      $('#rvSum').innerHTML = c('w') + c('b');
      render();
    }
    function closeReview(quiet) {
      reviewing = false;
      $('#review').hidden = true; $('#rvTools').hidden = true;
      $('#tools').hidden = false; $('#engbox').hidden = false; $('#hintText').hidden = false;
      $('.stage').style.setProperty('--pmin', '180px');
      if (!quiet) render();
    }
    function drawGraph(v) {
      const svg = $('#rvGraph'), W = Math.max(1, rv.ev.length - 1);
      svg.setAttribute('viewBox', `0 0 ${W} 100`);
      const pts = rv.ev.map((s, i) => `L${i} ${(100 - winPct(s)).toFixed(1)}`).join(' ');
      const marks = rv.cls.map((c, k) => (BAD.includes(c) && c !== 'inacc' ? `<line class="gm g-${c}" x1="${k + 1}" x2="${k + 1}" y1="0" y2="100" vector-effect="non-scaling-stroke"/>` : '')).join('');
      svg.innerHTML = `<rect class="rv-bg" width="${W}" height="100"/><path class="rv-area" d="M0 100 ${pts} L${W} 100 Z"/>
        <line class="rv-mid" x1="0" x2="${W}" y1="50" y2="50" vector-effect="non-scaling-stroke"/>${marks}
        <line class="rv-cur" x1="${v}" x2="${v}" y1="0" y2="100" vector-effect="non-scaling-stroke"/>`;
    }
    function showReview() {
      const n = game.history.length, v = view === null ? n : view, k = v - 1;
      setBar(rv.ev[v]);
      drawGraph(v);
      const note = $('#rvNote'), arrows = [];
      board.badge = null;
      if (k < 0) {
        note.innerHTML = 'עמדת הפתיחה. עברו על המשחק עם ▶, או לחצו <b>"הטעות הבאה"</b> כדי לקפוץ ישר לרגעים החשובים. בגרף: למעלה = הלבן עדיף, למטה = השחור.';
      } else {
        const m = game.history[k], c = rv.cls[k], G = GRADES[c], b = rv.best[k], ref = rv.best[k + 1];
        let t = `<b class="san">${moveLabel(k)}</b><span class="grade g-${c}">${G.sym} ${G.name}</span> `;
        if (c === 'book') t += 'מהלך מוכר מתורת הפתיחות.';
        else if (c === 'best') t += 'בדיוק המהלך שהמחשב היה בוחר!';
        else if (c === 'good') t += b ? `מהלך טוב. המחשב העדיף מעט את <span class="san">${b.san}</span>.` : 'מהלך טוב.';
        else {
          t += `הערכה לפני המהלך: <bdi dir="ltr">${fmtEval(rv.ev[k])}</bdi> · אחריו: <bdi dir="ltr">${fmtEval(rv.ev[k + 1])}</bdi>.`;
          if (b) t += ` עדיף היה <span class="san">${b.san}</span> (חץ ירוק).`;
          if (ref) t += ` עכשיו ליריב יש <span class="san">${ref.san}</span> (חץ אדום).`;
        }
        t += ` <span class="muted small">${verdict(rv.ev[k + 1])}</span>`;
        note.innerHTML = t;
        board.badge = { sq: m.to, cls: 'g-' + c, text: G.sym };
        if (b && c !== 'best' && c !== 'book') arrows.push([b.from, b.to, 'good']);
        if (ref && BAD.includes(c)) arrows.push([ref.from, ref.to, 'bad']);
      }
      board.render();
      board.setArrows(arrows);
    }
    function jumpMistake(dir) {
      const n = game.history.length, cur = (view === null ? n : view) - 1;
      const list = rv.cls.map((c, k) => (BAD.includes(c) ? k : -1)).filter((k) => k >= 0);
      const k = dir > 0 ? list.find((x) => x > cur) : list.reverse().find((x) => x < cur);
      if (k === undefined) { toast(dir > 0 ? 'אין עוד טעויות קדימה' : 'אין טעויות לפני כן'); return; }
      go(k + 1);
    }
    function go(to) {
      const n = game.history.length;
      let v = view === null ? n : view;
      if (to === 'first') v = 0; else if (to === 'prev') v = Math.max(0, v - 1); else if (to === 'next') v = Math.min(n, v + 1); else if (to === 'last') v = n; else v = to;
      const nv = v >= n ? null : v;
      if (nv === view) return;
      view = nv; render(to === 'next');
    }
    function onKey(e) {
      if (e.target.closest && e.target.closest('input, textarea') || $('.modal-back')) return;
      const k = { ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', Home: 'first', ArrowDown: 'last', End: 'last' }[e.key];
      if (k) { e.preventDefault(); go(k); }
    }
    document.addEventListener('keydown', onKey);
    $$('[data-nav]').forEach((b) => { b.onclick = () => go(b.dataset.nav); });
    $('#moves').addEventListener('click', (e) => { const m = e.target.closest('[data-i]'); if (m) go(+m.dataset.i + 1); });
    function onMove(mv) {
      if (view !== null) {
        const keep = game.history.slice(0, view).map((m) => m.san);
        game = new Chess(game.startFen); keep.forEach((s) => game.move(s));
        view = null;
      }
      const m = game.move(mv);
      if (!m) return;
      Sound.forMove(m, game); persist(); render(!mv.dragged);
    }
    $('#eng').onchange = (e) => { st.engine = e.target.checked; persist(); evaluateNow(); };
    $('#undo').onclick = () => { if (!game.history.length) return; view = null; game.undo(); persist(); render(); };
    $('#flip').onclick = () => { board.flip(); st.orient = board.orientation; persist(); };
    $('#reset').onclick = () => { game = new Chess(); view = null; persist(); render(); };
    $('#copy').onclick = () => celebrate('📋', 'מה להעתיק?', 'FEN = העמדה שעל הלוח. PGN = כל המשחק.', [{ label: 'העמדה (FEN)', fn: () => copyText(shown().fen(), 'ה-FEN הועתק ✓') }, { label: 'המשחק (PGN)', primary: true, fn: () => copyText(pgnOf(game), 'ה-PGN הועתק ✓') }]);
    $('#load').onclick = async () => {
      const t = await askText('טעינת עמדה (FEN) או משחק (PGN)', '');
      if (t === null) return;
      const r = parseGameText(t);
      if (r.error) { toast(r.error, 'bad'); return; }
      game = r.game; view = null; persist(); render();
      toast(r.warn || 'נטען ✓', r.warn ? 'bad' : '');
    };
    $('#vs').onclick = () => {
      const g = shown();
      if (g.isGameOver()) { toast('המשחק בעמדה הזו כבר נגמר', 'bad'); return; }
      startGame({ mode: 'cpu', color: g.turn, level: playPrefs.level, startFen: g.fen(), tc: null });
    };
    $('#rv').onclick = () => { if (rv) { view = 0; openReview(); } else runReview(); };
    $('#rvStop').onclick = cancelRun;
    $('#rvNext').onclick = () => jumpMistake(1);
    $('#rvPrev').onclick = () => jumpMistake(-1);
    $('#rvClose').onclick = () => closeReview();
    $('#rvFlip').onclick = () => { board.flip(); st.orient = board.orientation; persist(); showReview(); };
    $('#rvGraph').addEventListener('click', (e) => {
      if (!rv) return;
      const r = e.currentTarget.getBoundingClientRect();
      go(Math.round(((e.clientX - r.left) / r.width) * (rv.ev.length - 1)));
    });
    board.set(game, st.orient || 'w');
    render();
    if (st.autoReview) { delete st.autoReview; localStorage.setItem(AKEY, JSON.stringify(st)); if (rv) { view = 0; openReview(); } else runReview(); }
  }

  // ================= פרופיל והגדרות =================
  // ================= המשחקים שלי ב-chess.com וב-lichess: סגנון, פתיחות, ניתוח =================
  const MKEY = 'ca-mine', DKEY = 'ca-mine-deep';
  const SPEED_HE = { bullet: 'בולט', blitz: 'בליץ', rapid: 'ראפיד', classical: 'קלאסי', daily: 'יומי' };
  const SRC_HE = { cc: 'chess.com', li: 'lichess' };
  let mineFilter = { src: 'all', speed: 'all' };
  const mineLoad = () => JSON.parse(localStorage.getItem(MKEY) || 'null') || { accounts: { cc: '', li: '' }, games: [], fetched: 0 };
  const mineSave = (d) => { try { localStorage.setItem(MKEY, JSON.stringify(d)); } catch (e) { d.games = d.games.slice(0, 80); localStorage.setItem(MKEY, JSON.stringify(d)); } };
  const deepLoad = () => JSON.parse(localStorage.getItem(DKEY) || '{}');

  // ---- הורדת משחקים ----
  const CC_DRAW = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
  const CC_HOW = { checkmated: 'mate', resigned: 'resign', timeout: 'time', abandoned: 'abandon', win: 'other' };
  function ccOpening(url) {
    if (!url) return '';
    const seg = decodeURIComponent(url.split('/').pop() || '').split('...')[0].replace(/-\d+\..*$/, '');
    return seg.replace(/-/g, ' ').trim();
  }
  async function fetchChessCom(user) {
    const u = user.toLowerCase().trim();
    const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`);
    if (r.status === 404) throw new Error(`לא נמצא משתמש "${user}" ב-chess.com`);
    if (!r.ok) throw new Error('chess.com לא עונה כרגע');
    const arch = (await r.json()).archives || [];
    const out = [];
    for (let i = arch.length - 1; i >= 0 && i >= arch.length - 6 && out.length < 80; i--) {
      const j = await (await fetch(arch[i])).json();
      for (const g of (j.games || []).reverse()) {
        if (g.rules !== 'chess' || out.length >= 80) continue;
        if (g.initial_setup && !g.initial_setup.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')) continue;
        const color = g.white.username.toLowerCase() === u ? 'w' : 'b';
        const me = color === 'w' ? g.white : g.black, op = color === 'w' ? g.black : g.white;
        const res = me.result === 'win' ? 'w' : CC_DRAW.includes(me.result) ? 'd' : 'l';
        const how = res === 'd' ? 'draw' : CC_HOW[res === 'w' ? op.result : me.result] || 'other';
        const p = parseGameText(g.pgn);
        if (!p.game || p.game.history.length < 2) continue;
        out.push({ src: 'cc', id: 'cc' + (g.uuid || g.url), url: g.url, date: g.end_time * 1000, color, rating: me.rating, opp: op.username, oppRating: op.rating,
          res, how, speed: g.time_class, opening: ccOpening(g.eco), moves: p.game.history.map((m) => m.san) });
      }
    }
    return out;
  }
  async function fetchLichess(user) {
    const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user.trim())}?max=80&opening=true&moves=true&clocks=false&evals=false&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`, { headers: { Accept: 'application/x-ndjson' } });
    if (r.status === 404) throw new Error(`לא נמצא משתמש "${user}" ב-lichess`);
    if (!r.ok) throw new Error('lichess לא עונה כרגע');
    const out = [], u = user.toLowerCase().trim();
    for (const line of (await r.text()).split('\n')) {
      if (!line.trim()) continue;
      const g = JSON.parse(line);
      if (g.variant !== 'standard' || ['aborted', 'noStart', 'created', 'started'].includes(g.status) || !g.moves) continue;
      const wu = g.players.white.user, color = wu && wu.id === u ? 'w' : 'b';
      const me = g.players[color === 'w' ? 'white' : 'black'], op = g.players[color === 'w' ? 'black' : 'white'];
      const res = !g.winner ? 'd' : g.winner[0] === color ? 'w' : 'l';
      const how = res === 'd' ? 'draw' : { mate: 'mate', resign: 'resign', outoftime: 'time', timeout: 'abandon' }[g.status] || 'other';
      const sp = { ultraBullet: 'bullet', correspondence: 'daily' }[g.speed] || g.speed;
      out.push({ src: 'li', id: 'li' + g.id, url: 'https://lichess.org/' + g.id, date: g.lastMoveAt || g.createdAt, color, rating: me.rating, opp: op.user ? op.user.name : 'AI ' + (op.aiLevel || ''), oppRating: op.rating,
        res, how, speed: sp, opening: g.opening ? g.opening.name : '', moves: g.moves.split(' ') });
      if (out.length >= 80) break;
    }
    return out;
  }
  async function mineRefresh(d) {
    const errs = [], all = [];
    const jobs = [];
    if (d.accounts.cc) jobs.push(fetchChessCom(d.accounts.cc).then((g) => all.push(...g)).catch((e) => errs.push(e.message || 'שגיאה ב-chess.com')));
    if (d.accounts.li) jobs.push(fetchLichess(d.accounts.li).then((g) => all.push(...g)).catch((e) => errs.push(e.message || 'שגיאה ב-lichess')));
    await Promise.all(jobs);
    if (all.length || !errs.length) { d.games = all.sort((a, b) => b.date - a.date); d.fetched = Date.now(); mineSave(d); }
    return errs;
  }

  // ---- ניתוח סגנון (בלי מנוע – מהמהלכים עצמם) ----
  function mineStats(games) {
    const s = { n: games.length, res: { w: 0, d: 0, l: 0 }, byColor: { w: { w: 0, d: 0, l: 0 }, b: { w: 0, d: 0, l: 0 } }, howW: {}, howL: {},
      castled: 0, castleMove: 0, long: 0, oppCastle: 0, qTrade: 0, oChecks: 0, oCaps: 0, oMoves: 0, checks: 0, caps: 0, myMoves: 0, earlyQ: 0, len: 0, shortDec: 0, dec: 0, shortLoss: 0,
      openings: { w: {}, b: {} }, first: { w: {}, vsE4: {}, vsD4: {} },
      longG: { n: 0, pts: 0 }, vs: { up: { n: 0, pts: 0 }, eq: { n: 0, pts: 0 }, down: { n: 0, pts: 0 } }, hours: { morning: { n: 0, pts: 0 }, noon: { n: 0, pts: 0 }, evening: { n: 0, pts: 0 }, night: { n: 0, pts: 0 } } };
    for (const g of games) {
      s.res[g.res]++; s.byColor[g.color][g.res]++;
      const pts = g.res === 'w' ? 1 : g.res === 'd' ? 0.5 : 0;
      if (g.rating && g.oppRating) { const df = g.oppRating - g.rating, k = df > 50 ? 'up' : df < -50 ? 'down' : 'eq'; s.vs[k].n++; s.vs[k].pts += pts; }
      if (g.moves.length >= 80) { s.longG.n++; s.longG.pts += pts; }
      const hr = new Date(g.date).getHours();
      if (!isNaN(hr)) { const k = hr < 6 ? 'night' : hr < 12 ? 'morning' : hr < 18 ? 'noon' : 'evening'; s.hours[k].n++; s.hours[k].pts += pts; }
      if (g.res === 'w') s.howW[g.how] = (s.howW[g.how] || 0) + 1;
      if (g.res === 'l') s.howL[g.how] = (s.howL[g.how] || 0) + 1;
      const mv = g.moves, mine = (i) => (i % 2 === 0) === (g.color === 'w');
      s.len += Math.ceil(mv.length / 2);
      if (g.res !== 'd') { s.dec++; if (mv.length <= 50) { s.shortDec++; if (g.res === 'l') s.shortLoss++; } }
      let myCastle = null, opCastle = null, myCount = 0, qEarly = false;
      mv.forEach((san, i) => {
        if (mine(i)) {
          myCount++;
          if (san.includes('+') || san.includes('#')) s.checks++;
          if (san.includes('x')) s.caps++;
          if (san.startsWith('O-O') && !myCastle) { myCastle = san.startsWith('O-O-O') ? 'L' : 'S'; s.castleMove += Math.ceil((i + 1) / 2); }
          if (san[0] === 'Q' && myCount <= 6) qEarly = true;
        } else {
          s.oMoves++; if (san.includes("+") || san.includes("#")) s.oChecks++; if (san.includes("x")) s.oCaps++;
          if (san.startsWith("O-O") && !opCastle) opCastle = san.startsWith("O-O-O") ? "L" : "S";
        }
      });
      if (qEarly) s.earlyQ++;
      s.myMoves += myCount;
      if (myCastle) { s.castled++; if (myCastle === 'L') s.long++; if (opCastle && opCastle !== myCastle) s.oppCastle++; }
      // פתיחות: השם שלנו (בעברית, עם מדריך) או השם מהאתר
      const ch = new Chess();
      for (const m of mv.slice(0, 30)) if (!ch.move(m)) break;
      const ours = openingNameOf(ch);
      for (const m of mv.slice(30, 50)) if (!ch.move(m)) break;
      if (mv.length >= 30 && !ch.board.some((p) => p === "Q" || p === "q")) s.qTrade++;
      const key0 = ours ? ours.name.split(' – ')[0] : (g.opening || '').split(':')[0].replace(/\s+with\s+.*$/i, '').replace(/\s+\S+\s+(Variation|Line|System)$/i, '').trim() || 'אחר';
      const mineSide = ours && OPENINGS.find((x) => x.id === ours.id).side === g.color;
      const key = ours && !mineSide ? 'נגד ' + key0 : key0;
      const o = s.openings[g.color][key] = s.openings[g.color][key] || { n: 0, pts: 0, id: mineSide ? ours.id : null, en: !ours };
      o.n++; o.pts += g.res === 'w' ? 1 : g.res === 'd' ? 0.5 : 0;
      const bump = (obj, k) => { if (!k) return; obj[k] = obj[k] || { n: 0, pts: 0 }; obj[k].n++; obj[k].pts += g.res === 'w' ? 1 : g.res === 'd' ? 0.5 : 0; };
      if (g.color === 'w') bump(s.first.w, mv[0]);
      else if (mv[0] === 'e4') bump(s.first.vsE4, mv[1]);
      else if (mv[0] === 'd4') bump(s.first.vsD4, mv[1]);
    }
    return s;
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  // סגנון: כל מדד מושווה ליריבים שלכם באותם משחקים – שחקנים ברמה שלכם (50 = בדיוק כמוהם).
  // מדדים ששייכים לשני הצדדים יחד (אורך משחק, החלפת מלכות) מושווים לשחקן טיפוסי.
  function styleOf(s, dd) {
    const n = s.n || 1, mm = s.myMoves || 1, om = s.oMoves || 1, dn = dd.length;
    const rel = (x, base, spread) => Math.max(0, Math.min(100, Math.round(50 + 50 * ((x - base) / spread))));
    const ratio = (a, b, spread) => (b > 0 ? rel(a / b, 1, spread) : null); // פי כמה מהיריבים
    const avgOf = (arr) => { const a = arr.filter((x) => x !== null); return a.length ? Math.round(a.reduce((p, q) => p + q, 0) / a.length) : 50; };
    const sum = (f) => dd.reduce((a, x) => a + f(x), 0);
    const M = {
      checks: s.checks / mm, oChecks: s.oChecks / om, caps: s.caps / mm, oCaps: s.oCaps / om,
      opp: s.castled >= 5 ? s.oppCastle / s.castled : null, qt: s.qTrade / n, len: s.len / n,
      sac: dn ? sum((x) => x.sac) : 0, oSac: dn ? sum((x) => x.oSac) : 0,
      tacSh: dn >= 5 && sum((x) => x.myPos) ? sum((x) => x.tacPos) / sum((x) => x.myPos) : null,
      oTacSh: dn >= 5 && sum((x) => x.oPos) ? sum((x) => x.oTacPos) / sum((x) => x.oPos) : null,
      endR: dn >= 5 ? dd.filter((x) => x.endReached).length / dn : null,
    };
    const R = {
      checks: ratio(M.checks, M.oChecks, 0.5), caps: ratio(M.caps, M.oCaps, 0.4), opp: M.opp !== null ? rel(M.opp, 0.15, 0.25) : null,
      qt: rel(M.qt, 0.3, 0.3), len: rel(M.len, 38, 15),
      sac: dn >= 5 && M.sac + M.oSac >= 3 ? rel((M.sac + 1) / (M.oSac + 1), 1, 1) : null,
      tacSh: M.tacSh !== null && M.oTacSh ? ratio(M.tacSh, M.oTacSh, 0.3) : null, endR: M.endR !== null ? rel(M.endR, 0.45, 0.35) : null,
    };
    const dims = { aggr: avgOf([R.checks, R.opp, R.sac]), sharp: avgOf([R.caps, R.tacSh]), simp: R.qt, pat: avgOf([R.len, R.endR]) };
    const traits = [['🔥', 'תוקפנות', dims.aggr], ['⚔️', 'חדות וטקטיקה', dims.sharp], ['🧹', 'אוהבים לפשט', dims.simp], ['🧱', 'סבלנות', dims.pat]];
    const STY = {
      aggr: [['🔥 שחקן תוקף', 'אתם הולכים על המלך של היריב: יותר שחים והקרבות מהיריבים שלכם באותם משחקים, והרבה הצרחות לצדדים מנוגדים.'], ['🛡️ שחקן זהיר', 'אתם לא ממהרים לתקוף: פחות שחים והקרבות מהיריבים שלכם, ומעדיפים לשמור על עמדה בטוחה.']],
      sharp: [['⚔️ שחקן טקטי וחד', 'יותר מהיריבים שלכם, אתם נכנסים לעמדות מלאות באכילות, שבהן המהלך הטוב הוא מכה טקטית. אתם מרגישים טוב בבלגן.'], ['🧘 שחקן פוזיציוני', 'אתם מעדיפים עמדות שקטות, עם פחות אכילות ומכות טקטיות מהיריבים שלכם, ובונים את המשחק לאט.']],
      simp: [['🧹 שחקן שאוהב לפשט', 'אתם מחליפים מלכות מוקדם יותר מרוב השחקנים, ומעבירים את המשחק לעמדות פשוטות.'], ['🌪️ שומרים על המתח', 'אתם כמעט לא מחליפים מלכות מוקדם, ומעדיפים להשאיר כמה שיותר כלים על הלוח.']],
      pat: [['🧱 שחקן סבלני', 'המשחקים שלכם ארוכים ומגיעים הרבה לסיומים. אתם לא ממהרים להכריע.'], ['⚡ מכריעים מהר', 'המשחקים שלכם קצרים מהרגיל, ונגמרים לפני שמגיעים לסיום.']],
    };
    const SHORT = { aggr: ['אוהבים לתקוף', 'זהירים'], sharp: ['אוהבים עמדות חדות', 'מעדיפים עמדות שקטות'], simp: ['מפשטים מוקדם', 'שומרים על המתח'], pat: ['סבלניים', 'מכריעים מהר'] };
    const dev = Object.entries(dims).map(([k, v]) => [k, v - 50]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    let label = '🎯 שחקן מאוזן', text = 'אין לכם נטייה בולטת לצד מסוים: בכל המדדים אתם קרובים ליריבים שלכם ולשחקן טיפוסי. זה טוב, כי אתם משחקים לפי מה שהעמדה דורשת.';
    if (Math.abs(dev[0][1]) >= 12) {
      [label, text] = STY[dev[0][0]][dev[0][1] > 0 ? 0 : 1];
      if (Math.abs(dev[1][1]) >= 15) text += ` בנוסף, אתם ${SHORT[dev[1][0]][dev[1][1] > 0 ? 0 : 1]}.`;
    }
    // ההוכחות – המספרים שלכם מול שחקן טיפוסי (אותו חישוב בדיוק כמו הסגנון)
    const tag = (r, w) => (r >= 62 ? `<span class="st-more">יותר ${w}</span>` : r <= 38 ? `<span class="st-less">פחות ${w}</span>` : `<span class="st-same">${w === 'מהיריבים' ? 'כמו היריבים' : 'כמו רוב השחקנים'}</span>`);
    const facts = [
      [`⚔️ ${(M.checks * 40).toFixed(1)} שחים ב-40 מהלכים (היריבים שלכם: ${(M.oChecks * 40).toFixed(1)})`, R.checks, 'מהיריבים'],
      [`🍽️ ${Math.round(M.caps * 100)}% מהמהלכים שלכם הם אכילות (היריבים: ${Math.round(M.oCaps * 100)}%)`, R.caps, 'מהיריבים'],
      R.sac !== null ? [`💥 הקרבות חומר שהמנוע אישר: ${M.sac} שלכם, ${M.oSac} של היריבים (ב-${dn} משחקים)`, R.sac, 'מהיריבים'] : null,
      R.tacSh !== null ? [`🎯 ב-${Math.round(M.tacSh * 100)}% מהעמדות שלכם המהלך הכי טוב היה אכילה או שח (אצל היריבים: ${Math.round(M.oTacSh * 100)}%)`, R.tacSh, 'מהיריבים'] : null,
      R.opp !== null ? [`↔️ הצרחות לצדדים מנוגדים: ${Math.round(M.opp * 100)}%`, R.opp, 'מהרגיל'] : null,
      [`👸 מלכות יורדות מהלוח עד מהלך 25 ב-${Math.round(M.qt * 100)}% מהמשחקים`, R.qt, 'מהרגיל'],
      [`📏 משחק ממוצע: ${Math.round(M.len)} מהלכים`, R.len, 'מהרגיל'],
      R.endR !== null ? [`♚ ${Math.round(M.endR * 100)}% מהמשחקים מגיעים לסיום`, R.endR, 'מהרגיל'] : null,
    ].filter(Boolean);
    return { traits, label, text, facts: facts.map(([t, r, w]) => `${t} · ${tag(r, w)}`), engine: dn >= 5 };
  }
  function tipsOf(s) {
    const t = [];
    const castlePct = pct(s.castled, s.n), avgCastle = s.castled ? s.castleMove / s.castled : 0;
    if (castlePct < 70) t.push(['🏰', `הצרחתם רק ב-${castlePct}% מהמשחקים. מלך באמצע הלוח הוא מטרה – הצריחו מוקדם.`, 'opguide/principles', '10 עקרונות הפתיחה']);
    else if (avgCastle > 12) t.push(['🏰', `אתם מצריחים בממוצע במהלך ${avgCastle.toFixed(0)} – מאוחר. נסו להצריח עד המהלך ה-10.`, 'opguide/principles', '10 עקרונות הפתיחה']);
    if (pct(s.earlyQ, s.n) > 30) t.push(['👑', `ב-${pct(s.earlyQ, s.n)}% מהמשחקים המלכה זזה כבר ב-6 המהלכים הראשונים. היריב מרוויח זמן כשהוא רודף אחריה.`, 'opguide/principles', 'עקרונות הפתיחה']);
    const tl = s.howL.time || 0;
    if (s.res.l >= 4 && pct(tl, s.res.l) >= 25) t.push(['⏱️', `${pct(tl, s.res.l)}% מההפסדים הם בגלל זמן. שחקו בקצב איטי יותר, או החליטו מהר יותר במהלכים פשוטים (מהלכים כפויים, החזרת כלי).`, null, null]);
    const ml = s.howL.mate || 0;
    if (s.res.l >= 4 && pct(ml, s.res.l) >= 25) t.push(['⚠️', `${pct(ml, s.res.l)}% מההפסדים הם במט. תרגלו דפוסי מט – כדי לזהות אותם לפני שהם קורים.`, 'rush', '🔥 רצף חידות']);
    if (s.dec >= 6 && pct(s.shortLoss, s.res.l) >= 40) t.push(['💥', `הרבה הפסדים קורים מהר (עד 25 מהלכים) – בדרך כלל זו טעות טקטית מוקדמת. לפני כל מהלך: מה היריב מאיים?`, 'puzzles', 'חידות טקטיות']);
    const sc = (c) => { const r = s.byColor[c], n = r.w + r.d + r.l; return n ? (r.w + r.d / 2) / n : null; };
    const w = sc('w'), b = sc('b');
    if (w !== null && b !== null && w - b > 0.15) t.push(['⚫', `עם שחור אתם מצליחים הרבה פחות (${Math.round(b * 100)}% לעומת ${Math.round(w * 100)}% בלבן). כדאי לחזק הגנה קבועה נגד 1.e4 ונגד 1.d4.`, 'learn/openings', 'הגנות לשחור']);
    if (w !== null && b !== null && b - w > 0.15) t.push(['⚪', `עם לבן אתם מצליחים פחות (${Math.round(w * 100)}% לעומת ${Math.round(b * 100)}% בשחור). בחרו פתיחה לבנה אחת ותלמדו אותה לעומק.`, 'learn/openings', 'פתיחות ללבן']);
    for (const c of ['w', 'b']) {
      const worst = Object.entries(s.openings[c]).filter(([, o]) => o.n >= 3 && o.pts / o.n < 0.4).sort((x, y) => x[1].pts / x[1].n - y[1].pts / y[1].n)[0];
      if (worst) t.push(['📉', `${c === 'w' ? 'בלבן' : 'בשחור'}, במשחקים של "${worst[0]}", הצלחתם רק ${pct(worst[1].pts, worst[1].n)}% ב-${worst[1].n} משחקים.`, worst[1].id ? 'opguide/' + worst[1].id : 'learn/openings', worst[1].id ? '📘 המדריך לפתיחה' : 'ללמוד פתיחות']);
    }
    const hrs = Object.entries(s.hours).filter(([, h]) => h.n >= 5).map(([k, h]) => [k, h.pts / h.n, h.n]);
    if (hrs.length >= 2) {
      hrs.sort((a, b) => a[1] - b[1]);
      const [lo, hi] = [hrs[0], hrs[hrs.length - 1]], HR = { morning: 'בבוקר', noon: 'בצהריים', evening: 'בערב', night: 'בלילה' };
      if (hi[1] - lo[1] >= 0.2) t.push(['🕐', `${HR[lo[0]]} אתם מצליחים רק ${Math.round(lo[1] * 100)}%, לעומת ${Math.round(hi[1] * 100)}% ${HR[hi[0]]}. אולי כדאי לשחק משחקים בדירוג פחות ${HR[lo[0]]}.`, null, null]);
    }
    if (s.vs.down.n >= 5 && s.vs.down.pts / s.vs.down.n < 0.55) t.push(['🎯', `נגד יריבים חלשים מכם אתם משיגים רק ${pct(s.vs.down.pts, s.vs.down.n)}%. זה סימן לטעויות "קלות" – לפני כל מהלך בדקו: מה היריב מאיים?`, 'rush', '🔥 רצף חידות']);
    if (!t.length) t.push(['🌟', 'לא מצאנו חולשה בולטת – כל הכבוד! המשיכו עם ניתוח עומק כדי למצוא איפה בדיוק מאבדים נקודות.', null, null]);
    return t;
  }

  // ---- ניתוח עומק במנוע: כל המשחקים, כל מהלך, ובדיקה כפולה של כל טעות ----
  const DV = 3; // גרסת הנתונים – ניתוח ישן מנותח מחדש
  let deepRun = null;
  function gamePhase(g) {
    let m = 0;
    for (const p of g.board) if (p) m += { q: 9, r: 5, b: 3, n: 3 }[p.toLowerCase()] || 0;
    return m <= 26 ? 'end' : 'mid';
  }
  const MATV = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  function material(ch) { let m = 0; for (const p of ch.board) if (p) m += (p === p.toUpperCase() ? 1 : -1) * MATV[p.toLowerCase()]; return m; }
  const deepTodo = (games, store) => games.filter((g) => !(store[g.id] && store[g.id].v === DV) && g.moves.length >= 10);
  // מריץ ברקע (גם כשעוברים למסך אחר באפליקציה), עם כמה מנועים במקביל
  function deepAnalyze(games) {
    if (deepRun) return deepRun.promise;
    const store = deepLoad(), todo = deepTodo(games, store);
    const NW = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    const workers = [];
    try { for (let k = 0; k < NW; k++) workers.push(new Worker('js/engine-worker.js' + VQ)); } catch (e) { workers.forEach((w) => w.terminate()); return Promise.resolve(store); }
    const total = todo.reduce((a, g) => a + Math.min(g.moves.length, 200) + 1, 0);
    const run = deepRun = { done: 0, total, games: todo.length, gamesDone: 0, t0: Date.now(), stop: false, listeners: new Set() };
    const tick = () => run.listeners.forEach((f) => f(run));
    let lock = null;
    const wake = async () => { try { if (navigator.wakeLock && !lock) lock = await navigator.wakeLock.request('screen'); } catch (e) { /* לא נתמך */ } };
    wake(); document.addEventListener('visibilitychange', wake);
    run.cancel = () => { run.stop = true; workers.forEach((w) => w.terminate()); };
    const analyzeGame = async (w, g) => {
      let seq = 0;
      const ask = (fen, timeMs) => new Promise((res) => { const id = ++seq; w.onmessage = (e) => { if (e.data.id === id) res(e.data.result); }; w.postMessage({ id, fen, opts: { depth: 64, timeMs } }); });
      const moves = g.moves.slice(0, 200), ch = new Chess(), ev = [], best = [], phase = [], fens = [], mat = [];
      const evalAt = async (c, i, timeMs) => {
        if (c.isGameOver()) { ev[i] = c.isCheckmate() ? (c.turn === 'w' ? -window.Engine.MATE : window.Engine.MATE) : 0; best[i] = null; return; }
        const r = await ask(c.fen(), timeMs);
        ev[i] = r ? (c.turn === 'w' ? r.score : -r.score) : 0;
        const bm = r && c.moves().find((x) => x.from === r.from && x.to === r.to && (!r.promotion || x.promotion === r.promotion));
        best[i] = bm ? { san: bm.san } : null;
      };
      // מעבר ראשון: כל עמדה
      for (let i = 0; i <= moves.length; i++) {
        if (run.stop) return false;
        fens.push(ch.fen()); mat.push(material(ch));
        await evalAt(ch, i, 300);
        phase.push(i < 20 ? 'open' : gamePhase(ch));
        run.done++; tick();
        if (i < moves.length && !ch.move(moves[i])) break;
      }
      const n = ev.length - 1, mine = (i) => (i % 2 === 0) === (g.color === 'w'), pov = (x) => (g.color === 'w' ? x : -x);
      // מעבר שני: כל מהלך שנראה כמו טעות – נבדק שוב, הרבה יותר לעומק, כדי לא להאשים בטעות שלא הייתה
      const wp = winPct;
      for (let i = 0; i < n; i++) {
        if (run.stop) return false;
        if (!mine(i)) continue;
        if (wp(pov(ev[i])) - wp(pov(ev[i + 1])) < 8) continue;
        await evalAt(new Chess(fens[i]), i, 1500);
        await evalAt(new Chess(fens[i + 1]), i + 1, 1500);
      }
      const gr = gradeGame({ start: Chess.START_FEN, moves: moves.slice(0, n), ev, best });
      const pz = [];
      gr.cls.forEach((c, i) => {
        if (!mine(i) || (c !== 'blunder' && c !== 'mistake') || !best[i] || best[i].san === moves[i]) return;
        const before = pov(ev[i]), after = pov(ev[i + 1]);
        if (before < -250 || (before > 1200 && after > 500)) return; // כבר אבוד, או עדיין מנצחים בקלות
        pz.push({ i, fen: fens[i], best: best[i].san, played: moves[i], bestScore: before, after, cls: c });
      });
      pz.sort((a, b) => (b.bestScore - b.after) - (a.bestScore - a.after));
      const ph = { open: { n: 0, bad: 0 }, mid: { n: 0, bad: 0 }, end: { n: 0, bad: 0 } };
      let blunders = 0, mistakes = 0, inacc = 0, firstBad = null, tac = 0, hang = 0, tacPos = 0, myPos = 0, bestHit = 0;
      gr.cls.forEach((c, i) => {
        if (!mine(i)) return;
        ph[phase[i]].n++;
        if (c === 'mistake' || c === 'blunder') {
          ph[phase[i]].bad++; if (firstBad === null) firstBad = i;
          if (best[i] && /[x+#]/.test(best[i].san)) tac++;          // היה מהלך טקטי (אכילה/שח) – ופספסתם
          if (best[i + 1] && best[i + 1].san.includes('x')) hang++; // אחרי המהלך שלכם היריב יכול לאכול
        }
        if (c === 'blunder') blunders++; if (c === 'mistake') mistakes++; if (c === 'inacc') inacc++;
        if (c !== 'book') { myPos++; if (c === 'best') bestHit++; if (i >= 16 && best[i] && /[x+#]/.test(best[i].san)) tacPos++; }
      });
      // יריב: אותם מדדים – כדי להשוות אתכם לשחקנים ברמה שלכם, באותם משחקים
      let oTacPos = 0, oPos = 0;
      gr.cls.forEach((c, i) => { if (mine(i) || c === 'book') return; oPos++; if (i >= 16 && best[i] && /[x+#]/.test(best[i].san)) oTacPos++; });
      // הקרבות: מהלך שמוותר על 2 רגלים ומעלה (ולא מקבלים מיד בחזרה) – והמנוע אומר שהעמדה לא נהייתה גרועה יותר.
      // (ויתור על חומר שהמנוע לא מאשר הוא פשוט טעות, ולא נספר כהקרבה)
      const sacsOf = (side) => {
        let k = 0;
        const sp = (x) => (side === 'w' ? x : -x);
        for (let i = side === 'w' ? 0 : 1; i + 2 <= n; i += 2) {
          const m0 = sp(mat[i]), m2 = sp(mat[i + 2]), m4 = sp(mat[Math.min(i + 4, n)]);
          if (m2 - m0 <= -2 && m4 - m0 <= -2 && sp(ev[i]) < 600 && sp(ev[i + 1]) >= sp(ev[i]) - 80) { k++; i += 4; }
        }
        return k;
      };
      const sac = sacsOf(g.color), oSac = sacsOf(g.color === 'w' ? 'b' : 'w');
      const clampE = (x) => Math.max(-1500, Math.min(1500, pov(x)));
      let maxE = -9999, minE = 9999;
      for (let i = 12; i < ev.length; i++) { maxE = Math.max(maxE, clampE(ev[i])); minE = Math.min(minE, clampE(ev[i])); }
      store[g.id] = { v: DV, acc: gr.acc[g.color], blunders, mistakes, inacc, ph, firstBad, pz: pz.slice(0, 3), maxE, minE, ev20: clampE(ev[Math.min(20, ev.length - 1)]),
        tac, hang, sac, oSac, tacPos, myPos, oTacPos, oPos, bestHit, endReached: phase.includes('end') };
      try { localStorage.setItem(DKEY, JSON.stringify(store)); } catch (e) { /* מלא */ }
      run.gamesDone++; tick();
      return true;
    };
    const queue = todo.slice();
    run.promise = Promise.all(workers.map(async (w) => { while (queue.length && !run.stop) await analyzeGame(w, queue.shift()); }))
      .then(() => {
        workers.forEach((w) => w.terminate()); document.removeEventListener('visibilitychange', wake);
        if (lock) lock.release().catch(() => {});
        if (deepRun === run) deepRun = null;
        run.finished = !run.stop; tick();
        if (run.finished && location.hash !== '#mine') toast('🔬 ניתוח המשחקים הסתיים – הדוח המלא מחכה במסך "הסגנון שלי"');
        return store;
      });
    return run.promise;
  }


  // ---- חידות מהמשחקים שלכם: הרגעים שבהם טעיתם ----
  const SOLVED_KEY = 'ca-mine-solved';
  const evTxt = (s) => (Math.abs(s) > 50000 ? (s > 0 ? 'מט בשבילכם' : 'מט נגדכם') : `${s > 0 ? '+' : ''}${(s / 100).toFixed(1)}`);
  function myPuzzles() {
    const deep = deepLoad(), d = mineLoad(), out = [];
    for (const g of d.games) {
      const x = deep[g.id];
      if (!x || !x.pz) continue;
      for (const p of x.pz) {
        const c0 = p.best[0];
        const piece = c0 === 'O' ? 'k' : c0 >= 'A' && c0 <= 'Z' ? c0.toLowerCase() : 'p';
        out.push({ ...p, id: 'm' + out.length, key: g.id + ':' + p.i, gid: g.id, opp: g.opp, color: g.color, date: g.date, solution: [p.best],
          name: `מול ${g.opp}`, theme: `מהלך ${Math.floor(p.i / 2) + 1} במשחק נגד ${g.opp}`, level: progress.level || 'intermediate',
          hint: `רמז: המהלך הטוב הוא עם ${PIECE_HE[piece] || 'אחד הכלים'}.`,
          explain: `במשחק שיחקתם <b class="san">${esc(p.played)}</b>, וההערכה ירדה מ-<bdi dir="ltr">${evTxt(p.bestScore)}</bdi> ל-<bdi dir="ltr">${evTxt(p.after)}</bdi>. המהלך שהמנוע מצא: <b class="san">${esc(p.best)}</b>.` });
      }
    }
    return out;
  }
  function myPzList() {
    const list = myPuzzles(), sv = JSON.parse(localStorage.getItem(SOLVED_KEY) || '{}');
    const done = list.filter((p) => sv[p.key]).length;
    shell({ back: 'mine', title: 'חידות מהמשחקים שלי' }, `
      <p class="lead">אלה הרגעים שבהם טעיתם במשחקים שלכם. בכל חידה: אותה עמדה בדיוק – והפעם מוצאים את המהלך הטוב. ככה לומדים מהטעויות של עצמכם.</p>
      ${list.length ? `<div class="mypz-head"><span><b>${done}/${list.length}</b> נפתרו</span><button class="btn primary" data-go="mypz/${(list.find((p) => !sv[p.key]) || list[0]).id}">▶ להתחיל</button></div>
      <div class="puzzle-grid">${list.map((p) => `<button class="puzzle-card" data-go="mypz/${p.id}">${sv[p.key] ? '<span class="lc-check">✓</span>' : ''}
        <div class="pz-board" data-fen="${p.fen}" data-or="${p.color}"></div>
        <div class="pz-info"><strong><bdi dir="ltr">${esc(p.opp)}</bdi></strong><small class="muted">מהלך ${Math.floor(p.i / 2) + 1} · ${p.cls === 'blunder' ? 'טעות חמורה' : 'טעות'}</small></div></button>`).join('')}</div>`
      : '<p class="muted center">עוד אין חידות. הריצו "ניתוח עומק" במסך הסגנון שלי – והטעויות מהמשחקים יהפכו לחידות.</p><button class="btn primary block" data-go="mine">למסך הסגנון שלי</button>'}`);
    $$('.pz-board').forEach((el) => { const b = new Board(el); b.interactive = false; b.set(new Chess(el.dataset.fen), el.dataset.or); });
  }

  function openAnalysis(g) {
    localStorage.setItem(AKEY, JSON.stringify({ startFen: Chess.START_FEN, moves: g.moves, orient: g.color, engine: true, autoReview: true }));
    location.hash = 'analysis';
  }

  // ---- הדוח המלא: תחום-תחום – איפה אתם חזקים ואיפה חלשים ----
  function reportOf(s, games, deep, chartPts) {
    const S = [], Wk = [];
    let A = null; // לאיזה תחום שייך הממצא (null = כללי)
    const add = (arr, w, icon, title, text, go, label) => arr.push({ w, icon, title, text, go, label, a: A });
    const P = (x) => Math.round(x * 100);
    const clamp = (x) => Math.max(5, Math.min(100, Math.round(x)));
    const sc = (o) => (o && o.n ? o.pts / o.n : null);
    const n = s.n, L = s.res.l, Wn = s.res.w;

    // ---------- תוצאות לפי צבע ----------
    A = null;
    const cw = s.byColor.w, cb = s.byColor.b, nw = cw.w + cw.d + cw.l, nb = cb.w + cb.d + cb.l;
    const sw = nw ? (cw.w + cw.d / 2) / nw : null, sb = nb ? (cb.w + cb.d / 2) / nb : null;
    if (nw >= 5 && nb >= 5) {
      if (sw - sb >= 0.12) { add(S, 3, '⚪', 'חזקים עם לבן', `${P(sw)}% בלבן לעומת ${P(sb)}% בשחור.`); add(Wk, 4, '⚫', 'חלשים יותר עם שחור', `רק ${P(sb)}% בשחור (${nb} משחקים). חסרה הגנה קבועה שאתם מכירים לעומק.`, 'learn/openings', 'הגנות לשחור'); }
      else if (sb - sw >= 0.12) { add(S, 3, '⚫', 'חזקים עם שחור', `${P(sb)}% בשחור – אתם יודעים להגיב ולהגן.`); add(Wk, 4, '⚪', 'לא מנצלים את הלבן', `רק ${P(sw)}% בלבן לעומת ${P(sb)}% בשחור, למרות שהלבן מתחיל.`, 'learn/openings', 'פתיחות ללבן'); }
      else if (Math.min(sw, sb) >= 0.55) add(S, 2, '⚖️', 'יציבים בשני הצבעים', `${P(sw)}% בלבן ו-${P(sb)}% בשחור.`);
    }

    // ---------- פתיחות ----------
    A = 'open';
    for (const c of ['w', 'b']) {
      const ent = Object.entries(s.openings[c]).filter(([, o]) => o.n >= 4);
      const best = ent.slice().sort((a, b) => b[1].pts / b[1].n - a[1].pts / a[1].n)[0];
      const worst = ent.slice().sort((a, b) => a[1].pts / a[1].n - b[1].pts / b[1].n)[0];
      const side = c === 'w' ? 'בלבן' : 'בשחור';
      if (best && best[1].pts / best[1].n >= 0.6) add(S, 3 + best[1].n / 10, '📗', `הנשק שלכם ${side}: ${best[0]}`, `${P(best[1].pts / best[1].n)}% ב-${best[1].n} משחקים. תמשיכו לשחק אותה ולהעמיק בה.`, best[1].id ? 'opguide/' + best[1].id : null, '📘 להעמיק');
      if (worst && worst !== best && worst[1].pts / worst[1].n < 0.45) add(Wk, 3 + worst[1].n / 10, '📕', `${side}, ${worst[0]}: לא הולך לכם`, `רק ${P(worst[1].pts / worst[1].n)}% ב-${worst[1].n} משחקים. למדו את הרעיונות שלה – או החליפו לפתיחה אחרת.`, worst[1].id ? 'opguide/' + worst[1].id : 'learn/openings', worst[1].id ? '📘 המדריך לפתיחה' : 'ללמוד פתיחות');
    }

    // ---------- חוזק היריב ----------
    A = null;
    const up = sc(s.vs.up), down = sc(s.vs.down);
    if (s.vs.up.n >= 5 && up >= 0.45) add(S, 4, '🦁', 'לא נבהלים מחזקים', `${P(up)}% מול יריבים חזקים מכם (${s.vs.up.n} משחקים).`);
    if (s.vs.up.n >= 5 && up < 0.25) add(Wk, 2, '🧗', 'קשה מול יריבים חזקים', `${P(up)}% מול יריבים חזקים מכם. נתחו את ההפסדים האלה – שם הלמידה הכי גדולה.`);
    if (s.vs.down.n >= 5 && down >= 0.8) add(S, 3, '🎯', 'מנצחים את מי שצריך', `${P(down)}% מול יריבים חלשים מכם (${s.vs.down.n} משחקים).`);
    if (s.vs.down.n >= 5 && down < 0.6) add(Wk, 4, '🎯', 'מאבדים נקודות מול חלשים', `רק ${P(down)}% מול יריבים חלשים מכם. בדרך כלל אלה טעויות של חוסר ריכוז.`, 'rush', '🔥 רצף חידות');

    // ---------- איך המשחקים נגמרים ----------
    const lt = (s.howL.time || 0) / (L || 1), lm = (s.howL.mate || 0) / (L || 1), wm = (s.howW.mate || 0) / (Wn || 1), wt = (s.howW.time || 0) / (Wn || 1);
    A = 'time';
    if (L >= 4 && lt >= 0.25) add(Wk, 5, '⏱️', 'מפסידים בזמן', `${P(lt)}% מההפסדים הם בזמן. החליטו מהר יותר במהלכים פשוטים, או שחקו בקצב איטי יותר.`);
    else if (n >= 10 && L >= 3 && lt <= 0.08) add(S, 2, '⏱️', 'ניהול שעון טוב', 'כמעט אף פעם לא מפסידים בזמן.');
    if (Wn >= 4 && wt >= 0.3) add(S, 2, '⚡', 'לוחצים על השעון', `${P(wt)}% מהניצחונות הם בזמן – אתם משחקים מהר ובביטחון.`);
    A = 'king';
    if (L >= 4 && lm >= 0.3) add(Wk, 4, '👑', 'מקבלים מט', `${P(lm)}% מההפסדים הם במט. שימו לב לבטיחות המלך ולאיומי מט.`, 'rush', '🔥 תרגול דפוסי מט');
    A = 'tac';
    if (Wn >= 4 && wm >= 0.3) add(S, 3, '⚔️', 'יודעים לסיים בהתקפה', `${P(wm)}% מהניצחונות הם במט – יש לכם עין להתקפה על המלך.`);

    // ---------- אורך המשחק ----------
    const lg = sc(s.longG), sl = s.shortLoss / (L || 1);
    A = 'end';
    if (s.longG.n >= 5 && lg >= 0.6) add(S, 3, '🧱', 'חזקים במשחקים ארוכים', `${P(lg)}% במשחקים של 40 מהלכים ומעלה – סבלנות וסיומים טובים.`);
    if (s.longG.n >= 5 && lg < 0.4) add(Wk, 3, '♚', 'משחקים ארוכים בורחים לכם', `רק ${P(lg)}% במשחקים של 40 מהלכים ומעלה.`, 'learn/endgames', 'לתרגל סיומים');
    A = 'tac';
    if (L >= 5 && sl >= 0.4) add(Wk, 4, '💥', 'קריסות מוקדמות', `${P(sl)}% מההפסדים נגמרים עד מהלך 25 – בדרך כלל טעות טקטית מוקדמת.`, 'puzzles', 'חידות טקטיות');

    // ---------- הרגלים בפתיחה ----------
    const cp = n ? s.castled / n : 0;
    A = 'king';
    if (cp >= 0.85 && s.castled && s.castleMove / s.castled <= 10) add(S, 2, '🏰', 'מלך בטוח ומוקדם', `מצריחים ב-${P(cp)}% מהמשחקים, בממוצע במהלך ${(s.castleMove / s.castled).toFixed(0)}.`);
    if (cp < 0.65) add(Wk, 3, '🏰', 'המלך נשאר באמצע', `מצריחים רק ב-${P(cp)}% מהמשחקים. מלך במרכז הוא מטרה.`, 'opguide/principles', 'עקרונות הפתיחה');
    A = 'open';
    if (n && s.earlyQ / n > 0.3) add(Wk, 2, '👸', 'מלכה מוקדמת מדי', `ב-${P(s.earlyQ / n)}% מהמשחקים המלכה יוצאת ב-6 המהלכים הראשונים, והיריב מרוויח זמן כשהוא רודף אחריה.`, 'opguide/principles', 'עקרונות הפתיחה');

    // ---------- מגמה ושעות ----------
    A = null;
    if (chartPts.length >= 8) {
      const d = chartPts[chartPts.length - 1].r - chartPts[0].r;
      if (d >= 40) add(S, 3, '📈', 'במגמת עלייה', `הדירוג עלה ב-${d} נקודות בתקופה הזו.`);
      else if (d <= -40) add(Wk, 2, '📉', 'הדירוג יורד', `ירידה של ${-d} נקודות. הפסקה קצרה ותרגול ממוקד יעזרו.`);
    }
    const HR = { morning: 'בבוקר', noon: 'בצהריים', evening: 'בערב', night: 'בלילה' };
    const hrs = Object.entries(s.hours).filter(([, h]) => h.n >= 5).map(([k, h]) => [k, h.pts / h.n]).sort((a, b) => a[1] - b[1]);
    if (hrs.length >= 2 && hrs[hrs.length - 1][1] - hrs[0][1] >= 0.2) {
      add(S, 1, '🕐', `במיטבכם ${HR[hrs[hrs.length - 1][0]]}`, `${P(hrs[hrs.length - 1][1])}% ${HR[hrs[hrs.length - 1][0]]}.`);
      add(Wk, 2, '🕐', `${HR[hrs[0][0]]} פחות הולך`, `${P(hrs[0][1])}% ${HR[hrs[0][0]]}, לעומת ${P(hrs[hrs.length - 1][1])}% ${HR[hrs[hrs.length - 1][0]]}. שחקו משחקים בדירוג פחות בשעות האלה.`);
    }

    // ---------- ניתוח המנוע ----------
    const dd = games.map((g) => [g, deep[g.id]]).filter(([, x]) => x && x.v === DV), dn = dd.length;
    let e20 = null, conv = null, save = null, tacN = null, rate = () => null, bl = null, acc = null, winN = 0, loseN = 0, tac = 0, hang = 0;
    if (dn) {
      const avg = (f) => dd.reduce((a, [, x]) => a + f(x), 0) / dn;
      acc = avg((x) => x.acc || 0); bl = avg((x) => x.blunders);
      tac = avg((x) => x.tac); hang = avg((x) => x.hang); tacN = tac + hang;
      e20 = avg((x) => Math.max(-400, Math.min(400, x.ev20)));
      const ph = { open: { n: 0, bad: 0 }, mid: { n: 0, bad: 0 }, end: { n: 0, bad: 0 } };
      dd.forEach(([, x]) => { for (const k in ph) { ph[k].n += x.ph[k].n; ph[k].bad += x.ph[k].bad; } });
      rate = (k) => (ph[k].n >= 8 ? (ph[k].bad / ph[k].n) * 100 : null);
      const winPos = dd.filter(([, x]) => x.maxE >= 300), losePos = dd.filter(([, x]) => x.minE > -9000 && x.minE <= -300);
      winN = winPos.length; loseN = losePos.length;
      if (winN) conv = winPos.filter(([g]) => g.res === 'w').length / winN;
      if (loseN) save = losePos.filter(([g]) => g.res !== 'l').length / loseN;
      A = null;
      if (acc >= 85) add(S, 5, '🎯', 'דיוק גבוה', `${Math.round(acc)}% דיוק ממוצע ב-${dn} המשחקים שהמנוע בדק.`);
      else if (acc < 70) add(Wk, 5, '🎯', 'הרבה מהלכים לא מדויקים', `${Math.round(acc)}% דיוק ממוצע. לפני כל מהלך: מה היריב רוצה? איזה כלי שלי לא מוגן?`, 'mypz', '🧩 חידות מהטעויות');
      A = 'tac';
      if (bl <= 0.3) add(S, 4, '🛡️', 'כמעט בלי טעויות גסות', `רק ${bl.toFixed(1)} טעויות חמורות למשחק בממוצע.`);
      else if (bl >= 1) add(Wk, 6, '💣', 'טעויות גסות', `${bl.toFixed(1)} טעויות חמורות בכל משחק בממוצע – זה המקום הכי מהיר להשתפר.`, 'mypz', '🧩 חידות מהטעויות');
      if (hang >= 0.5) add(Wk, 5, '🫥', 'משאירים כלים בלי הגנה', `בממוצע ${hang.toFixed(1)} פעמים במשחק, אחרי המהלך שלכם היריב יכול לאכול משהו. בדקו כל כלי לפני שמזיזים.`, 'mypz', '🧩 חידות מהטעויות');
      if (tac >= 0.5) add(Wk, 4, '🔍', 'מפספסים טקטיקות', `בממוצע ${tac.toFixed(1)} פעמים במשחק הייתה אכילה או שח חזקים – ולא ראיתם אותם.`, 'rush', '🔥 רצף חידות');
      if (dn >= 5 && tacN <= 0.3) add(S, 4, '🔍', 'ראייה טקטית טובה', 'כמעט לא מפספסים אכילות ושחים, וכמעט לא משאירים כלים מותקפים.');
      A = 'open';
      if (e20 >= 60) add(S, 3, '📖', 'יוצאים טוב מהפתיחה', `אחרי 10 מהלכים אתם בממוצע ביתרון של ${(e20 / 100).toFixed(1)} רגלים.`);
      else if (e20 <= -60) add(Wk, 4, '📖', 'נכנסים לבעיות בפתיחה', `אחרי 10 מהלכים אתם בממוצע בחיסרון של ${(-e20 / 100).toFixed(1)} רגלים.`, 'opguide/principles', 'עקרונות הפתיחה');
      A = 'conv';
      if (winN >= 3) {
        if (conv >= 0.8) add(S, 4, '🏆', 'מממשים יתרון', `מתוך ${winN} משחקים שהייתם בהם ביתרון ברור – ניצחתם ב-${P(conv)}%.`);
        else if (conv < 0.6) add(Wk, 5, '🏆', 'מפספסים ניצחונות', `הייתם ביתרון ברור ב-${winN} משחקים, אבל ניצחתם רק ב-${P(conv)}% מהם. כשאתם מובילים: פשטו, החליפו כלים, ואל תמהרו.`, 'learn/endgames', 'לתרגל סיומים');
      }
      A = 'def';
      if (loseN >= 3) {
        if (save >= 0.4) add(S, 3, '🔥', 'לא מוותרים', `ב-${P(save)}% מהמשחקים שהייתם בהם בצרות – הצלתם תיקו או ניצחון.`);
        else if (save < 0.15) add(Wk, 2, '🏳', 'קשה לחזור מעמדה רעה', 'כשאתם בחיסרון כמעט אף פעם לא מצילים. חפשו סיבוכים ומלכודות במקום לחכות.');
      }
    }

    // ---------- תחום-תחום: ציון + משפט ברור + למה + מה לתרגל ----------
    const f1 = (x) => x.toFixed(1);
    const areas = [];
    const area = (k, icon, name, inName, v, est, facts, go, label) => {
      if (v === null || isNaN(v)) return;
      const [inN, obj] = inName.split('|'); areas.push({ k, icon, name, inName: inN, obj, v: clamp(v), est, facts: facts.filter(Boolean), go, label,
        S: S.filter((x) => x.a === k), W: Wk.filter((x) => x.a === k) });
    };
    const ro = rate('open'), rm = rate('mid'), re = rate('end');
    area('open', '📖', 'פתיחה', 'בפתיחה|הפתיחה',
      dn ? 65 + e20 / 6 - (ro || 0) * 5 : 35 + cp * 50 - (n ? s.earlyQ / n : 0) * 40, !dn,
      [dn ? `אחרי 10 מהלכים אתם בממוצע ${Math.abs(e20) < 25 ? 'בעמדה שווה' : e20 > 0 ? `ביתרון של ${f1(e20 / 100)}` : `בחיסרון של ${f1(-e20 / 100)}`}.` : '',
       ro !== null ? `${f1(ro)}% מהמהלכים שלכם בפתיחה הם טעויות.` : '',
       !dn ? `מצריחים ב-${P(cp)}% מהמשחקים${n && s.earlyQ ? `, ומוציאים מלכה מוקדם ב-${P(s.earlyQ / n)}%` : ''}.` : ''],
      'learn/openings', 'ללמוד פתיחות');
    area('tac', '🔍', 'טקטיקה', 'בטקטיקה|הטקטיקה',
      dn ? 100 - tacN * 35 - bl * 10 : 85 - sl * 60 - lm * 30, !dn,
      [dn ? `${f1(bl)} טעויות חמורות למשחק בממוצע.` : '',
       dn ? `${f1(hang)} פעמים במשחק השארתם כלי שאפשר לאכול, ו-${f1(tac)} פעמים פספסתם אכילה או שח חזקים.` : '',
       L ? `${P(sl)}% מההפסדים נגמרים עד מהלך 25.` : ''],
      'rush', '🔥 רצף חידות');
    area('mid', '⚔️', 'משחק אמצע', 'במשחק האמצע|משחק האמצע',
      dn && rm !== null ? 100 - rm * 9 : null, false,
      [rm !== null ? `${f1(rm)}% מהמהלכים שלכם במשחק האמצע הם טעויות${ro !== null && re !== null ? ` (בפתיחה ${f1(ro)}%, בסיום ${f1(re)}%)` : ''}.` : ''],
      'puzzles', 'חידות טקטיות');
    area('end', '♚', 'סיום', 'בסיום|הסיומים',
      dn && re !== null ? (100 - re * 9) * (lg !== null ? 0.6 : 1) + (lg !== null ? lg * 40 : 0) : lg !== null && s.longG.n >= 4 ? lg * 100 : null, !(dn && re !== null),
      [re !== null ? `${f1(re)}% מהמהלכים שלכם בסיום הם טעויות.` : '',
       s.longG.n ? `${P(lg)}% נקודות במשחקים הארוכים (40 מהלכים ומעלה, ${s.longG.n} משחקים).` : ''],
      'learn/endgames', 'לתרגל סיומים');
    area('conv', '🏆', 'מימוש יתרון', 'במימוש יתרון|מימוש היתרון',
      conv !== null && winN >= 2 ? conv * 100 : null, false,
      [winN ? `הייתם ביתרון ברור ${winN === 1 ? "במשחק אחד" : `ב-${winN} משחקים`}, וניצחתם ב-${P(conv)}% ${winN === 1 ? "ממנו" : "מהם"}.` : ''],
      'learn/endgames', 'לתרגל סיומים');
    area('def', '🛡️', 'הגנה ועמידות', 'בהגנה|ההגנה',
      save !== null && loseN >= 2 ? 30 + save * 100 : s.vs.up.n >= 5 ? 30 + up * 120 : null, !(save !== null && loseN >= 2),
      [loseN ? `הייתם בצרות ${loseN === 1 ? "במשחק אחד" : `ב-${loseN} משחקים`}, והצלתם ${P(save)}% ${loseN === 1 ? "ממנו" : "מהם"}.` : '',
       s.vs.up.n ? `${P(up || 0)}% נקודות מול יריבים חזקים מכם.` : ''],
      'puzzles', 'חידות טקטיות');
    area('king', '👑', 'בטיחות המלך', 'בבטיחות המלך|בטיחות המלך',
      n >= 5 ? 100 - (L >= 3 ? lm * 110 : 0) - (1 - cp) * 50 : null, false,
      [`מצריחים ב-${P(cp)}% מהמשחקים.`, L ? `${P(lm)}% מההפסדים שלכם הם במט.` : ''],
      'rush', '🔥 תרגול דפוסי מט');
    area('time', '⏱️', 'ניהול זמן', 'בניהול הזמן|ניהול הזמן',
      L >= 3 ? 100 - lt * 200 : null, false,
      [`${P(lt)}% מההפסדים שלכם הם בזמן.`, Wn ? `${P(wt)}% מהניצחונות הם בזמן.` : ''],
      'rush', '🔥 רצף חידות (החלטות מהירות)');

    S.sort((a, b) => b.w - a.w); Wk.sort((a, b) => b.w - a.w);
    return { areas, S: S.filter((x) => !x.a).slice(0, 5), W: Wk.filter((x) => !x.a).slice(0, 5), dn };
  }
  function reportHtml(rp) {
    const grade = (v) => (v >= 75 ? ['חזק', 'var(--good)', 'g-good'] : v >= 55 ? ['בסדר', 'var(--gold)', 'g-mid'] : ['חלש', 'var(--bad)', 'g-bad']);
    const lowest = rp.areas.length >= 2 ? rp.areas.reduce((m, a) => (a.v < m.v ? a : m)) : null;
    const verdict = (a) => (a.v >= 75 ? `${a.inName} אתם חזקים 💪` : a.v >= 55 ? (a === lowest ? `${a.inName} אתם בסדר – אבל זה התחום הכי חלש שלכם` : `${a.inName} אתם בסדר – יש עוד מקום לשיפור`) : `${a.inName} אתם חלשים – כאן הכי כדאי להתאמן`);
    const item = (x) => `<div class="rp-item"><span class="rp-ic">${x.icon}</span><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p>${x.go ? `<button class="btn small" data-go="${x.go}">${esc(x.label)} ←</button>` : ''}</div></div>`;
    const sorted = rp.areas.slice().sort((a, b) => a.v - b.v);
    const strong = sorted.filter((a) => a.v >= 75).reverse(), mid = sorted.filter((a) => a.v >= 55 && a.v < 75), weak = sorted.filter((a) => a.v < 55);
    const names = (arr) => arr.map((a) => `<b>${a.name}</b>`).join(', ');
    const card = (a) => {
      const [g, c, cls] = grade(a.v);
      const pts = [...a.facts.map((t) => ['•', esc(t)]), ...a.S.map((x) => ['✅', `<b>${esc(x.title)}</b> – ${esc(x.text)}`]), ...a.W.map((x) => ['❌', `<b>${esc(x.title)}</b> – ${esc(x.text)}`])];
      const go = (a.W.find((x) => x.go) || (a.v < 75 ? a : null));
      return `<div class="ra ${cls}">
        <div class="ra-head"><span class="ra-ic">${a.icon}</span><b class="ra-name">${a.name}</b><span class="ops-bar"><i style="width:${a.v}%;background:${c}"></i></span><b class="ra-g ${cls}">${g}${a.est ? '<sup title="הערכה בלי מנוע">*</sup>' : ''}</b></div>
        <p class="ra-v">${verdict(a)}</p>
        ${pts.length ? `<ul class="ra-why">${pts.map(([m, t]) => `<li><span>${m}</span><span>${t}</span></li>`).join('')}</ul>` : ''}
        ${go && go.go ? `<button class="btn small ${a.v < 55 ? 'primary' : ''}" data-go="${go.go}">${esc(go.label)} ←</button>` : ''}
      </div>`;
    };
    const plan = weak.concat(mid).map((a) => a.W.find((x) => x.go) || a).filter((x, i, arr) => x.go && arr.findIndex((y) => y.go === x.go) === i).slice(0, 3);
    const planName = (x) => (x.obj ? `לחזק את ${x.obj}` : x.title);
    return `<section class="og-sec report" id="report"><h2>📋 הדוח המלא שלכם</h2>
      <div class="rp-sum">
        ${strong.length ? `<p>💪 <span>אתם <b class="g-good-t">חזקים</b> ב: ${names(strong)}</span></p>` : ''}
        ${mid.length ? `<p>👌 <span>אתם <b class="g-mid-t">בסדר</b> ב: ${names(mid)}</span></p>` : ''}
        ${weak.length ? `<p>⚠️ <span>אתם <b class="g-bad-t">חלשים</b> ב: ${names(weak)}</span></p>` : lowest && lowest.v < 75 ? `<p>🎯 <span>אין תחום ממש חלש. <b class="g-bad-t">התחום הכי חלש</b> שלכם: <b>${lowest.name}</b></span></p>` : ''}
      </div>
      ${rp.dn ? `<p class="muted small">מבוסס על כל המשחקים + ${rp.dn} משחקים שהמנוע בדק מהלך-מהלך.</p>` : `<div class="rp-note">🔬 <span>חלק מהציונים (*) הם הערכה מהתוצאות בלבד, ותחום משחק האמצע חסר. להערכה מדויקת – תנו למנוע לבדוק את המשחקים.</span><button class="btn small primary" id="rpDeep">לנתח עכשיו</button></div>`}
      <h3>🔎 תחום אחרי תחום – מהחלש לחזק</h3>
      <div class="ra-list">${sorted.map(card).join('')}</div>
      ${rp.S.length || rp.W.length ? `<h3>🧭 עוד דברים שגילינו</h3><div class="rp-cols">
        ${rp.S.length ? `<div class="rp-col good">${rp.S.map(item).join('')}</div>` : ''}
        ${rp.W.length ? `<div class="rp-col bad">${rp.W.map(item).join('')}</div>` : ''}
      </div>` : ''}
      ${plan.length ? `<h3>🗓️ תוכנית האימון שלכם</h3><ol class="rp-plan">${plan.map((x) => `<li><div><b>${esc(planName(x))}</b><small>${esc(x.label)}</small></div><button class="btn small primary" data-go="${x.go}">להתחיל</button></li>`).join('')}</ol>` : ''}
    </section>`;
  }

  // ---- גרף דירוג ----
  function ratingChart(pts) {
    const W = 600, H = 170, px = 34, py = 16;
    const ys = pts.map((p) => p.r), lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(20, hi - lo);
    const x = (i) => px + (i / Math.max(1, pts.length - 1)) * (W - px - 8), y = (v) => py + (1 - (v - lo) / span) * (H - py * 2);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join('');
    const area = `${line}L${x(pts.length - 1).toFixed(1)},${H - py}L${x(0).toFixed(1)},${H - py}Z`;
    const d = (t) => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
    const peak = ys.indexOf(hi), last = pts.length - 1;
    return `<svg class="rchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="גרף דירוג">
      <defs><linearGradient id="rcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".28"/><stop offset="1" stop-color="var(--primary)" stop-opacity="0"/></linearGradient></defs>
      ${[0, 0.5, 1].map((f) => `<line x1="${px}" x2="${W - 8}" y1="${py + f * (H - py * 2)}" y2="${py + f * (H - py * 2)}" class="rc-grid"/>`).join('')}
      <path d="${area}" fill="url(#rcg)"/><path d="${line}" class="rc-line" vector-effect="non-scaling-stroke"/>
      <circle cx="${x(last)}" cy="${y(pts[last].r)}" r="5" class="rc-dot" vector-effect="non-scaling-stroke"/>
      ${peak !== last ? `<circle cx="${x(peak)}" cy="${y(hi)}" r="4" class="rc-peak" vector-effect="non-scaling-stroke"/>` : ''}
    </svg><div class="rc-labels"><span>${d(pts[0].t)}</span><span>שיא: <b>${hi}</b> · שפל: <b>${lo}</b></span><span>${d(pts[last].t)}</span></div>`;
  }
  const scoreRing = (p) => `<svg viewBox="0 0 64 64" class="mh-ring"><circle cx="32" cy="32" r="27" class="mr-bg"/><circle cx="32" cy="32" r="27" class="mr-fg" stroke-dasharray="${(p / 100) * 169.6} 169.6"/><text x="32" y="37" text-anchor="middle">${p}%</text></svg>`;

  // ---- המסך ----
  function mine() {
    const d = mineLoad();
    const has = d.accounts.cc || d.accounts.li;
    if (!has || mine.editing) {
      shell({ back: 'profile', title: 'המשחקים שלי באינטרנט' }, `<div class="mine">
        <p class="lead">מחברים את שם המשתמש שלכם, והאפליקציה מורידה את המשחקים האחרונים שלכם ומנתחת: <b>סגנון משחק</b>, <b>פתיחות</b> חזקות וחלשות, <b>איך אתם מנצחים ומפסידים</b> – ומה כדאי לשפר. כל משחק אפשר לפתוח בלוח הניתוח.</p>
        <section class="settings mine-form">
          <label class="mine-field"><span><b>chess.com</b> – שם משתמש</span><input id="ccUser" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="username" value="${esc(d.accounts.cc)}"></label>
          <label class="mine-field"><span><b>lichess</b> – שם משתמש</span><input id="liUser" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="username" value="${esc(d.accounts.li)}"></label>
        </section>
        <p class="muted small">אפשר למלא אחד או שניים. לא צריך סיסמה – משתמשים רק במשחקים הציבוריים. שמות המשתמש נשמרים רק במכשיר שלכם.</p>
        <button class="btn primary big block" id="connect">חיבור והורדת משחקים</button>
        ${has ? '<button class="btn block" id="cancelEdit">ביטול</button>' : ''}</div>`);
      $('#connect').onclick = async () => {
        const cc = $('#ccUser').value.trim(), li = $('#liUser').value.trim();
        if (!cc && !li) { toast('הכניסו לפחות שם משתמש אחד', 'bad'); return; }
        if (!/^[\w-]{0,30}$/.test(cc) || !/^[\w-]{0,30}$/.test(li)) { toast('שם משתמש יכול להכיל רק אותיות באנגלית, מספרים, _ ו--', 'bad'); return; }
        const b = $('#connect'); b.disabled = true; b.innerHTML = '<span class="thinking">מורידים משחקים</span>';
        const nd = { accounts: { cc, li }, games: [], fetched: 0 };
        const errs = await mineRefresh(nd);
        if (location.hash !== '#mine') return;
        if (!nd.games.length) { b.disabled = false; b.textContent = 'חיבור והורדת משחקים'; toast(errs[0] || 'לא נמצאו משחקים', 'bad'); return; }
        localStorage.removeItem(DKEY);
        mine.editing = false; if (errs.length) toast(errs.join(' · '), 'bad'); mine();
      };
      if ($('#cancelEdit')) $('#cancelEdit').onclick = () => { mine.editing = false; mine(); };
      return;
    }
    const games = d.games.filter((g) => (mineFilter.src === 'all' || g.src === mineFilter.src) && (mineFilter.speed === 'all' || g.speed === mineFilter.speed));
    const s = mineStats(games), deep = deepLoad();
    const st = styleOf(s, games.map((g) => deep[g.id]).filter((x) => x && x.v === DV));
    const deepLeft = deepTodo(d.games, deep).length;
    const srcs = [...new Set(d.games.map((g) => g.src))], speeds = [...new Set(d.games.map((g) => g.speed))].filter((x) => SPEED_HE[x]);
    const chip = (k, v, label) => `<button class="filter${mineFilter[k] === v ? ' on' : ''}" data-mf="${k}:${v}">${label}</button>`;
    // דירוג נוכחי לכל אתר וקצב (מהמשחק האחרון) ושינוי לאורך המשחקים שהורדו
    const rate = {};
    for (const g of d.games.slice().reverse()) { const k = g.src + ':' + g.speed; rate[k] = rate[k] || { first: g.rating, last: g.rating, n: 0 }; rate[k].last = g.rating; rate[k].n++; }
    const rateHtml = Object.entries(rate).filter(([, r]) => r.last).sort((a, b) => b[1].n - a[1].n).slice(0, 4).map(([k, r]) => {
      const [src, sp] = k.split(':'), dlt = r.last - r.first;
      return `<div><b>${r.last}</b><small>${SRC_HE[src]} · ${SPEED_HE[sp] || sp}${dlt ? ` <span class="${dlt > 0 ? 'up' : 'down'}">${dlt > 0 ? '▲' : '▼'}${Math.abs(dlt)}</span>` : ''}</small></div>`;
    }).join('');
    const bar = (r) => { const n = r.w + r.d + r.l || 1; return `<div class="wdl"><span class="w" style="width:${(r.w / n) * 100}%"></span><span class="d" style="width:${(r.d / n) * 100}%"></span><span class="l" style="width:${(r.l / n) * 100}%"></span></div>`; };
    const wdl = (r) => `<small class="muted"><bdi>${r.w}</bdi> נ׳ · <bdi>${r.d}</bdi> ת׳ · <bdi>${r.l}</bdi> ה׳</small>`;
    const opTable = (c) => {
      const rows = Object.entries(s.openings[c]).sort((a, b) => b[1].n - a[1].n).slice(0, 6);
      if (!rows.length) return '<p class="muted small">אין משחקים</p>';
      return `<div class="op-stats">${rows.map(([name, o]) => { const p = pct(o.pts, o.n); return `
        <div class="ops-row"><span class="ops-name"${o.en ? ' dir="ltr"' : ''}>${esc(name)}</span><span class="ops-n">${o.n}</span>
          <span class="ops-bar"><i style="width:${p}%;background:${p >= 55 ? 'var(--good)' : p >= 40 ? 'var(--gold)' : 'var(--bad)'}"></i></span><span class="ops-p">${p}%</span>
          ${o.id ? `<button class="ops-go" data-go="opguide/${o.id}" title="מדריך">📘</button>` : '<span></span>'}</div>`; }).join('')}</div>`;
    };
    const firstHtml = (obj, title) => { const e = Object.entries(obj).sort((a, b) => b[1].n - a[1].n).slice(0, 4); return e.length ? `<div class="first-row"><small>${title}</small>${e.map(([m, o]) => `<span class="chip"><bdi dir="ltr">${esc(m)}</bdi> · ${o.n} משח׳ · ${pct(o.pts, o.n)}%</span>`).join('')}</div>` : ''; };
    const HOW = { mate: 'מט', resign: 'כניעה', time: 'זמן', abandon: 'עזיבה', draw: 'תיקו', other: 'אחר' };
    const howHtml = (obj, total) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="chip">${HOW[k]} · ${pct(n, total)}%</span>`).join('') || '<span class="muted small">—</span>';
    const deepDone = games.filter((g) => deep[g.id] && deep[g.id].v === DV);
    const deepHtml = () => {
      if (!deepDone.length) return '<p class="muted small">המנוע בודק <b>כל מהלך בכל המשחקים</b>, וכל מהלך שנראה כמו טעות נבדק פעם שנייה לעומק – כדי שהדוח יהיה אמין. הוא מוצא: אחוז דיוק, כמה טעויות גסות, ובאיזה שלב של המשחק אתם טועים הכי הרבה. <b>וכל טעות הופכת לחידה</b> – כדי שתלמדו מהטעויות של עצמכם.</p>';
      const avg = (f) => deepDone.reduce((a, g) => a + f(deep[g.id]), 0) / deepDone.length;
      const ph = { open: { n: 0, bad: 0 }, mid: { n: 0, bad: 0 }, end: { n: 0, bad: 0 } };
      deepDone.forEach((g) => { for (const k in ph) { ph[k].n += deep[g.id].ph[k].n; ph[k].bad += deep[g.id].ph[k].bad; } });
      const rateOf = (k) => (ph[k].n ? (ph[k].bad / ph[k].n) * 100 : 0);
      const worst = ['open', 'mid', 'end'].filter((k) => ph[k].n >= 10).sort((a, b) => rateOf(b) - rateOf(a))[0];
      const PH = { open: ['📖', 'פתיחה', 'opguide/principles'], mid: ['⚔️', 'משחק אמצע', 'puzzles'], end: ['♚', 'סיום', 'learn/endgames'] };
      return `<section class="stats mine-stats"><div><b>${Math.round(avg((x) => x.acc || 0))}%</b><small>דיוק ממוצע</small></div><div><b>${avg((x) => x.blunders).toFixed(1)}</b><small>טעויות חמורות למשחק</small></div><div><b>${avg((x) => x.mistakes).toFixed(1)}</b><small>טעויות למשחק</small></div></section>
        <div class="phase-bars">${['open', 'mid', 'end'].map((k) => `<div class="ph-row"><span>${PH[k][0]} ${PH[k][1]}</span><span class="ops-bar"><i style="width:${Math.min(100, rateOf(k) * 4)}%;background:var(--bad)"></i></span><small>${rateOf(k).toFixed(1)}% טעויות</small></div>`).join('')}</div>
        ${worst ? `<p>הכי הרבה טעויות קורות לכם ב<b>${PH[worst][1]}</b>. <button class="btn small" data-go="${PH[worst][2]}">לתרגל ${PH[worst][1]} ←</button></p>` : ''}
        ${myPz.length ? `<button class="btn primary block" data-go="mypz">🧩 לתרגל ${myPz.length} חידות מהטעויות שלכם</button>` : ''}
        <p class="muted small">נותחו ${deepDone.length} משחקים. כל טעות שמצאנו הפכה לחידה – אותה עמדה, והפעם מוצאים את המהלך הטוב.</p>`;
    };
    const gameRow = (g) => {
      const dt = new Date(g.date), dd = isNaN(dt) ? '' : dt.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
      const dp = deep[g.id];
      return `<div class="mg-row res-${g.res}"><span class="mg-res">${g.res === 'w' ? '✓' : g.res === 'd' ? '½' : '✗'}</span>
        <span class="mg-main"><strong>${g.color === 'w' ? '⚪' : '⚫'} <bdi dir="ltr">${esc(g.opp)}</bdi> <small class="muted">(${g.oppRating || '?'})</small></strong>
        <small class="muted"><i class="src-dot ${g.src}"></i> ${SPEED_HE[g.speed] || g.speed} · ${dd} · ${Math.ceil(g.moves.length / 2)} מהלכים</small></span>${dp ? `<span class="acc-pill ${dp.acc >= 85 ? "hi" : dp.acc >= 70 ? "mid" : "lo"}" title="דיוק">${dp.acc}%</span>` : ''}
        <button class="btn small an-btn" data-an="${esc(g.id)}" title="ניתוח">📊<span class="an-l"> ניתוח</span></button><a class="mg-link" href="${esc(g.url)}" target="_blank" rel="noopener" title="פתיחה באתר">↗</a></div>`;
    };
    const myPz = myPuzzles(), solvedPz = JSON.parse(localStorage.getItem(SOLVED_KEY) || '{}');
    const pzLeft = myPz.filter((p) => !solvedPz[p.key]).length;
    // גרף: האתר+הקצב עם הכי הרבה משחקים בסינון
    const cnt = {};
    games.forEach((g) => { if (g.rating) { const k = g.src + ':' + g.speed; cnt[k] = (cnt[k] || 0) + 1; } });
    const topKey = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    const chartPts = topKey ? games.filter((g) => g.src + ':' + g.speed === topKey && g.rating).sort((a, b) => a.date - b.date).map((g) => ({ r: g.rating, t: g.date })) : [];
    const vsRow = (k, label) => { const v = s.vs[k]; return v.n ? `<div class="ph-row"><span>${label}</span><span class="ops-bar"><i style="width:${pct(v.pts, v.n)}%;background:${v.pts / v.n >= 0.55 ? 'var(--good)' : v.pts / v.n >= 0.4 ? 'var(--gold)' : 'var(--bad)'}"></i></span><small>${pct(v.pts, v.n)}% <span class="muted">(${v.n})</span></small></div>` : ''; };
    const HRS = [['morning', '🌅 בוקר'], ['noon', '☀️ צהריים'], ['evening', '🌆 ערב'], ['night', '🌙 לילה']];
    const hrsHtml = HRS.map(([k, l]) => { const h = s.hours[k]; const p = pct(h.pts, h.n); return `<div class="hr-col${h.n < 3 ? ' few' : ''}"><div class="hr-bar"><i style="height:${h.n ? Math.max(6, p) : 0}%;background:${p >= 55 ? 'var(--good)' : p >= 40 ? 'var(--gold)' : 'var(--bad)'}"></i></div><b>${h.n ? p + '%' : '—'}</b><small>${l}</small><small class="muted">${h.n} משח׳</small></div>`; }).join('');
    shell({ back: 'profile', title: 'הסגנון שלי', action: '<button class="icon-btn" id="mRefresh" aria-label="רענון">🔄</button>' }, `<div class="mine">
      ${s.n ? `<section class="mine-hero">
        <div class="mh-top"><div class="mh-acc">${d.accounts.cc ? `<span><i class="src-dot cc"></i><bdi dir="ltr">${esc(d.accounts.cc)}</bdi></span>` : ''}${d.accounts.li ? `<span><i class="src-dot li"></i><bdi dir="ltr">${esc(d.accounts.li)}</bdi></span>` : ''}</div><button class="mh-edit" id="mEdit">✏️ שינוי</button></div>
        <div class="mh-main">${scoreRing(pct(s.res.w + s.res.d / 2, s.n))}<div class="mh-txt"><small>הסגנון שלכם</small><strong>${st.label}</strong><span>${s.n} משחקים · <bdi>${s.res.w}</bdi> נ׳ · <bdi>${s.res.d}</bdi> ת׳ · <bdi>${s.res.l}</bdi> ה׳</span></div></div>
        ${myPz.length ? `<button class="mh-pz" data-go="mypz"><span>🧩</span><span><b>${myPz.length} חידות מהטעויות שלכם</b><small>${pzLeft ? `עוד ${pzLeft} לפתור` : 'פתרתם את כולן ✓'}</small></span><span>‹</span></button>` : ''}
      </section>` : `<div class="mine-acc"><button class="btn small" id="mEdit">✏️ שינוי משתמש</button></div>`}
      <div class="chips wrap">${chip('src', 'all', 'כל האתרים')}${srcs.length > 1 ? srcs.map((x) => chip('src', x, SRC_HE[x])).join('') : ''}${chip('speed', 'all', 'כל הקצבים')}${speeds.map((x) => chip('speed', x, SPEED_HE[x])).join('')}</div>
      ${!s.n ? '<p class="lead">אין משחקים בסינון הזה.</p>' : `
      ${reportHtml(reportOf(s, games, deep, chartPts))}
      <section class="stats mine-stats">${rateHtml}</section>
      ${chartPts.length >= 3 ? `<section class="og-sec"><h2>📈 הדירוג שלכם <small class="muted">${SRC_HE[topKey.split(':')[0]]} · ${SPEED_HE[topKey.split(':')[1]] || ''}</small></h2>${ratingChart(chartPts)}</section>` : ''}
      <section class="og-sec"><h2>📊 תוצאות</h2>${bar(s.res)}${wdl(s.res)}
        <div class="color-split"><div><small>⚪ בלבן</small>${bar(s.byColor.w)}${wdl(s.byColor.w)}</div><div><small>⚫ בשחור</small>${bar(s.byColor.b)}${wdl(s.byColor.b)}</div></div>
        <h3>💪 לפי חוזק היריב</h3><div class="traits">${vsRow('up', '⬆️ חזקים מכם')}${vsRow('eq', '↔️ בערך כמוכם')}${vsRow('down', '⬇️ חלשים מכם')}</div>
        <h3>🕐 לפי שעה ביום</h3><div class="hr-grid">${hrsHtml}</div></section>
      <section class="og-sec style-card"><h2>🎭 הסגנון שלכם: ${st.label}</h2><p>${st.text}</p>
        <div class="traits rel">${st.traits.map(([i, n, v]) => `<div class="ph-row"><span>${i} ${n}</span><span class="ops-bar"><i style="width:${v}%"></i><em></em></span><small>${v >= 62 ? 'גבוה' : v <= 38 ? 'נמוך' : 'רגיל'}</small></div>`).join('')}</div>
        <p class="muted small">הקו באמצע = היריבים שלכם באותם משחקים (שחקנים ברמה שלכם). ככה כל אחד מקבל את הסגנון שלו, ולא כולם יוצאים אותו דבר.</p>
        <h3>🧾 על מה זה מבוסס</h3><ul class="st-facts">${st.facts.map((t) => `<li>${t}</li>`).join('')}</ul>
        ${st.engine ? '' : '<p class="muted small">🔬 אחרי ניתוח העומק נוסיף גם הקרבות, עמדות חדות והגעה לסיומים, והסגנון יהיה מדויק יותר.</p>'}</section>
      <section class="og-sec"><h2>♟ הפתיחות שלכם</h2><h3>⚪ בלבן</h3>${opTable('w')}${firstHtml(s.first.w, 'מהלך ראשון:')}<h3>⚫ בשחור</h3>${opTable('b')}${firstHtml(s.first.vsE4, 'נגד <bdi dir="ltr">1.e4</bdi>:')}${firstHtml(s.first.vsD4, 'נגד <bdi dir="ltr">1.d4</bdi>:')}</section>
      <section class="og-sec"><h2>🏁 איך המשחקים נגמרים</h2><p><b>ניצחונות:</b> ${howHtml(s.howW, s.res.w)}</p><p><b>הפסדים:</b> ${howHtml(s.howL, s.res.l)}</p></section>
      <section class="og-sec" id="deepSec"><h2>🔬 ניתוח עומק במנוע</h2><div id="deepBody">${deepHtml()}</div>
        <div class="deep-prog" id="deepProg" hidden><span></span></div><p class="muted small center" id="deepTxt" hidden></p>
        ${deepLeft ? `<button class="btn block ${deepDone.length ? '' : 'primary'}" id="deepGo">🔬 ${deepDone.length ? `לנתח את ${deepLeft} המשחקים שנשארו` : `לנתח לעומק את כל ${deepLeft} המשחקים`} · בערך ${Math.max(1, Math.round(deepLeft * 35 / Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) / 60))} דק׳</button>
        <p class="muted small">הניתוח ממשיך ברקע גם כשעוברים למסך אחר באפליקציה. אם סוגרים את האפליקציה – מה שכבר נותח נשמר, וממשיכים מאותה נקודה.</p>` : '<p class="muted small center">✓ כל המשחקים נותחו במנוע</p>'}</section>
      <section class="og-sec"><h2>📜 משחקים אחרונים</h2><p class="muted small">"📊 ניתוח" פותח את המשחק בלוח הניתוח: ציון לכל מהלך, אחוז דיוק, ואיפה טעיתם.</p><div class="mg-list">${games.slice(0, mine.more ? 160 : 12).map(gameRow).join('')}</div>
        ${!mine.more && games.length > 12 ? `<button class="btn block" id="mMore">להציג את כל ${games.length} המשחקים</button>` : ''}</section>`}
      <p class="muted small center">עודכן: ${d.fetched ? new Date(d.fetched).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : '—'} · עד 80 משחקים אחרונים מכל אתר</p></div>`);
    $$('[data-mf]').forEach((b) => b.addEventListener('click', () => { const [k, v] = b.dataset.mf.split(':'); mineFilter[k] = v; mine(); }));
    $('#mEdit').onclick = () => { mine.editing = true; mine(); };
    if ($('#rpDeep')) $('#rpDeep').onclick = () => { $('#deepSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (!deepRun && $('#deepGo')) $('#deepGo').click(); };
    if ($('#mMore')) $('#mMore').onclick = () => { mine.more = true; const y = scrollY; mine(); scrollTo(0, y); };
    $('#mRefresh').onclick = async () => {
      const b = $('#mRefresh'); b.disabled = true; b.classList.add('spin');
      const errs = await mineRefresh(d);
      if (location.hash !== '#mine') return;
      if (errs.length) toast(errs.join(' · '), 'bad'); else toast('המשחקים עודכנו ✓');
      mine();
    };
    $$('[data-an]').forEach((b) => b.addEventListener('click', () => { const g = d.games.find((x) => x.id === b.dataset.an); if (g) openAnalysis(g); }));
    // התקדמות הניתוח – ממשיך ברקע גם כשעוברים למסך אחר
    const showRun = (r) => {
      const b = $('#deepGo'), prog = $('#deepProg'), txt = $('#deepTxt');
      if (!b) return;
      if (r.finished || r.stop) { if (location.hash === '#mine') mine(); return; }
      b.textContent = '⏹ לעצור (אפשר להמשיך אחר כך)'; prog.hidden = false; txt.hidden = false;
      const p = r.total ? r.done / r.total : 0, el = (Date.now() - r.t0) / 1000;
      const eta = p > 0.02 ? Math.max(1, Math.round((el / p - el) / 60)) : null;
      prog.firstElementChild.style.width = Math.round(p * 100) + '%';
      txt.textContent = `נותחו ${r.gamesDone} מתוך ${r.games} משחקים · ${Math.round(p * 100)}%${eta ? ` · נשארו בערך ${eta} דק׳` : ' · מחשבים כמה זמן נשאר…'}`;
    };
    if (deepRun) { deepRun.listeners.add(showRun); showRun(deepRun); }
    cleanup = () => { if (deepRun) deepRun.listeners.delete(showRun); };
    if ($('#deepGo')) $('#deepGo').onclick = () => {
      if (deepRun) { deepRun.cancel(); toast('הניתוח נעצר. מה שכבר נותח נשמר'); return; }
      if (!deepTodo(d.games, deepLoad()).length) { toast('כל המשחקים כבר נותחו ✓'); return; }
      deepAnalyze(d.games.slice().sort((a, b) => b.date - a.date));
      deepRun.listeners.add(showRun); showRun(deepRun);
    };
  }

  function profile() {
    const r = rankInfo(), cnt = (o) => Object.keys(o).length;
    const g = progress.games, total = g.w + g.d + g.l;
    const toggle = (k, label, desc) => `<label class="setting-row"><span><strong>${label}</strong><small>${desc}</small></span><input type="checkbox" class="switch" data-k="${k}" ${settings[k] ? 'checked' : ''}></label>`;
    const themes = [['green', 'ירוק'], ['wood', 'עץ'], ['walnut', 'אגוז'], ['blue', 'כחול'], ['ocean', 'ים'], ['purple', 'סגול'], ['coral', 'אלמוג'], ['gray', 'אפור'], ['night', 'לילה']];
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
        <button class="link-row" data-go="mine">🌐 המשחקים שלי ב-chess.com וב-lichess – ניתוח סגנון</button>
        <button class="link-row" data-go="level">${progress.level ? LEVEL_META[progress.level].icon : '📶'} הרמה שלי: <b>${progress.level ? LEVELS[progress.level] : 'לא נבחרה'}</b> – שינוי</button>
        <button class="link-row" data-go="guide">📖 מדריך לאפליקציה</button>
        <button class="link-row" data-go="welcome">👋 להציג שוב את מסך הפתיחה</button>
        <button class="link-row danger" id="reset">🗑️ איפוס כל ההתקדמות</button>
      </section>
      <p class="muted small center">אקדמיית שחמט · גרסה 6.3 · עובדת גם בלי אינטרנט</p>`);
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
      ${sec('📶', 'הרמות', '<p>כל התוכן מסומן ב-4 רמות: <b>מתחילים</b> (חוקים ורעיונות בסיסיים), <b>בינוניים</b> (טקטיקה ודפוסי מט), <b>מתקדמים</b> (אסטרטגיה ותורת הסיומים) ו<b>מומחים</b> (פתיחות עמוקות, קומבינציות היסטוריות וטכניקות קשות). בהתחלה כל אחד בוחר את הרמה שלו, והאפליקציה מציגה קודם את התוכן של הרמה הזו (מסומנת ב-★) וקובעת רמה מתאימה למחשב. אפשר להחליף רמה בכל רגע – בבית או בפרופיל – ובכל רשימה אפשר לבחור "הכול".</p><p>המחשב משחק ב-6 רמות, מ"מתחיל" ועד "אלוף".</p>')}
      ${sec('♜', 'פתיחות', '<p>הפתיחה היא תחילת המשחק. לכל פתיחה שני מצבים:</p><ul><li><b>לימוד</b> – עוברים מהלך-מהלך. החץ הירוק מראה מה יקרה, וההסבר אומר למה.</li><li><b>תרגול</b> – אתם משחקים את המהלכים שלכם, והמחשב משחק את הצד השני. 0 טעויות = 3 כוכבים.</li></ul><p>לכל פתיחה יש כמה <b>קווים</b>: הקו הראשי ווריאנטים חשובים (למשל גמביט אוונס באיטלקית או ברלין בספרדית). בוחרים קו ברשימה שליד "לימוד/תרגול". הקו מתפצל מהקו הראשי במקום שמסומן בהסבר.</p><p>רמז בתרגול נספר כטעות.</p><p><b>📘 מדריך:</b> לכל פתיחה יש מדריך מלא – למה היא טובה, הרעיונות, התוכנית, מה עושים כשהיריב יוצא מהספר וטעויות נפוצות. יש גם דף "10 עקרונות הפתיחה".</p><p><b>🎲 יריב מפתיע:</b> המחשב משחק את הפתיחה ופתאום סוטה מהספר. אתם משחקים 4 מהלכים, וכל מהלך מקבל ציון (★ מצוין, ✓ טוב, ?! סביר, ✗ טעות) והסבר.</p>')}
      ${sec('♚', 'סיומים', '<p>עמדות מסוף המשחק שכל שחקן צריך להכיר. יש שני סוגים:</p><ul><li><b>תקיפה</b> – לתת מט, להכתיר רגלי או לעצור רגלי של היריב.</li><li><b>הגנה</b> – המחשב תוקף, ואתם צריכים להחזיק מעמד מספר מהלכים בלי להפסיד.</li></ul><p>"טיפ" נותן הסבר על השיטה, "רמז" מראה מהלך טוב, ו"עמדה אחרת" נותן עוד עמדה מאותו סוג – כדי ללמוד את השיטה ולא רק לזכור עמדה אחת.</p>')}
      ${sec('🧩', 'חידות', '<p>בכל חידה יש מהלך מנצח. כשתמצאו אותו, היריב יגיב (אם צריך) ותמשיכו עד הסוף. אחרי הפתרון מופיע הסבר: <b>למה זה עובד</b>.</p><p>חידה שנפתרת בניסיון הראשון בלי רמזים מסומנת ב-✓. כל יום יש <b>חידת יום</b> עם בונוס.</p><p><b>🔥 רצף חידות:</b> חידות ברצף, מהקלות לקשות. טעות אחת – והרצף נגמר. נסו לשבור את השיא שלכם!</p>')}
      ${sec('♛', 'משחק – נגד המחשב או נגד חבר', '<p><b>נגד המחשב:</b> בוחרים צבע ורמה (1 עד 6, מ"מתחיל" ועד "אלוף"). אפשר לבטל מהלך, לבקש רמז ולסובב את הלוח.</p><p><b>איך מתחילים:</b> אפשר להתחיל מהעמדה הרגילה, ממהלך ראשון לבחירה (1.e4, 1.d4, 1.c4…) או מכל פתיחה וכל וריאנט שבאפליקציה – המשחק מתחיל אחרי מהלכי הפתיחה.</p><p><b>פרי-מוב:</b> בזמן שהמחשב חושב אפשר כבר להזיז את הכלי שלכם – המהלך מסומן באדום ומבוצע מיד אחרי מהלך המחשב (אם הוא עדיין חוקי). לחיצה על משבצת ריקה מבטלת.</p><p><b>🧑‍🏫 מאמן אישי:</b> (אפשר לכבות במסך המשחק) כל מהלך שלכם נבדק. אם הוא טעות גסה – משאיר כלי בלי הגנה או מאפשר מט – המאמן עוצר, מסביר מה היריב יכול לעשות ומאפשר לחשוב שוב.</p><p><b>📖 שם הפתיחה:</b> בזמן משחק ובלוח הניתוח הכותרת מראה באיזו פתיחה אתם נמצאים, וכשהמחשב יוצא מהספר מופיעה תזכורת לעקרונות.</p><p><b>נגד חבר:</b> שני שחקנים על אותו מכשיר. אפשר להפעיל סיבוב אוטומטי – הלוח מסתובב אחרי כל מהלך לשחקן שתורו. יש כפתור להצעת תיקו.</p><p><b>שעון:</b> אפשר לשחק בלי שעון או עם זמן – "5 דק׳" = 5 דקות לכל שחקן; "3+2" = 3 דקות ועוד 2 שניות על כל מהלך. מי שהזמן שלו נגמר – מפסיד.</p><p><b>ניווט:</b> הכפתורים ⏮ ◀ ▶ ⏭ (או החצים במקלדת) מראים עמדות קודמות. לחיצה על מהלך ברשימה קופצת אליו.</p><p>המשחק נשמר אוטומטית. בפסים שמעל ומתחת ללוח רואים את הכלים שנאכלו ומי מוביל בחומר (+3 = יתרון של 3 נקודות).</p>')}
      ${sec('🔍', 'לוח ניתוח', '<p>לוח חופשי שבו מזיזים את שני הצדדים. <b>מנוע הניתוח</b> מראה בפס שמעל הלוח מי עדיף (מספר חיובי = הלבן עדיף, שלילי = השחור; #3 = מט בשלושה מהלכים), ומצייר חץ למהלך הטוב ביותר.</p><p>אפשר לטעון עמדה (FEN) או משחק שלם (PGN) – למשל משחק שהעתקתם מאתר אחר – ולהעתיק אותם החוצה. ומכל עמדה בלוח אפשר להתחיל משחק נגד המחשב.</p><p><b>📊 ניתוח משחק:</b> בסוף כל משחק (או בכפתור "ניתוח") המחשב בודק כל מהלך ונותן לו ציון: 📖 תורת פתיחות, ★ הטוב ביותר, ✓ טוב, ?! אי-דיוק, ? טעות, ?? טעות חמורה. רואים <b>אחוז דיוק</b> לכל צד, <b>גרף</b> של מי עדיף לאורך המשחק (לחיצה על הגרף קופצת לרגע הזה), ובכל טעות: <span style="color:#2f9e57">חץ ירוק</span> = מה היה עדיף, <span style="color:#d93b30">חץ אדום</span> = התשובה של היריב. "הטעות הבאה" קופץ ישר לרגעים החשובים.</p>')}
      ${sec('🌐', 'הסגנון שלי – chess.com ו-lichess', '<p><b>📋 הדוח המלא:</b> במקום אחד – כרטיס שחקן עם ציון לכל תחום (פתיחה, טקטיקה, משחק אמצע, סיום, מימוש יתרון, הגנה, ניהול זמן), רשימת חוזקות וחולשות עם המספרים שמוכיחים אותן, ותוכנית אימון עם כפתור לכל שלב. אחרי ניתוח במנוע הדוח מדויק יותר: הוא יודע אם אתם משאירים כלים בלי הגנה, מפספסים טקטיקות, מממשים יתרון ומצילים עמדות רעות.</p><p>בפרופיל (או בבית) מחברים שם משתמש ב-chess.com ו/או ב-lichess – בלי סיסמה, רק משחקים ציבוריים. האפליקציה מורידה עד 80 משחקים אחרונים מכל אתר ומראה: דירוג, תוצאות בלבן ובשחור, <b>הסגנון שלכם</b> (תוקפנות, סבלנות, בטיחות המלך, ניהול זמן), <b>הפתיחות</b> שלכם עם אחוזי הצלחה, איך המשחקים נגמרים, ו<b>מה כדאי לשפר</b> – עם קישור לתרגול המתאים.</p><p><b>🔬 ניתוח עומק:</b> המנוע בודק כל מהלך בכל המשחקים (ובודק כל טעות פעם שנייה לעומק), ממשיך ברקע ושומר את ההתקדמות, ומראה אחוז דיוק, טעויות למשחק ובאיזה שלב (פתיחה, אמצע, סיום) אתם טועים הכי הרבה. <b>כל טעות הופכת לחידה</b>: \"🧩 חידות מהטעויות שלכם\" מחזיר אתכם לאותה עמדה בדיוק, והפעם צריך למצוא את המהלך הטוב (גם מהלך טוב אחר מתקבל – המנוע בודק). יש גם גרף דירוג, תוצאות לפי חוזק היריב ולפי שעה ביום. ובכל משחק ברשימה – "📊 ניתוח" פותח אותו בלוח הניתוח עם ציון לכל מהלך.</p>')}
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
