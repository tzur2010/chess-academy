// מריץ את המנוע ברקע כדי שהממשק לא ייתקע
const V = self.location.search; // גרסה – כדי לא לקבל קבצים ישנים מהמטמון
importScripts('chess.js' + V, 'engine.js' + V);
self.onmessage = (e) => {
  const { id, fen, opts } = e.data;
  const result = self.Engine.search(fen, opts);
  self.postMessage({ id, result });
};
