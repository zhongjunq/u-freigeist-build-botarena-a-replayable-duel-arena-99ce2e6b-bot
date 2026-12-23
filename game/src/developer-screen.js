// Developer page: the bot interface (visible state -> bid or pass), how to
// add a bot, and JSON export / import of a full duel log into Replay.
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function renderDeveloperScreen() {
  var esc = BotArena.screens.escHtml;
  var arenaLog = BotArena.app.arena.log ||
    BotArena.engine.runDuel(BotArena.botInterface.getBotById('taktik'),
      BotArena.botInterface.getBotById('marge'), BotArena.app.arena.seed);
  var fieldRows = BotArena.botInterface.describeVisibleStateFields().map(function (row) {
    return '<tr><td class="l"><b>' + esc(row[0]) + '</b></td><td class="l">' + esc(row[1]) + '</td></tr>';
  }).join('');
  var sampleState = BotArena.engine.visibleStateForBot({
    leg: 1, seat: 0, order: arenaLog.orders[1], capacityLeft: 22,
    scoreSoFar: 5, ownHistory: [] });
  document.getElementById('screen-developer').innerHTML =
    '<div class="two-col"><div class="panel"><h3>Bot interface</h3>' +
    '<p style="margin-top:0">A bot is a JavaScript function that receives the ' +
    '<b>visible state</b> — order size, price ceiling, its own remaining capacity — ' +
    'and returns one hidden integer bid, or <code>null</code> to pass. ' +
    'It never sees the opponent\'s bid or capacity.</p>' +
    '<pre class="code">' + esc(BotArena.botInterface.exampleBotSource()) + '</pre>' +
    '<p class="small muted">Seeded bots may instead provide ' +
    '<code>create({seed, seat, leg, botId})</code> returning a fresh per-leg ' +
    '<code>{ bid(state) }</code> instance — that is how Zufall-fix stays deterministic. ' +
    'Add the bot in <code>game/src/reference-bots.js</code> (or a new classic script ' +
    'loaded after it) and it joins Arena, Replay and the Leaderboard.</p></div>' +
    '<div class="panel"><h3>Visible state fields</h3><table><tbody>' + fieldRows +
    '</tbody></table><h3 style="margin-top:14px">Example state (seed ' + esc(arenaLog.seed) +
    ', order 4)</h3><pre class="code">' + esc(JSON.stringify(sampleState, null, 2)) + '</pre></div></div>' +
    '<div class="two-col"><div class="panel"><h3>Export duel log (JSON)</h3>' +
    '<p class="small muted" style="margin-top:0">Full log: seed, both bots, the 30 orders, ' +
    'both legs with every bid, winner, reason, capacity and score after each order, ' +
    'totals and the log hash.</p><div class="kv"><span>current arena duel</span>' +
    '<span>seed <b>' + esc(arenaLog.seed) + '</b></span><span>hash <b>#' +
    arenaLog.hash.slice(0, 10) + '</b></span><span>' + esc(arenaLog.botA.name) + ' ' +
    arenaLog.scoreA + ' – ' + arenaLog.scoreB + ' ' + esc(arenaLog.botB.name) + '</span></div>' +
    '<p><button class="act primary" id="dev-export">⬇ Download duel log JSON</button> ' +
    '<button class="act" id="dev-copy">Copy JSON</button></p><div class="msg" id="dev-export-msg"></div></div>' +
    '<div class="panel"><h3>Import duel log (JSON) → Replay</h3>' +
    '<p class="small muted" style="margin-top:0">Import by file or paste. The hash is ' +
    'recomputed and checked, then the log opens in Replay at step 0.</p>' +
    '<p><input type="file" id="dev-file" accept=".json,application/json"></p>' +
    '<textarea class="log" id="dev-paste" placeholder="Paste a botarena-duel-log JSON here"></textarea>' +
    '<p><button class="act primary" id="dev-import">Import pasted log</button></p>' +
    '<div class="msg" id="dev-import-msg"></div></div></div>';
  document.getElementById('dev-export').onclick = function () {
    BotArena.duelLogIO.downloadDuelLogJson(arenaLog);
    document.getElementById('dev-export-msg').textContent =
      'Downloaded ' + BotArena.duelLogIO.duelLogFileName(arenaLog);
    document.getElementById('dev-export-msg').className = 'msg ok';
  };
  document.getElementById('dev-copy').onclick = function () {
    var msg = document.getElementById('dev-export-msg');
    var text = BotArena.duelLogIO.exportDuelLogJson(arenaLog);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        msg.textContent = 'Log JSON copied (' + text.length + ' chars).'; msg.className = 'msg ok';
      }, function () { msg.textContent = 'Copy blocked by the browser — use Download.'; msg.className = 'msg err'; });
    } else { msg.textContent = 'Clipboard unavailable here — use Download.'; msg.className = 'msg err'; }
  };
  function openImported(log) {
    var replay = BotArena.app.replay;
    replay.imported = log; replay.step = 0; replay.playing = false;
    BotArena.app.showScreen('replay');
  }
  function importFailed(err) {
    var msg = document.getElementById('dev-import-msg');
    msg.textContent = err.message; msg.className = 'msg err';
  }
  document.getElementById('dev-import').onclick = function () {
    try { openImported(BotArena.duelLogIO.importDuelLogJson(
      document.getElementById('dev-paste').value)); }
    catch (err) { importFailed(err); }
  };
  document.getElementById('dev-file').onchange = function (e) {
    var file = e.target.files && e.target.files[0];
    if (file) BotArena.duelLogIO.readImportedLogFile(file, openImported, importFailed);
  };
}

BotArena.screens = BotArena.screens || {};
BotArena.screens.renderDeveloperScreen = renderDeveloperScreen;
