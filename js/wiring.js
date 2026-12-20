/* GateCraft (Lite) — orthogonal (Manhattan) wire routing */
(function (global) {
  'use strict';
  /* Route from an output pin on the right side to an input pin on the left
     side with a horizontal–vertical–horizontal path. Falls back to a
     rightward stub when the target is behind the source. */
  function orthogonalPath(x1, y1, x2, y2) {
    var mid = Math.round((x1 + x2) / 2);
    if (x2 <= x1 + 8) mid = x1 + 32;
    return 'M ' + x1 + ' ' + y1 + ' H ' + mid + ' V ' + y2 + ' H ' + x2;
  }
  global.GCWiring = { orthogonalPath: orthogonalPath };
})(typeof window !== 'undefined' ? window : globalThis);
