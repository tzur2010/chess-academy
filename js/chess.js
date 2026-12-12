// מנוע חוקי שחמט: ייצוג לוח, יצירת מהלכים חוקיים, SAN, FEN ומצבי סיום.
// ריבועים: 0 = a8 ... 63 = h1 (שורה אחרי שורה מלמעלה למטה, כמו ב-FEN).
(function (global) {
  'use strict';

  const FILES = 'abcdefgh';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const B_DIR = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const R_DIR = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  const rowOf = (s) => s >> 3;
  const colOf = (s) => s & 7;
  const sq = (r, c) => r * 8 + c;
  const onBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const sqName = (s) => FILES[colOf(s)] + (8 - rowOf(s));
  const nameToSq = (n) => sq(8 - parseInt(n[1], 10), FILES.indexOf(n[0]));
  const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');
  const typeOf = (p) => p.toLowerCase();

  // טבלאות התקפה מוכנות מראש
  const KNIGHT_ATT = [], KING_ATT = [];
  for (let s = 0; s < 64; s++) {
    KNIGHT_ATT[s] = []; KING_ATT[s] = [];
    for (const [dr, dc] of N_OFF) if (onBoard(rowOf(s) + dr, colOf(s) + dc)) KNIGHT_ATT[s].push(sq(rowOf(s) + dr, colOf(s) + dc));
    for (const [dr, dc] of K_OFF) if (onBoard(rowOf(s) + dr, colOf(s) + dc)) KING_ATT[s].push(sq(rowOf(s) + dr, colOf(s) + dc));
  }

  class Chess {
    constructor(fen) {
      this.load(fen || START_FEN);
    }

    load(fen) {
      const parts = fen.trim().split(/\s+/);
      this.board = new Array(64).fill(null);
      let s = 0;
      for (const ch of parts[0]) {
        if (ch === '/') continue;
        if (/\d/.test(ch)) s += parseInt(ch, 10);
        else this.board[s++] = ch;
      }
      this.turn = parts[1] || 'w';
      const c = parts[2] || '-';
      this.castling = { K: c.includes('K'), Q: c.includes('Q'), k: c.includes('k'), q: c.includes('q') };
      this.ep = parts[3] && parts[3] !== '-' ? nameToSq(parts[3]) : -1;
      this.halfmove = parseInt(parts[4] || '0', 10);
      this.fullmove = parseInt(parts[5] || '1', 10);
      this.history = [];
      this.positions = [this.positionKey()];
      this.startFen = this.fen();
      this._legalCache = null;
    }

    clone() {
      const c = new Chess();
      c.board = this.board.slice();
      c.turn = this.turn;
      c.castling = { ...this.castling };
      c.ep = this.ep;
      c.halfmove = this.halfmove;
      c.fullmove = this.fullmove;
      c.history = this.history.slice();
      c.positions = this.positions.slice();
      c.startFen = this.startFen;
      return c;
    }

    fen() {
      let out = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = this.board[sq(r, c)];
          if (!p) { empty++; continue; }
          if (empty) { out += empty; empty = 0; }
          out += p;
        }
        if (empty) out += empty;
        if (r < 7) out += '/';
      }
      let cast = (this.castling.K ? 'K' : '') + (this.castling.Q ? 'Q' : '') + (this.castling.k ? 'k' : '') + (this.castling.q ? 'q' : '');
      return `${out} ${this.turn} ${cast || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.halfmove} ${this.fullmove}`;
    }

    positionKey() {
      return this.fen().split(' ').slice(0, 4).join(' ');
    }

    kingSquare(color) {
      const k = color === 'w' ? 'K' : 'k';
      return this.board.indexOf(k);
    }

    // האם הריבוע מותקף ע"י הצבע by
    isAttacked(s, by) {
      const b = this.board, r = rowOf(s), c = colOf(s);
      const up = by === 'w';
      // רגלים
      const pr = up ? r + 1 : r - 1; // רגלי לבן תוקף מלמטה
      const pawn = up ? 'P' : 'p';
      if (pr >= 0 && pr < 8) {
        if (c > 0 && b[sq(pr, c - 1)] === pawn) return true;
        if (c < 7 && b[sq(pr, c + 1)] === pawn) return true;
      }
      const N = up ? 'N' : 'n', K = up ? 'K' : 'k';
      for (const t of KNIGHT_ATT[s]) if (b[t] === N) return true;
      for (const t of KING_ATT[s]) if (b[t] === K) return true;
      const B = up ? 'B' : 'b', R = up ? 'R' : 'r', Q = up ? 'Q' : 'q';
      for (const [dr, dc] of B_DIR) {
        let rr = r + dr, cc = c + dc;
        while (onBoard(rr, cc)) {
          const p = b[sq(rr, cc)];
          if (p) { if (p === B || p === Q) return true; break; }
          rr += dr; cc += dc;
        }
      }
      for (const [dr, dc] of R_DIR) {
        let rr = r + dr, cc = c + dc;
        while (onBoard(rr, cc)) {
          const p = b[sq(rr, cc)];
          if (p) { if (p === R || p === Q) return true; break; }
          rr += dr; cc += dc;
        }
      }
      return false;
    }

    inCheck(color) {
      color = color || this.turn;
      const k = this.kingSquare(color);
      return k >= 0 && this.isAttacked(k, color === 'w' ? 'b' : 'w');
    }

    pseudoMoves() {
      const moves = [], b = this.board, me = this.turn, opp = me === 'w' ? 'b' : 'w';
      const add = (from, to, extra) => moves.push(Object.assign({ from, to, piece: b[from], captured: b[to] || null }, extra));
      for (let s = 0; s < 64; s++) {
        const p = b[s];
        if (!p || colorOf(p) !== me) continue;
        const t = typeOf(p), r = rowOf(s), c = colOf(s);
        if (t === 'p') {
          const dir = me === 'w' ? -1 : 1, startRow = me === 'w' ? 6 : 1, lastRow = me === 'w' ? 0 : 7;
          const pushPromo = (to, extra) => {
            if (rowOf(to) === lastRow) for (const pr of ['q', 'r', 'b', 'n']) add(s, to, Object.assign({ promotion: pr }, extra));
            else add(s, to, extra);
          };
          const one = sq(r + dir, c);
          if (!b[one]) {
            pushPromo(one);
            const two = sq(r + 2 * dir, c);
            if (r === startRow && !b[two]) add(s, two, { double: true });
          }
          for (const dc of [-1, 1]) {
            if (!onBoard(r + dir, c + dc)) continue;
            const to = sq(r + dir, c + dc);
            if (b[to] && colorOf(b[to]) === opp) pushPromo(to);
            else if (to === this.ep) add(s, to, { enPassant: true, captured: me === 'w' ? 'p' : 'P' });
          }
        } else if (t === 'n' || t === 'k') {
          for (const to of (t === 'n' ? KNIGHT_ATT : KING_ATT)[s]) {
            if (!b[to] || colorOf(b[to]) === opp) add(s, to);
          }
          if (t === 'k') this._castleMoves(s, add);
        } else {
          const dirs = t === 'b' ? B_DIR : t === 'r' ? R_DIR : B_DIR.concat(R_DIR);
          for (const [dr, dc] of dirs) {
            let rr = r + dr, cc = c + dc;
            while (onBoard(rr, cc)) {
              const to = sq(rr, cc);
              if (b[to]) { if (colorOf(b[to]) === opp) add(s, to); break; }
              add(s, to);
              rr += dr; cc += dc;
            }
          }
        }
      }
      return moves;
    }

    _castleMoves(s, add) {
      const me = this.turn, opp = me === 'w' ? 'b' : 'w', b = this.board;
      const home = me === 'w' ? 60 : 4;
      if (s !== home || this.isAttacked(home, opp)) return;
      const rook = me === 'w' ? 'R' : 'r';
      const kSide = me === 'w' ? this.castling.K : this.castling.k;
      const qSide = me === 'w' ? this.castling.Q : this.castling.q;
      if (kSide && !b[home + 1] && !b[home + 2] && b[home + 3] === rook &&
        !this.isAttacked(home + 1, opp) && !this.isAttacked(home + 2, opp)) add(home, home + 2, { castle: 'k' });
      if (qSide && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === rook &&
        !this.isAttacked(home - 1, opp) && !this.isAttacked(home - 2, opp)) add(home, home - 2, { castle: 'q' });
    }

    // ביצוע מהלך ללא בדיקות. מחזיר מצב לשחזור.
    _make(m) {
      const b = this.board;
      const undo = { m, castling: { ...this.castling }, ep: this.ep, halfmove: this.halfmove, fullmove: this.fullmove };
      const me = this.turn;
      b[m.to] = m.promotion ? (me === 'w' ? m.promotion.toUpperCase() : m.promotion) : b[m.from];
      b[m.from] = null;
      if (m.enPassant) b[m.to + (me === 'w' ? 8 : -8)] = null;
      if (m.castle) {
        const rookFrom = m.castle === 'k' ? m.to + 1 : m.to - 2;
        const rookTo = m.castle === 'k' ? m.to - 1 : m.to + 1;
        b[rookTo] = b[rookFrom]; b[rookFrom] = null;
      }
      // זכויות הצרחה
      const touch = (s) => {
        if (s === 60) { this.castling.K = false; this.castling.Q = false; }
        if (s === 4) { this.castling.k = false; this.castling.q = false; }
        if (s === 63) this.castling.K = false;
        if (s === 56) this.castling.Q = false;
        if (s === 7) this.castling.k = false;
        if (s === 0) this.castling.q = false;
      };
      touch(m.from); touch(m.to);
      this.ep = m.double ? (m.from + m.to) / 2 : -1;
      this.halfmove = (typeOf(m.piece) === 'p' || m.captured) ? 0 : this.halfmove + 1;
      if (me === 'b') this.fullmove++;
      this.turn = me === 'w' ? 'b' : 'w';
      return undo;
    }

    _unmake(u) {
      const m = u.m, b = this.board;
      this.turn = this.turn === 'w' ? 'b' : 'w';
      const me = this.turn;
      b[m.from] = m.piece;
      b[m.to] = m.enPassant ? null : m.captured;
      if (m.enPassant) b[m.to + (me === 'w' ? 8 : -8)] = m.captured;
      if (m.castle) {
        const rookFrom = m.castle === 'k' ? m.to + 1 : m.to - 2;
        const rookTo = m.castle === 'k' ? m.to - 1 : m.to + 1;
        b[rookFrom] = b[rookTo]; b[rookTo] = null;
      }
      this.castling = u.castling; this.ep = u.ep; this.halfmove = u.halfmove; this.fullmove = u.fullmove;
    }

    moves() {
      const key = this.positionKey();
      if (this._legalCache && this._legalCache.key === key) return this._legalCache.moves;
      const me = this.turn, legal = [];
      for (const m of this.pseudoMoves()) {
        const u = this._make(m);
        if (!this.inCheck(me)) legal.push(m);
        this._unmake(u);
      }
      for (const m of legal) m.san = this._san(m, legal);
      this._legalCache = { key, moves: legal };
      return legal;
    }

    // מהלכים חוקיים מהירים למנוע (ללא SAN וללא מטמון)
    legalFast() {
      const me = this.turn, legal = [];
      for (const m of this.pseudoMoves()) {
        const u = this._make(m);
        if (!this.inCheck(me)) legal.push(m);
        this._unmake(u);
      }
      return legal;
    }

    _san(m, legal) {
      let s;
      if (m.castle) s = m.castle === 'k' ? 'O-O' : 'O-O-O';
      else {
        const t = typeOf(m.piece);
        if (t === 'p') {
          s = m.captured ? FILES[colOf(m.from)] + 'x' + sqName(m.to) : sqName(m.to);
          if (m.promotion) s += '=' + m.promotion.toUpperCase();
        } else {
          s = t.toUpperCase();
          const rivals = legal.filter((o) => o !== m && o.to === m.to && o.piece === m.piece && o.from !== m.from);
          if (rivals.length) {
            const sameFile = rivals.some((o) => colOf(o.from) === colOf(m.from));
            const sameRow = rivals.some((o) => rowOf(o.from) === rowOf(m.from));
            if (!sameFile) s += FILES[colOf(m.from)];
            else if (!sameRow) s += (8 - rowOf(m.from));
            else s += sqName(m.from);
          }
          if (m.captured) s += 'x';
          s += sqName(m.to);
        }
      }
      const u = this._make(m);
      if (this.inCheck(this.turn)) {
        s += this.legalFast().length === 0 ? '#' : '+';
      }
      this._unmake(u);
      return s;
    }

    // מהלך לפי SAN ("Nf3") או אובייקט {from:'e2', to:'e4', promotion:'q'}
    move(arg) {
      const legal = this.moves();
      let m = null;
      if (typeof arg === 'string') {
        const clean = (x) => x.replace(/[+#!?]/g, '').replace(/0/g, 'O');
        m = legal.find((x) => clean(x.san) === clean(arg)) || null;
      } else if (arg) {
        const from = typeof arg.from === 'string' ? nameToSq(arg.from) : arg.from;
        const to = typeof arg.to === 'string' ? nameToSq(arg.to) : arg.to;
        m = legal.find((x) => x.from === from && x.to === to && (!x.promotion || x.promotion === (arg.promotion || 'q'))) || null;
      }
      if (!m) return null;
      this._make(m);
      this.history.push(m);
      this.positions.push(this.positionKey());
      this._legalCache = null;
      return m;
    }

    undo() {
      if (!this.history.length) return null;
      const target = this.history.slice(0, -1);
      const start = this.startFen;
      this.load(start);
      for (const m of target) this.move({ from: m.from, to: m.to, promotion: m.promotion });
      return true;
    }

    isCheckmate() { return this.inCheck() && this.moves().length === 0; }
    isStalemate() { return !this.inCheck() && this.moves().length === 0; }
    isThreefold() {
      const key = this.positionKey();
      return this.positions.filter((p) => p === key).length >= 3;
    }
    isInsufficient() {
      const pieces = this.board.filter((p) => p && typeOf(p) !== 'k');
      if (pieces.length === 0) return true;
      if (pieces.length === 1 && 'nb'.includes(typeOf(pieces[0]))) return true;
      return false;
    }
    isDraw() {
      return this.isStalemate() || this.isInsufficient() || this.isThreefold() || this.halfmove >= 100;
    }
    isGameOver() { return this.isCheckmate() || this.isDraw(); }

    // סיבת סיום בעברית
    resultText() {
      if (this.isCheckmate()) return this.turn === 'w' ? 'מט! השחור ניצח' : 'מט! הלבן ניצח';
      if (this.isStalemate()) return 'פט – תיקו';
      if (this.isInsufficient()) return 'תיקו – אין מספיק כוח למט';
      if (this.isThreefold()) return 'תיקו – חזרה משולשת';
      if (this.halfmove >= 100) return 'תיקו – חוק 50 המהלכים';
      return '';
    }
  }

  Chess.START_FEN = START_FEN;
  Chess.sqName = sqName;
  Chess.nameToSq = nameToSq;
  Chess.colorOf = colorOf;
  Chess.typeOf = typeOf;
  global.Chess = Chess;
})(typeof window !== 'undefined' ? window : globalThis);
