// מנוע שחמט מהיר, עצמאי (לא תלוי ב-chess.js):
// לוח 0x88 עם מספרים שלמים, גיבוב זובריסט, טבלת טרנספוזיציה, חיפוש PVS עם העמקה הדרגתית וחלונות שאיפה,
// צעד-ריק, הפחתת מהלכים מאוחרים (LMR), גיזום עתידני הפוך, מהלכי קילר והיסטוריה, חיפוש שקט,
// זיהוי חזרות ו-50 מהלכים, והערכה מדורגת (פתיחה/סיום) עם מבנה רגלים, רגלים חופשיים, צריחים בטורים פתוחים,
// זוג רצים, מגן המלך, וטכניקת סיום (דחיקת המלך לפינה, כולל מט ברץ ופרש לפינה הנכונה).
// ממשק: Engine.search(fen, { depth, timeMs, noise, avoidPositions }) → { from, to, promotion, score, nodes, depth }
// הריבועים בתוצאה: 0 = a8 ... 63 = h1, כמו ב-chess.js. הציון מנקודת המבט של הצד שתורו.
(function (global) {
  'use strict';
  const MATE = 100000, INF = 1000000, MATE_BOUND = MATE - 1000;
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BLACK = 8;
  const FROM_CH = { p: P, n: N, b: B, r: R, q: Q, k: K };
  const PROMO_CH = ['', '', 'n', 'b', 'r', 'q', ''];
  const VAL = [0, 100, 320, 330, 500, 900, 20000];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];
  const KN = [-33, -31, -18, -14, 14, 18, 31, 33], KG = [-17, -16, -15, -1, 1, 15, 16, 17];
  const BD = [-17, -15, 15, 17], RD = [-16, -1, 1, 16], QD = BD.concat(RD);
  const SQ = new Int16Array(64);
  for (let i = 0; i < 64; i++) SQ[i] = ((i >> 3) << 4) | (i & 7);
  const to64 = (x) => ((x >> 4) << 3) | (x & 7);

  // ---------- טבלאות מיקום (מנקודת מבט הלבן, אינדקס 0 = a8) ----------
  const PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  };
  const KING_EG = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  const EG_VAL = [0, 110, 300, 320, 520, 940, 0];
  // MG/EG[כלי][ריבוע 0x88] – כולל ערך חומרי, מנקודת מבט בעל הכלי
  const MG = [], EG = [];
  for (let pc = 0; pc < 16; pc++) { MG.push(new Int16Array(128)); EG.push(new Int16Array(128)); }
  for (let t = 1; t <= 6; t++) {
    for (let i = 0; i < 64; i++) {
      const x = SQ[i];
      for (const black of [0, 1]) {
        const idx = black ? (i ^ 56) : i; // שיקוף לשחור
        const pc = t | (black ? BLACK : 0);
        MG[pc][x] = VAL[t] * (t === K ? 0 : 1) + PST[t][idx];
        let e = EG_VAL[t] + (t === K ? KING_EG[idx] : PST[t][idx]);
        if (t === P) e += (6 - (idx >> 3)) * 8; // בסיום רגלי מתקדם שווה יותר
        EG[pc][x] = e;
      }
    }
  }
  const PASS_MG = [0, 5, 10, 15, 25, 40, 60, 0], PASS_EG = [0, 10, 20, 35, 60, 95, 140, 0];

  // ---------- גיבוב זובריסט (שני חצאים של 32 ביט) ----------
  let seed = 0x9e3779b9 | 0;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128);
  for (let i = 0; i < ZL.length; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
  const ZCL = new Int32Array(16), ZCH = new Int32Array(16), ZEL = new Int32Array(8), ZEH = new Int32Array(8);
  for (let i = 0; i < 16; i++) { ZCL[i] = rnd(); ZCH[i] = rnd(); }
  for (let i = 0; i < 8; i++) { ZEL[i] = rnd(); ZEH[i] = rnd(); }
  const ZSL = rnd(), ZSH = rnd();

  // ---------- מצב הלוח ----------
  const board = new Int8Array(128);
  let side = 0, castle = 0, ep = -1, half = 0, hLo = 0, hHi = 0;
  const kingSq = new Int16Array(2);
  // זכויות הצרחה: 1=K 2=Q 4=k 8=q
  const CMASK = new Int8Array(128).fill(15);
  CMASK[116] = 12; CMASK[119] = 14; CMASK[112] = 13; CMASK[4] = 3; CMASK[7] = 11; CMASK[0] = 7;

  const STACK = 1024;
  const sCap = new Int8Array(STACK), sCastle = new Int8Array(STACK), sEp = new Int16Array(STACK), sHalf = new Int16Array(STACK), sLo = new Int32Array(STACK), sHi = new Int32Array(STACK);
  let sp = 0;
  const histLo = new Int32Array(4096), histHi = new Int32Array(4096);
  let hp = 0;

  function computeHash() {
    let lo = 0, hi = 0;
    for (let i = 0; i < 64; i++) { const x = SQ[i], pc = board[x]; if (pc) { lo ^= ZL[pc * 128 + x]; hi ^= ZH[pc * 128 + x]; } }
    if (side) { lo ^= ZSL; hi ^= ZSH; }
    lo ^= ZCL[castle]; hi ^= ZCH[castle];
    if (ep >= 0) { lo ^= ZEL[ep & 7]; hi ^= ZEH[ep & 7]; }
    hLo = lo; hHi = hi;
  }
  function loadFen(fen) {
    const parts = fen.trim().split(/\s+/);
    board.fill(0);
    let row = 0, col = 0;
    for (const ch of parts[0]) {
      if (ch === '/') { row++; col = 0; continue; }
      if (ch >= '1' && ch <= '8') { col += +ch; continue; }
      const t = FROM_CH[ch.toLowerCase()];
      const pc = t | (ch === ch.toLowerCase() ? BLACK : 0);
      const x = (row << 4) | col;
      board[x] = pc;
      if (t === K) kingSq[pc & BLACK ? 1 : 0] = x;
      col++;
    }
    side = parts[1] === 'b' ? 1 : 0;
    const c = parts[2] || '-';
    castle = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
    ep = parts[3] && parts[3] !== '-' ? ((8 - +parts[3][1]) << 4) | (parts[3].charCodeAt(0) - 97) : -1;
    half = parseInt(parts[4] || '0', 10) || 0;
    computeHash();
  }

  // ---------- התקפות ----------
  function attacked(sq, by) {
    const bc = by ? BLACK : 0;
    if (by === 0) {
      let s = sq + 15; if (!(s & 0x88) && board[s] === P) return true;
      s = sq + 17; if (!(s & 0x88) && board[s] === P) return true;
    } else {
      let s = sq - 15; if (!(s & 0x88) && board[s] === (P | BLACK)) return true;
      s = sq - 17; if (!(s & 0x88) && board[s] === (P | BLACK)) return true;
    }
    const kn = N | bc, kg = K | bc, bq = B | bc, rq = R | bc, qq = Q | bc;
    for (let i = 0; i < 8; i++) { const s = sq + KN[i]; if (!(s & 0x88) && board[s] === kn) return true; }
    for (let i = 0; i < 8; i++) { const s = sq + KG[i]; if (!(s & 0x88) && board[s] === kg) return true; }
    for (let i = 0; i < 4; i++) {
      const d = BD[i]; let s = sq + d;
      while (!(s & 0x88)) { const c = board[s]; if (c) { if (c === bq || c === qq) return true; break; } s += d; }
    }
    for (let i = 0; i < 4; i++) {
      const d = RD[i]; let s = sq + d;
      while (!(s & 0x88)) { const c = board[s]; if (c) { if (c === rq || c === qq) return true; break; } s += d; }
    }
    return false;
  }
  const inCheck = () => attacked(kingSq[side], side ^ 1);

  // ---------- מהלכים ----------
  // קידוד: from | to<<7 | promo<<14 | flag<<17  (flag: 1 = הכאה דרך הילוכו, 2 = הצרחה, 4 = צעד כפול)
  const enc = (f, t, pr, fl) => f | (t << 7) | (pr << 14) | (fl << 17);
  function gen(list, capsOnly) {
    let n = 0;
    const us = side ? BLACK : 0;
    for (let i = 0; i < 64; i++) {
      const sq = SQ[i], pc = board[sq];
      if (!pc || (pc & BLACK) !== us) continue;
      const t = pc & 7;
      if (t === P) {
        const dir = side ? 16 : -16, promoRow = side ? 7 : 0, startRow = side ? 1 : 6;
        const one = sq + dir;
        if (!(one & 0x88) && !board[one]) {
          if ((one >> 4) === promoRow) {
            list[n++] = enc(sq, one, Q, 0);
            if (!capsOnly) { list[n++] = enc(sq, one, N, 0); list[n++] = enc(sq, one, R, 0); list[n++] = enc(sq, one, B, 0); }
          } else if (!capsOnly) {
            list[n++] = enc(sq, one, 0, 0);
            if ((sq >> 4) === startRow && !board[one + dir]) list[n++] = enc(sq, one + dir, 0, 4);
          }
        }
        for (let k = 0; k < 2; k++) {
          const to = sq + dir + (k ? 1 : -1);
          if (to & 0x88) continue;
          const c = board[to];
          if (c && (c & BLACK) !== us) {
            if ((to >> 4) === promoRow) {
              list[n++] = enc(sq, to, Q, 0);
              if (!capsOnly) { list[n++] = enc(sq, to, N, 0); list[n++] = enc(sq, to, R, 0); list[n++] = enc(sq, to, B, 0); }
            } else list[n++] = enc(sq, to, 0, 0);
          } else if (to === ep) list[n++] = enc(sq, to, 0, 1);
        }
      } else if (t === N || t === K) {
        const offs = t === N ? KN : KG;
        for (let k = 0; k < 8; k++) {
          const to = sq + offs[k];
          if (to & 0x88) continue;
          const c = board[to];
          if (!c) { if (!capsOnly) list[n++] = enc(sq, to, 0, 0); } else if ((c & BLACK) !== us) list[n++] = enc(sq, to, 0, 0);
        }
        if (t === K && !capsOnly) {
          const opp = side ^ 1;
          if (side === 0 && sq === 116) {
            if ((castle & 1) && !board[117] && !board[118] && board[119] === R && !attacked(116, opp) && !attacked(117, opp) && !attacked(118, opp)) list[n++] = enc(116, 118, 0, 2);
            if ((castle & 2) && !board[115] && !board[114] && !board[113] && board[112] === R && !attacked(116, opp) && !attacked(115, opp) && !attacked(114, opp)) list[n++] = enc(116, 114, 0, 2);
          } else if (side === 1 && sq === 4) {
            if ((castle & 4) && !board[5] && !board[6] && board[7] === (R | BLACK) && !attacked(4, opp) && !attacked(5, opp) && !attacked(6, opp)) list[n++] = enc(4, 6, 0, 2);
            if ((castle & 8) && !board[3] && !board[2] && !board[1] && board[0] === (R | BLACK) && !attacked(4, opp) && !attacked(3, opp) && !attacked(2, opp)) list[n++] = enc(4, 2, 0, 2);
          }
        }
      } else {
        const dirs = t === B ? BD : t === R ? RD : QD;
        for (let k = 0; k < dirs.length; k++) {
          const d = dirs[k];
          let to = sq + d;
          while (!(to & 0x88)) {
            const c = board[to];
            if (!c) { if (!capsOnly) list[n++] = enc(sq, to, 0, 0); } else { if ((c & BLACK) !== us) list[n++] = enc(sq, to, 0, 0); break; }
            to += d;
          }
        }
      }
    }
    return n;
  }

  function makeMove(m) {
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >>> 17;
    const pc = board[from], cap = board[to];
    sCap[sp] = cap; sCastle[sp] = castle; sEp[sp] = ep; sHalf[sp] = half; sLo[sp] = hLo; sHi[sp] = hHi; sp++;
    let lo = hLo, hi = hHi;
    lo ^= ZL[pc * 128 + from]; hi ^= ZH[pc * 128 + from];
    if (cap) { lo ^= ZL[cap * 128 + to]; hi ^= ZH[cap * 128 + to]; }
    const moved = promo ? (promo | (pc & BLACK)) : pc;
    board[to] = moved; board[from] = 0;
    lo ^= ZL[moved * 128 + to]; hi ^= ZH[moved * 128 + to];
    if (flag & 1) {
      const cs = to + (side ? -16 : 16), cp = board[cs];
      board[cs] = 0; lo ^= ZL[cp * 128 + cs]; hi ^= ZH[cp * 128 + cs];
    } else if (flag & 2) {
      const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1, rk = board[rf];
      board[rt] = rk; board[rf] = 0;
      lo ^= ZL[rk * 128 + rf] ^ ZL[rk * 128 + rt]; hi ^= ZH[rk * 128 + rf] ^ ZH[rk * 128 + rt];
    }
    if ((pc & 7) === K) kingSq[side] = to;
    lo ^= ZCL[castle]; hi ^= ZCH[castle];
    castle &= CMASK[from] & CMASK[to];
    lo ^= ZCL[castle]; hi ^= ZCH[castle];
    if (ep >= 0) { lo ^= ZEL[ep & 7]; hi ^= ZEH[ep & 7]; }
    ep = (flag & 4) ? (from + to) >> 1 : -1;
    if (ep >= 0) { lo ^= ZEL[ep & 7]; hi ^= ZEH[ep & 7]; }
    half = ((pc & 7) === P || cap) ? 0 : half + 1;
    side ^= 1; lo ^= ZSL; hi ^= ZSH;
    hLo = lo; hHi = hi;
    histLo[hp] = lo; histHi[hp] = hi; hp++;
  }
  function unmakeMove(m) {
    sp--; hp--;
    side ^= 1;
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >>> 17;
    let pc = board[to];
    if (promo) pc = P | (pc & BLACK);
    board[from] = pc; board[to] = sCap[sp];
    if (flag & 1) board[to + (side ? -16 : 16)] = side ? P : (P | BLACK);
    else if (flag & 2) {
      const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1;
      board[rf] = board[rt]; board[rt] = 0;
    }
    if ((pc & 7) === K) kingSq[side] = from;
    castle = sCastle[sp]; ep = sEp[sp]; half = sHalf[sp]; hLo = sLo[sp]; hHi = sHi[sp];
  }
  function makeNull() {
    sCastle[sp] = castle; sEp[sp] = ep; sHalf[sp] = half; sLo[sp] = hLo; sHi[sp] = hHi; sp++;
    if (ep >= 0) { hLo ^= ZEL[ep & 7]; hHi ^= ZEH[ep & 7]; ep = -1; }
    side ^= 1; hLo ^= ZSL; hHi ^= ZSH; half++;
    histLo[hp] = hLo; histHi[hp] = hHi; hp++;
  }
  function unmakeNull() {
    sp--; hp--; side ^= 1;
    castle = sCastle[sp]; ep = sEp[sp]; half = sHalf[sp]; hLo = sLo[sp]; hHi = sHi[sp];
  }
  // חזרה על עמדה (מספיקה פעם אחת בתוך החיפוש כדי להחשב תיקו)
  function isRepetition() {
    const stop = Math.max(0, hp - 1 - half);
    for (let i = hp - 3; i >= stop; i -= 2) if (histLo[i] === hLo && histHi[i] === hHi) return true;
    return false;
  }

  // ---------- הערכה ----------
  const wPF = new Int8Array(8), bPF = new Int8Array(8), wMax = new Int8Array(8), bMin = new Int8Array(8);
  const pawnSq = new Int16Array(16), rookSq = new Int16Array(20), CNT = [new Int8Array(7), new Int8Array(7)];
  const cheb = (a, b) => Math.max(Math.abs((a >> 4) - (b >> 4)), Math.abs((a & 7) - (b & 7)));
  const manh = (a, b) => Math.abs((a >> 4) - (b >> 4)) + Math.abs((a & 7) - (b & 7));
  const centerDist = (s) => { const r = s >> 4, c = s & 7; return Math.max(3 - r, r - 4) + Math.max(3 - c, c - 4); };

  function evaluate() {
    let mg = 0, eg = 0, phase = 0, np = 0, nr = 0;
    wPF.fill(0); bPF.fill(0); wMax.fill(-1); bMin.fill(8);
    const cnt = CNT; CNT[0].fill(0); CNT[1].fill(0);
    let wMat = 0, bMat = 0, wBishopLight = 0, bBishopLight = 0;
    for (let i = 0; i < 64; i++) {
      const x = SQ[i], pc = board[x];
      if (!pc) continue;
      const t = pc & 7, black = pc & BLACK;
      if (black) { mg -= MG[pc][x]; eg -= EG[pc][x]; bMat += t === K || t === P ? 0 : VAL[t]; cnt[1][t]++; }
      else { mg += MG[pc][x]; eg += EG[pc][x]; wMat += t === K || t === P ? 0 : VAL[t]; cnt[0][t]++; }
      phase += PHASE[t];
      if (t === P) {
        const f = x & 7, r = x >> 4;
        pawnSq[np++] = x;
        if (black) { bPF[f]++; if (r < bMin[f]) bMin[f] = r; } else { wPF[f]++; if (r > wMax[f]) wMax[f] = r; }
      } else if (t === R) rookSq[nr++] = x;
      else if (t === B) { const light = ((x >> 4) + (x & 7)) % 2 === 0; if (light) { if (black) bBishopLight++; else wBishopLight++; } }
    }
    const W = cnt[0], Bl = cnt[1];
    // חומר שלא מספיק למט
    if (!W[P] && !Bl[P] && !W[R] && !Bl[R] && !W[Q] && !Bl[Q] && W[N] + W[B] <= 1 && Bl[N] + Bl[B] <= 1) return 0;
    // מבנה רגלים
    for (let k = 0; k < np; k++) {
      const x = pawnSq[k], f = x & 7, r = x >> 4, black = board[x] & BLACK;
      if (!black) {
        if ((f === 0 || !wPF[f - 1]) && (f === 7 || !wPF[f + 1])) { mg -= 10; eg -= 14; }
        if ((f === 0 || bMin[f - 1] >= r) && bMin[f] >= r && (f === 7 || bMin[f + 1] >= r)) {
          const rel = 7 - r; mg += PASS_MG[rel]; eg += PASS_EG[rel];
          if (!board[x - 16]) eg += rel * 4; // הדרך פנויה
        }
      } else {
        if ((f === 0 || !bPF[f - 1]) && (f === 7 || !bPF[f + 1])) { mg += 10; eg += 14; }
        if ((f === 0 || wMax[f - 1] <= r) && wMax[f] <= r && (f === 7 || wMax[f + 1] <= r)) {
          const rel = r; mg -= PASS_MG[rel]; eg -= PASS_EG[rel];
          if (!board[x + 16]) eg -= rel * 4;
        }
      }
    }
    for (let f = 0; f < 8; f++) {
      if (wPF[f] > 1) { mg -= 10 * (wPF[f] - 1); eg -= 20 * (wPF[f] - 1); }
      if (bPF[f] > 1) { mg += 10 * (bPF[f] - 1); eg += 20 * (bPF[f] - 1); }
    }
    // צריחים בטורים פתוחים
    for (let k = 0; k < nr; k++) {
      const x = rookSq[k], f = x & 7, black = board[x] & BLACK;
      const own = black ? bPF[f] : wPF[f], opp = black ? wPF[f] : bPF[f];
      const v = !own ? (!opp ? 22 : 10) : 0;
      if (black) { mg -= v; eg -= v / 2; } else { mg += v; eg += v / 2; }
    }
    // זוג רצים
    if (W[B] >= 2) { mg += 30; eg += 45; }
    if (Bl[B] >= 2) { mg -= 30; eg -= 45; }
    // מגן הרגלים של המלך (רק בפתיחה ובאמצע)
    const wk = kingSq[0], bk = kingSq[1];
    if ((wk >> 4) >= 6) {
      const f = wk & 7; let sh = 0;
      for (let df = -1; df <= 1; df++) { const ff = f + df; if (ff < 0 || ff > 7) continue; if (board[(6 << 4) | ff] === P) sh += 12; else if (board[(5 << 4) | ff] === P) sh += 6; else sh -= 8; }
      mg += sh;
    }
    if ((bk >> 4) <= 1) {
      const f = bk & 7; let sh = 0;
      for (let df = -1; df <= 1; df++) { const ff = f + df; if (ff < 0 || ff > 7) continue; if (board[(1 << 4) | ff] === (P | BLACK)) sh += 12; else if (board[(2 << 4) | ff] === (P | BLACK)) sh += 6; else sh -= 8; }
      mg -= sh;
    }
    if (phase > 24) phase = 24;
    let score = ((mg * phase + eg * (24 - phase)) / 24) | 0;
    // טכניקת סיום: הצד החזק דוחק את המלך היריב לקצה ומקרב את המלך שלו
    const diff = wMat - bMat;
    if (diff >= 300 && !Bl[P] && bMat <= 330) score += mopUp(wk, bk, W, wBishopLight);
    else if (-diff >= 300 && !W[P] && wMat <= 330) score -= mopUp(bk, wk, Bl, bBishopLight);
    // בלי רגלים ועם יתרון קטן – קשה לנצח
    if (score > 0 && !W[P] && wMat - bMat < 400) score >>= 2;
    else if (score < 0 && !Bl[P] && bMat - wMat < 400) score = -((-score) >> 2);
    score += side ? -10 : 10; // יתרון התור
    return side ? -score : score;
  }
  function mopUp(strongK, weakK, cnt, lightBishops) {
    let v = 4 * (14 - manh(strongK, weakK));
    if (cnt[B] === 1 && cnt[N] === 1 && !cnt[R] && !cnt[Q] && !cnt[P]) {
      // מט ברץ ופרש: רק בפינה בצבע של הרץ
      const corners = lightBishops ? [0, 119] : [7, 112];
      v += 30 * (7 - Math.min(cheb(weakK, corners[0]), cheb(weakK, corners[1])));
    } else v += 10 * centerDist(weakK);
    return v;
  }

  // ---------- טבלת טרנספוזיציה ----------
  const TT_BITS = 19, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  const ttLo = new Int32Array(TT_SIZE), ttHi = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE); // flag: 0 ריק, 1 מדויק, 2 חסם תחתון, 3 חסם עליון
  const EXACT = 1, LOWER = 2, UPPER = 3;
  function ttStore(depth, flag, score, move, ply) {
    const i = hLo & TT_MASK;
    if (ttFlag[i] && ttLo[i] === hLo && ttHi[i] === hHi && ttDepth[i] > depth && flag !== EXACT) return;
    if (score > MATE_BOUND) score += ply; else if (score < -MATE_BOUND) score -= ply;
    ttLo[i] = hLo; ttHi[i] = hHi; ttMove[i] = move; ttScore[i] = score; ttDepth[i] = depth; ttFlag[i] = flag;
  }

  // ---------- חיפוש ----------
  const MAXPLY = 96;
  const moveBuf = [], scoreBuf = [];
  for (let i = 0; i < MAXPLY + 4; i++) { moveBuf.push(new Int32Array(256)); scoreBuf.push(new Int32Array(256)); }
  const killers = new Int32Array((MAXPLY + 4) * 2), history = new Int32Array(16 * 128);
  let nodes = 0, stopTime = 0, stopped = false;

  function scoreMoves(list, scores, n, ttm, ply) {
    const k1 = killers[ply * 2], k2 = killers[ply * 2 + 1];
    for (let i = 0; i < n; i++) {
      const m = list[i];
      if (m === ttm) { scores[i] = 1 << 30; continue; }
      const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7;
      const victim = board[to] & 7, att = board[from] & 7;
      if (victim || (m >>> 17) & 1) scores[i] = 1000000 + 10 * VAL[victim || P] - VAL[att] + (promo ? VAL[promo] : 0);
      else if (promo) scores[i] = promo === Q ? 900000 : -100000;
      else if (m === k1) scores[i] = 800000;
      else if (m === k2) scores[i] = 700000;
      else scores[i] = history[board[from] * 128 + to];
    }
  }
  function pick(list, scores, i, n) {
    let bi = i, bs = scores[i];
    for (let j = i + 1; j < n; j++) if (scores[j] > bs) { bs = scores[j]; bi = j; }
    if (bi !== i) { const m = list[i]; list[i] = list[bi]; list[bi] = m; const s = scores[i]; scores[i] = scores[bi]; scores[bi] = s; }
    return list[i];
  }
  function hasPieces(s) {
    const bc = s ? BLACK : 0;
    for (let i = 0; i < 64; i++) { const pc = board[SQ[i]]; if (pc && (pc & BLACK) === bc) { const t = pc & 7; if (t !== P && t !== K) return true; } }
    return false;
  }

  function quiesce(alpha, beta, ply) {
    if ((++nodes & 2047) === 0 && Date.now() > stopTime) stopped = true;
    if (stopped) return 0;
    const stand = evaluate();
    if (ply >= MAXPLY) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const list = moveBuf[ply], scores = scoreBuf[ply];
    const n = gen(list, true);
    scoreMoves(list, scores, n, 0, ply);
    for (let i = 0; i < n; i++) {
      const m = pick(list, scores, i, n);
      const victim = board[(m >> 7) & 127] & 7, promo = (m >> 14) & 7;
      if (!promo && stand + VAL[victim || P] + 200 < alpha) continue; // גיזום דלתא
      makeMove(m);
      if (attacked(kingSq[side ^ 1], side)) { unmakeMove(m); continue; }
      const v = -quiesce(-beta, -alpha, ply + 1);
      unmakeMove(m);
      if (stopped) return 0;
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function negamax(depth, alpha, beta, ply, allowNull) {
    if ((++nodes & 2047) === 0 && Date.now() > stopTime) stopped = true;
    if (stopped) return 0;
    if (ply > 0) {
      if (half >= 100 || isRepetition()) return 0;
      // גיזום לפי מרחק מט
      if (alpha < -MATE + ply) alpha = -MATE + ply;
      if (beta > MATE - ply - 1) beta = MATE - ply - 1;
      if (alpha >= beta) return alpha;
    }
    const chk = inCheck();
    if (chk && ply < MAXPLY - 10) depth++; // הרחבה בשח
    if (depth <= 0) return quiesce(alpha, beta, ply);
    if (ply >= MAXPLY) return evaluate();
    const pv = beta - alpha > 1;
    // טבלת טרנספוזיציה
    const ti = hLo & TT_MASK;
    let ttm = 0;
    if (ttFlag[ti] && ttLo[ti] === hLo && ttHi[ti] === hHi) {
      ttm = ttMove[ti];
      if (!pv && ply > 0 && ttDepth[ti] >= depth) {
        let s = ttScore[ti];
        if (s > MATE_BOUND) s -= ply; else if (s < -MATE_BOUND) s += ply;
        const f = ttFlag[ti];
        if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
      }
    }
    const stat = chk ? -INF : evaluate();
    if (!pv && !chk && Math.abs(beta) < MATE_BOUND) {
      // גיזום עתידני הפוך: העמדה טובה כל כך שאין צורך לחפש
      if (depth <= 4 && stat - 90 * depth >= beta) return stat;
      // צעד ריק
      if (allowNull && depth >= 3 && stat >= beta && hasPieces(side)) {
        const red = 3 + (depth >= 7 ? 1 : 0);
        makeNull();
        const v = -negamax(depth - 1 - red, -beta, -beta + 1, ply + 1, false);
        unmakeNull();
        if (stopped) return 0;
        if (v >= beta) return v > MATE_BOUND ? beta : v;
      }
    }
    const list = moveBuf[ply], scores = scoreBuf[ply];
    const n = gen(list, false);
    scoreMoves(list, scores, n, ttm, ply);
    let best = -INF, bestMove = 0, legal = 0;
    const origAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const m = pick(list, scores, i, n);
      const pc = board[m & 127], to = (m >> 7) & 127;
      const quiet = !board[to] && !((m >> 14) & 7) && !((m >>> 17) & 1);
      makeMove(m);
      if (attacked(kingSq[side ^ 1], side)) { unmakeMove(m); continue; }
      legal++;
      let v;
      if (legal === 1) v = -negamax(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let red = 0;
        if (depth >= 3 && legal > 3 && quiet && !chk && scores[i] < 700000 && !inCheck()) {
          red = 1 + (legal > 8 ? 1 : 0) + (depth >= 8 && legal > 16 ? 1 : 0);
          if (pv) red = Math.max(0, red - 1);
        }
        v = -negamax(depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && red) v = -negamax(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && v < beta) v = -negamax(depth - 1, -beta, -alpha, ply + 1, true);
      }
      unmakeMove(m);
      if (stopped) return 0;
      if (v > best) { best = v; bestMove = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (quiet) {
          if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
          const hi = pc * 128 + to;
          history[hi] += depth * depth;
          if (history[hi] > 500000) for (let k = 0; k < history.length; k++) history[k] >>= 1;
        }
        break;
      }
    }
    if (!legal) return chk ? -MATE + ply : 0;
    ttStore(depth, best <= origAlpha ? UPPER : best >= beta ? LOWER : EXACT, best, bestMove, ply);
    return best;
  }

  function rootMoves() {
    const list = new Int32Array(256), out = [];
    const n = gen(list, false);
    for (let i = 0; i < n; i++) {
      const m = list[i];
      makeMove(m);
      if (!attacked(kingSq[side ^ 1], side)) out.push(m);
      unmakeMove(m);
    }
    return out;
  }

  function search(fen, opts) {
    opts = opts || {};
    const maxDepth = Math.min(opts.depth || 64, MAXPLY - 20);
    const timeMs = opts.timeMs || 1000;
    const noise = opts.noise || 0;
    const t0 = Date.now();
    stopTime = t0 + timeMs; stopped = false; nodes = 0; sp = 0; hp = 0;
    // היסטוריית המשחק – לזיהוי חזרות
    for (const key of opts.avoidPositions || []) {
      if (hp >= 3800) break;
      loadFen(key + ' 0 1');
      histLo[hp] = hLo; histHi[hp] = hHi; hp++;
    }
    loadFen(fen);
    if (!hp || histLo[hp - 1] !== hLo || histHi[hp - 1] !== hHi) { histLo[hp] = hLo; histHi[hp] = hHi; hp++; }
    killers.fill(0);
    for (let k = 0; k < history.length; k++) history[k] >>= 3;
    const moves = rootMoves();
    if (!moves.length) return null;
    let root = moves.map((m) => ({ m, s: 0 }));
    let bestM = moves[0], bestS = 0, reached = 0;
    const result = () => {
      const from = bestM & 127, to = (bestM >> 7) & 127, pr = (bestM >> 14) & 7;
      return { from: to64(from), to: to64(to), promotion: pr ? PROMO_CH[pr] : null, score: bestS, nodes, depth: reached };
    };
    if (moves.length === 1 && !noise) { // מהלך כפוי – לא צריך לחשוב הרבה
      stopTime = t0 + Math.min(timeMs, 150);
    }

    if (noise) {
      // רמות נמוכות: ציון מדויק לכל מהלך, ובחירה אקראית מבין המהלכים הקרובים לטוב ביותר
      let scored = null;
      for (let d = 1; d <= maxDepth; d++) {
        const res = [];
        for (const it of root) {
          makeMove(it.m);
          const v = -negamax(d - 1, -INF, INF, 1, true);
          unmakeMove(it.m);
          if (stopped) break;
          res.push({ m: it.m, s: v });
        }
        if (stopped) break;
        res.sort((a, b) => b.s - a.s);
        scored = res; root = res; reached = d;
        if (Date.now() - t0 > timeMs * 0.5) break;
      }
      if (!scored) scored = root;
      const ok = scored.filter((x) => x.s >= scored[0].s - noise);
      const ch = ok[Math.floor(Math.random() * ok.length)];
      bestM = ch.m; bestS = ch.s;
      return result();
    }

    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -INF, beta = INF, delta = 40;
      if (d >= 4 && Math.abs(bestS) < MATE_BOUND) { alpha = bestS - delta; beta = bestS + delta; }
      let iterBest = 0, iterScore = -INF;
      for (;;) {
        let a = alpha;
        iterBest = 0; iterScore = -INF;
        for (let i = 0; i < root.length; i++) {
          const it = root[i], m = it.m;
          makeMove(m);
          let v;
          if (i === 0) v = -negamax(d - 1, -beta, -a, 1, true);
          else {
            v = -negamax(d - 1, -a - 1, -a, 1, true);
            if (v > a && v < beta && !stopped) v = -negamax(d - 1, -beta, -a, 1, true);
          }
          unmakeMove(m);
          if (stopped) break;
          it.s = v;
          if (v > iterScore) { iterScore = v; iterBest = m; }
          if (v > a) {
            a = v;
            root.splice(i, 1); root.unshift(it); // המהלך הטוב ביותר ראשון
          }
          if (a >= beta) break;
        }
        if (stopped) break;
        if (iterScore <= alpha && alpha > -INF) { alpha = Math.max(-INF, alpha - delta * 4); delta *= 4; continue; }
        if (iterScore >= beta && beta < INF) { beta = Math.min(INF, beta + delta * 4); delta *= 4; continue; }
        break;
      }
      if (stopped) {
        // עומק שלא הושלם: משתמשים בו רק אם כבר נמצא מהלך טוב יותר מהקודם
        if (iterBest && iterBest !== bestM && iterScore > bestS && iterScore > -INF) { bestM = iterBest; bestS = iterScore; }
        break;
      }
      bestM = iterBest; bestS = iterScore; reached = d;
      // סידור שאר המהלכים לפי הציון (לעומק הבא)
      const first = root[0];
      root = [first].concat(root.slice(1).sort((x, y) => y.s - x.s));
      if (Math.abs(bestS) > MATE_BOUND && d >= (MATE - Math.abs(bestS)) + 2) break; // נמצא מט מוכח
      if (Date.now() - t0 > timeMs * 0.55) break; // העומק הבא כנראה לא יסתיים בזמן
    }
    return result();
  }

  // בדיקת נכונות יצירת המהלכים (perft)
  function perft(fen, depth) {
    loadFen(fen); sp = 0; hp = 0;
    const list = [];
    for (let i = 0; i <= depth; i++) list.push(new Int32Array(256));
    const rec = (d) => {
      if (!d) return 1;
      const l = list[d], n = gen(l, false);
      let c = 0;
      for (let i = 0; i < n; i++) {
        makeMove(l[i]);
        if (!attacked(kingSq[side ^ 1], side)) c += rec(d - 1);
        unmakeMove(l[i]);
      }
      return c;
    };
    return rec(depth);
  }
  function evalFen(fen) { loadFen(fen); return evaluate(); }

  global.Engine = { search, MATE, perft, evaluate: evalFen };
})(typeof window !== 'undefined' ? window : globalThis);
