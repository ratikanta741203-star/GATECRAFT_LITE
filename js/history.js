/* GateCraft (Lite) — undo/redo snapshot history */
(function (global) {
  'use strict';
  function History(limit) { this.limit = limit || 80; this.undoStack = []; this.redoStack = []; }
  History.prototype.push = function (snapshot) {
    var s = JSON.stringify(snapshot);
    if (this.undoStack.length && this.undoStack[this.undoStack.length - 1] === s) return;
    this.undoStack.push(s);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  };
  History.prototype.canUndo = function () { return this.undoStack.length > 1; };
  History.prototype.canRedo = function () { return this.redoStack.length > 0; };
  History.prototype.undo = function (current) {
    if (!this.canUndo()) return null;
    this.redoStack.push(JSON.stringify(current));
    this.undoStack.pop();
    return JSON.parse(this.undoStack[this.undoStack.length - 1]);
  };
  History.prototype.redo = function (current) {
    if (!this.canRedo()) return null;
    var s = this.redoStack.pop();
    this.undoStack.push(s);
    return JSON.parse(s);
  };
  global.GCHistory = History;
})(typeof window !== 'undefined' ? window : globalThis);
