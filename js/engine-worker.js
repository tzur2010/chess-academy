// מריץ את המנוע ברקע כדי שהממשק לא ייתקע
importScripts('chess.js', 'engine.js');
self.onmessage = (e) => {
  const { id, fen, opts } = e.data;
  const result = self.Engine.search(fen, opts);
  self.postMessage({ id, result });
};
