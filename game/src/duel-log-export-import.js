// Duel log export / import: the full JSON log (seed, orders, both legs,
// every bid, winner, reason, totals, hash) downloads as a file and can be
// imported back — by file or paste — straight into the Replay screen.
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}
function duelLogFileName(log) {
  return 'botarena-duel-seed-' + log.seed + '-' + log.hash.slice(0, 8) + '.json';
}
function downloadDuelLogJson(log) {
  var blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = duelLogFileName(log);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 500);
}
function importDuelLogJson(text) {
  var log;
  try { log = JSON.parse(text); } catch (err) {
    throw new Error('Import failed: not valid JSON (' + err.message + ')');
  }
  var problems = validateDuelLogShape(log);
  if (problems.length) throw new Error('Import failed: ' + problems.join('; '));
  var recomputed = BotArena.engine.hashDuelLog(log);
  log.importedHashMatches = (recomputed === log.hash);
  return log;
}
function validateDuelLogShape(log) {
  var problems = [];
  if (!log || typeof log !== 'object') return ['log is not an object'];
  if (log.format !== 'botarena-duel-log') problems.push('format is not "botarena-duel-log"');
  if (log.seed === undefined) problems.push('missing seed');
  if (!log.botA || !log.botB) problems.push('missing botA/botB');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) {
    problems.push('orders must be the 30-order sequence');
  }
  if (!Array.isArray(log.legs) || log.legs.length !== 2) {
    problems.push('legs must hold both seat orders');
  } else {
    log.legs.forEach(function (leg, i) {
      if (!Array.isArray(leg.events) || leg.events.length !== 30) {
        problems.push('leg ' + (i + 1) + ' must hold 30 order events');
      }
    });
  }
  if (typeof log.hash !== 'string' || !log.hash) problems.push('missing log hash');
  return problems;
}
function readImportedLogFile(file, onDone, onError) {
  var reader = new FileReader();
  reader.onload = function () {
    try { onDone(importDuelLogJson(String(reader.result))); }
    catch (err) { onError(err); }
  };
  reader.onerror = function () { onError(new Error('Could not read that file.')); };
  reader.readAsText(file);
}

BotArena.duelLogIO = {
  exportDuelLogJson: exportDuelLogJson, importDuelLogJson: importDuelLogJson,
  downloadDuelLogJson: downloadDuelLogJson, duelLogFileName: duelLogFileName,
  validateDuelLogShape: validateDuelLogShape, readImportedLogFile: readImportedLogFile
};
if (typeof module !== 'undefined' && module.exports) module.exports = BotArena.duelLogIO;
