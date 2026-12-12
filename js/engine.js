// בינה מלאכותית: חיפוש אלפא-בטא עם העמקה הדרגתית, חיפוש שקט והערכת עמדה.
(function (global) {
  'use strict';
  const Chess = global.Chess;

  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MATE = 100000;

  // טבלאות מיקום מנקודת מבט הלבן (אינדקס 0 = a8)
  const PST = {
    p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
  };

  const dist = (a, b) => Math.max(Math.abs((a >> 3) - (b >> 3)), Math.abs((a & 7) - (b & 7)));
  const centerDist = (s) => Math.max(3 - (s >> 3), (s >> 3) - 4) + Math.max(3 - (s & 7), (s & 7) - 4);

  // הערכה מנקודת המבט של הצד שתורו
  function evaluate(pos) {
    const b = pos.board;
    let score = 0, nonPawnMat = 0, matW = 0, matB = 0, pawnsW = 0, pawnsB = 0;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p) continue;
      const t = p.toLowerCase();
      if (t !== 'p' && t !== 'k') nonPawnMat += VAL[t];
      if (p === 'P') pawnsW++; else if (p === 'p') pawnsB++;
      if (p === p.toUpperCase()) matW += VAL[t]; else matB += VAL[t];
    }
    const endgame = nonPawnMat <= 1300;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p) continue;
      const t = p.toLowerCase();
      const white = p === p.toUpperCase();
      const idx = white ? s : s ^ 56;
      const table = t === 'k' && endgame ? PST.kEnd : PST[t];
      let v = VAL[t] + table[idx];
      // ברגלי בסיום: רגלי מתקדם שווה יותר
      if (t === 'p' && endgame) v += (6 - (idx >> 3)) * 12;
      score += white ? v : -v;
    }
    // "ניקוי": בסיום עם יתרון גדול – דוחפים את המלך היריב לפינה ומקרבים מלכים
    const wk = pos.kingSquare('w'), bk = pos.kingSquare('b');
    if (endgame && wk >= 0 && bk >= 0) {
      if (matW - matB >= 400 && pawnsB === 0) score += 10 * centerDist(bk) + 4 * (14 - dist(wk, bk));
      if (matB - matW >= 400 && pawnsW === 0) score -= 10 * centerDist(wk) + 4 * (14 - dist(wk, bk));
    }
    return pos.turn === 'w' ? score : -score;
  }

  function orderScore(m) {
    let s = 0;
    if (m.captured) s += 10 * VAL[m.captured.toLowerCase()] - VAL[m.piece.toLowerCase()] + 10000;
    if (m.promotion) s += VAL[m.promotion] + 9000;
    return s;
  }

  function search(fen, opts) {
    opts = opts || {};
    const maxDepth = opts.depth || 4;
    const timeMs = opts.timeMs || 1000;
    const noise = opts.noise || 0;
    const pos = new Chess(fen);
    const deadline = Date.now() + timeMs;
    let nodes = 0, stopped = false;

    function quiesce(alpha, beta, qd) {
      nodes++;
      const stand = evaluate(pos);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      if (qd > 6) return alpha;
      const moves = pos.legalFast().filter((m) => m.captured || m.promotion);
      moves.sort((a, b) => orderScore(b) - orderScore(a));
      for (const m of moves) {
        const u = pos._make(m);
        const v = -quiesce(-beta, -alpha, qd + 1);
        pos._unmake(u);
        if (v >= beta) return beta;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }

    function negamax(depth, alpha, beta, ply) {
      if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true;
      if (stopped) return 0;
      const moves = pos.legalFast();
      if (!moves.length) return pos.inCheck() ? -MATE + ply : 0;
      if (pos.halfmove >= 100) return 0;
      if (depth <= 0) return quiesce(alpha, beta, 0);
      moves.sort((a, b) => orderScore(b) - orderScore(a));
      let best = -Infinity;
      for (const m of moves) {
        const u = pos._make(m);
        const ext = pos.inCheck() ? 1 : 0; // הרחבה בשח
        const v = -negamax(depth - 1 + (ply < 6 ? ext : 0), -beta, -alpha, ply + 1);
        pos._unmake(u);
        if (stopped) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }

    const rootMoves = pos.legalFast();
    if (!rootMoves.length) return null;
    // מניעת חזרה משולשת כשמובילים: נשמרת רשימת עמדות מהמשחק
    const avoid = new Set(opts.avoidPositions || []);
    let scored = rootMoves.map((m) => ({ m, score: orderScore(m) }));
    let bestList = null, reached = 0;
    for (let d = 1; d <= maxDepth; d++) {
      scored.sort((a, b) => b.score - a.score);
      const results = [];
      let alpha = -Infinity;
      for (const item of scored) {
        const u = pos._make(item.m);
        let v = -negamax(d - 1, -Infinity, noise ? Infinity : -alpha, 1);
        if (avoid.has(pos.positionKey()) && v > 0) v -= 50;
        pos._unmake(u);
        if (stopped) break;
        results.push({ m: item.m, score: v });
        if (v > alpha) alpha = v;
      }
      if (stopped && results.length < scored.length) {
        // עומק לא הושלם: משתמשים בו רק אם נמצא מהלך טוב יותר מהקודם
        if (bestList && results.length) {
          const top = results.reduce((a, b) => (b.score > a.score ? b : a));
          if (top.score > bestList[0].score) bestList = [top].concat(bestList.filter((x) => x.m !== top.m));
        }
        break;
      }
      bestList = results.slice().sort((a, b) => b.score - a.score); reached = d;
      scored = results;
      if (Math.abs(bestList[0].score) > MATE - 1000) break; // נמצא מט
      if (Date.now() > deadline) break;
    }
    if (!bestList) bestList = rootMoves.map((m) => ({ m, score: 0 }));
    let choice = bestList[0];
    if (noise) {
      // רמות נמוכות: בוחרים אקראית מבין מהלכים "קרובים" לטוב ביותר
      const ok = bestList.filter((x) => x.score >= bestList[0].score - noise);
      choice = ok[Math.floor(Math.random() * ok.length)];
    }
    const m = choice.m;
    return { from: m.from, to: m.to, promotion: m.promotion || null, score: choice.score, nodes, depth: reached };
  }

  global.Engine = { search, evaluate, MATE };
})(typeof window !== 'undefined' ? window : globalThis);
