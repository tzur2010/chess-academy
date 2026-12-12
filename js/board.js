// רכיב לוח: ציור כלים (SVG), לחיצה/גרירה, אנימציה, חיצים והדגשות.
(function (global) {
  'use strict';
  const Chess = global.Chess;

  // כלים מצוירים בסגנון סטאונטון קלאסי – וקטוריים, חדים בכל גודל
  const BASE = '<path d="M10.2 39.6h24.6c.7 0 1.2-.5 1.2-1.2v-1.6c0-1.3-1-2.3-2.3-2.3H11.3c-1.3 0-2.3 1-2.3 2.3v1.6c0 .7.5 1.2 1.2 1.2z"/>';
  const COLLAR = '<path d="M13 34.6h19l-1-3.2H14z"/>';
  const SHAPES = {
    p: '<path d="M22.5 8.6a4.7 4.7 0 0 0-3.5 7.8c-1.9 1-3.1 2.7-3.1 4.7 0 1.7.8 3.2 2.1 4.2-3 1.7-6.2 5.1-6.5 9.4h22c-.3-4.3-3.5-7.7-6.5-9.4 1.3-1 2.1-2.5 2.1-4.2 0-2-1.2-3.7-3.1-4.7a4.7 4.7 0 0 0-3.5-7.8z"/>' + BASE,
    r: '<path d="M14.6 34.4 15.9 18h13.2l1.3 16.4z"/><path d="M12.4 16.4V8.2h4v3.2h3.6V8.2h5v3.2h3.6V8.2h4v8.2z"/><path d="M14 18.8h17l1.4-2.6H12.6z"/><path class="ln" d="M16.2 22.5h12.6M16.6 29h11.8"/>' + COLLAR + BASE,
    b: '<path d="M16.2 31.6c-2.4-6.8-.3-12.6 6.3-18.9 6.6 6.3 8.7 12.1 6.3 18.9z"/><circle cx="22.5" cy="10" r="2.6"/><path class="ln" d="M24.9 17.2l-4.2 5.3M17.4 28.2h10.2"/>' + COLLAR + BASE,
    n: '<path d="M13.4 34.6c0-5.9 1.8-9.4 6.8-13.2-1.9-.2-3.5.6-5.1 1.9-1.1 1-2.7 1.2-3.7.3l-1.5-1.3c-.9-.8-1.1-2.2-.4-3.2 2.5-3.5 5.8-6.8 8.7-9.1l.6-3.8 2.4 2.6 1.3-2.8 2 3.1c7 1.5 11.4 7.8 11.3 16l-.3 9.5z"/><circle class="eye" cx="18.6" cy="14.4" r="1.2"/><circle class="eye" cx="11.2" cy="20.4" r=".75"/><path class="ln" d="M29.6 13.2c1.9 2.8 2.8 6.3 2.7 10.4"/>' + BASE,
    q: '<path d="M13.8 31.6 10.6 16.4l5.6 7.5.9-11.1 3.6 9.3 1.8-10.9 1.8 10.9 3.6-9.3.9 11.1 5.6-7.5-3.2 15.2z"/><circle cx="10.6" cy="15.2" r="2.2"/><circle cx="17.1" cy="11.5" r="2.2"/><circle cx="22.5" cy="10.2" r="2.2"/><circle cx="27.9" cy="11.5" r="2.2"/><circle cx="34.4" cy="15.2" r="2.2"/><path class="ln" d="M15 27.8h15"/>' + COLLAR + BASE,
    k: '<path d="M21.2 13.6h2.6v6.6h-2.6z"/><path d="M14 31.6c-3.8-5.1-3.4-11.8 2.3-13.2 2.9-.7 5 .6 6.2 2.9 1.2-2.3 3.3-3.6 6.2-2.9 5.7 1.4 6.1 8.1 2.3 13.2z"/><path d="M21.2 4.4h2.6v3.2H27v2.6h-3.2v4.4h-2.6v-4.4H18V7.6h3.2z"/><path class="ln" d="M15.1 27.8h14.8"/>' + COLLAR + BASE,
  };
  function pieceSvg(p) {
    const white = p === p.toUpperCase();
    return `<svg class="piece ${white ? 'pw' : 'pb'}" viewBox="2.5 2.4 40 39.6">${SHAPES[p.toLowerCase()]}</svg>`;
  }

  class Board {
    constructor(el, opts) {
      this.el = el;
      this.opts = opts || {};
      this.orientation = 'w';
      this.game = null;
      this.selected = -1;
      this.lastMove = null;
      this.marks = {};
      this.dots = [];
      this.arrows = [];
      this.badge = null;
      // פרי-מוב: הצבע שמותר לו לתכנן מהלך כשהתור של היריב (null = כבוי)
      this.premoveColor = null;
      this.premove = null;
      this.interactive = true;
      this.el.classList.add('board');
      this.el.setAttribute('dir', 'ltr');
      this.el.addEventListener('pointerdown', (e) => this._down(e));
      this.el.addEventListener('pointermove', (e) => this._move(e));
      this.el.addEventListener('pointerup', (e) => this._up(e));
      this.el.addEventListener('pointercancel', () => this._cancelDrag());
    }

    // set(game, orientation, { animate: true })
    set(game, orientation, o) {
      this.game = game;
      if (orientation) this.orientation = orientation;
      this.selected = -1;
      const last = game.history[game.history.length - 1];
      this.lastMove = last ? [last.from, last.to] : null;
      this.render();
      if (o && o.animate && last) this._animate(last);
    }

    flip() { this.orientation = this.orientation === 'w' ? 'b' : 'w'; this.render(); }

    _xy(s) {
      let r = s >> 3, c = s & 7;
      if (this.orientation === 'b') { r = 7 - r; c = 7 - c; }
      return [c, r];
    }

    squareAt(x, y) {
      const r = this.el.getBoundingClientRect();
      const fx = Math.floor(((x - r.left) / r.width) * 8);
      const fy = Math.floor(((y - r.top) / r.height) * 8);
      if (fx < 0 || fx > 7 || fy < 0 || fy > 7) return -1;
      return this.orientation === 'w' ? fy * 8 + fx : (7 - fy) * 8 + (7 - fx);
    }

    render() {
      const g = this.game;
      if (!g) return;
      const S = global.Settings ? global.Settings.get() : {};
      const legal = new Set(), caps = new Set();
      if (this.selected >= 0 && S.showLegal !== false) {
        for (const m of this._mg().moves()) if (m.from === this.selected) { legal.add(m.to); if (m.captured) caps.add(m.to); }
      }
      for (const d of this.dots) legal.add(d);
      const checkSq = g.inCheck() ? g.kingSquare(g.turn) : -1;
      let html = '';
      for (let i = 0; i < 64; i++) {
        const s = this.orientation === 'w' ? i : 63 - i;
        const r = s >> 3, c = s & 7;
        const cls = ['sq', (r + c) % 2 ? 'dark' : 'light'];
        if (this.lastMove && (this.lastMove[0] === s || this.lastMove[1] === s)) cls.push('last');
        if (this.premove && (this.premove.from === s || this.premove.to === s)) cls.push('pre');
        if (s === this.selected) cls.push('sel');
        if (s === checkSq) cls.push('check');
        if (this.marks[s]) cls.push(this.marks[s]);
        if (legal.has(s)) cls.push('tgt');
        let inner = '';
        const p = g.board[s];
        if (p) inner += `<div class="pc" data-sq="${s}">${pieceSvg(p)}</div>`;
        if (this.badge && this.badge.sq === s) inner += `<span class="sq-badge ${this.badge.cls}">${this.badge.text}</span>`;
        if (legal.has(s)) inner += `<span class="${caps.has(s) || (p && this.dots.includes(s)) ? 'ring' : 'dot'}"></span>`;
        if (S.coords !== false) {
          if (this.orientation === 'w' ? c === 0 : c === 7) inner += `<span class="coord rank">${8 - r}</span>`;
          if (this.orientation === 'w' ? r === 7 : r === 0) inner += `<span class="coord file">${'abcdefgh'[c]}</span>`;
        }
        html += `<div class="${cls.join(' ')}">${inner}</div>`;
      }
      html += '<svg class="arrows" viewBox="0 0 8 8"></svg>';
      this.el.innerHTML = html;
      this._drawArrows();
    }

    _animate(m) {
      const pc = this.el.querySelector(`.pc[data-sq="${m.to}"]`);
      if (!pc) return;
      const [x1, y1] = this._xy(m.from), [x2, y2] = this._xy(m.to);
      pc.style.transition = 'none';
      pc.style.transform = `translate(${(x1 - x2) * 100}%, ${(y1 - y2) * 100}%)`;
      pc.style.zIndex = 9;
      pc.getBoundingClientRect();
      pc.style.transition = 'transform .18s ease-out';
      pc.style.transform = '';
      setTimeout(() => { pc.style.zIndex = ''; }, 200);
    }

    setArrows(list) {
      this.arrows = (list || []).map(([a, b, c]) => [typeof a === 'string' ? Chess.nameToSq(a) : a, typeof b === 'string' ? Chess.nameToSq(b) : b, c]);
      this._drawArrows();
    }

    _drawArrows() {
      const svg = this.el.querySelector('.arrows');
      if (!svg) return;
      const pt = (s) => { const [c, r] = this._xy(s); return [c + 0.5, r + 0.5]; };
      const COL = { good: '#2f9e57', bad: '#e0473a' };
      svg.innerHTML = '<defs>' + [['ah', 'var(--arrow)'], ['ah-good', COL.good], ['ah-bad', COL.bad]].map(([id, c]) => `<marker id="${id}" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${c}"/></marker>`).join('') + '</defs>' +
        this.arrows.map(([a, b, c]) => {
          const [x1, y1] = pt(a), [x2, y2] = pt(b);
          const len = Math.hypot(x2 - x1, y2 - y1), k = (len - 0.35) / len;
          return `<line x1="${x1}" y1="${y1}" x2="${x1 + (x2 - x1) * k}" y2="${y1 + (y2 - y1) * k}" stroke="${COL[c] || 'var(--arrow)'}" stroke-width="0.17" stroke-linecap="round" marker-end="url(#ah${c ? '-' + c : ''})" opacity="${c ? .85 : 1}"/>`;
        }).join('');
    }

    _preOn() { return !!(this.premoveColor && this.game && this.game.turn !== this.premoveColor); }
    // עמדה ליצירת מהלכים: בפרי-מוב – אותה עמדה, אבל כאילו התור שלנו
    _mg() {
      const g = this.game;
      if (!this._preOn()) return g;
      const f = g.fen().split(' ');
      f[1] = this.premoveColor; f[3] = '-';
      if (!this._preG || this._preKey !== f.join(' ')) { this._preKey = f.join(' '); try { this._preG = new Chess(this._preKey); } catch (e) { this._preG = g; } }
      return this._preG;
    }
    cancelPremove() {
      if (!this.premove) return;
      this.premove = null; this.render();
      if (this.opts.onPremove) this.opts.onPremove(null);
    }

    _canMoveFrom(s) {
      const g = this.game;
      if (!this.interactive || !g || !g.board[s]) return false;
      const c = this._preOn() ? this.premoveColor : g.turn;
      if (Chess.colorOf(g.board[s]) !== c) return false;
      if (this.opts.canMove && !this.opts.canMove(c)) return false;
      return true;
    }

    _down(e) {
      if (!this.game || !this.interactive) return;
      const s = this.squareAt(e.clientX, e.clientY);
      if (s < 0) return;
      if (this.selected >= 0 && this.selected !== s && this._tryMove(this.selected, s)) return;
      if (this._canMoveFrom(s)) {
        this.selected = s;
        this.render();
        const pc = this.el.querySelector(`.pc[data-sq="${s}"]`);
        if (pc) {
          this.drag = { s, pc, x: e.clientX, y: e.clientY, moved: false };
          this.el.setPointerCapture(e.pointerId);
        }
      } else if (this.selected >= 0) {
        this.selected = -1;
        this.render();
      } else if (this.premove) {
        this.cancelPremove();
      }
    }

    _move(e) {
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 6) return;
      d.moved = true;
      d.pc.classList.add('dragging');
      d.pc.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
    }

    _up(e) {
      const d = this.drag;
      this.drag = null;
      if (!d || !d.moved) return;
      const s = this.squareAt(e.clientX, e.clientY);
      if (s >= 0 && s !== d.s && this._tryMove(d.s, s, true)) return;
      d.pc.style.transform = '';
      d.pc.classList.remove('dragging');
    }

    _cancelDrag() {
      if (this.drag) { this.drag.pc.style.transform = ''; this.drag.pc.classList.remove('dragging'); }
      this.drag = null;
    }

    // מחזיר true מיד אם המהלך חוקי; בחירת כלי בהכתרה נעשית אחר כך
    _tryMove(from, to, dragged) {
      const g = this.game;
      if (!this._canMoveFrom(from)) return false;
      const pre = this._preOn();
      const cands = this._mg().moves().filter((m) => m.from === from && m.to === to);
      if (!cands.length) return false;
      this.selected = -1;
      const done = (promotion) => {
        if (pre) { this.premove = { from, to, promotion }; this.render(); if (this.opts.onPremove) this.opts.onPremove(this.premove); return; }
        if (this.opts.onMove) this.opts.onMove({ from, to, promotion, dragged: !!dragged });
      };
      if (cands[0].promotion) {
        this.render();
        Board.askPromotion(pre ? this.premoveColor : g.turn).then(done);
      } else done(null);
      return true;
    }

    static askPromotion(color) {
      return new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.className = 'modal-back';
        wrap.innerHTML = `<div class="modal promo"><div class="modal-title">הכתרה – בחרו כלי</div><div class="promo-row">${['q', 'r', 'b', 'n']
          .map((t) => `<button data-t="${t}">${pieceSvg(color === 'w' ? t.toUpperCase() : t)}</button>`).join('')}</div></div>`;
        wrap.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          wrap.remove();
          resolve(b.dataset.t);
        });
        document.body.appendChild(wrap);
      });
    }
  }

  Board.pieceSvg = pieceSvg;
  global.Board = Board;
})(window);
