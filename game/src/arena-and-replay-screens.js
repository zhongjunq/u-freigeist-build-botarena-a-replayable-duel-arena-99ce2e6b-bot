// Arena (live duel) and Replay screens, both driven by the real duel engine:
// every bid, winner, capacity and score on screen comes from runDuel's log.
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function escHtml(text) {
  return String(text).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function botSelectOptions(selectedId) {
  return BotArena.botInterface.listRegisteredBots().map(function (bot) {
    return '<option value="' + bot.id + '"' + (bot.id === selectedId ? ' selected' : '') +
      '>' + escHtml(bot.name) + '</option>';
  }).join('');
}
function seedAndHashBanner(log, subHtml) {
  return '<div class="seed-hash"><div><div class="lab">SEED</div>' +
    '<div class="big">' + escHtml(log.seed) + '</div></div>' +
    '<div><div class="lab">DUEL LOG HASH · SAME SEED + BOTS = SAME LOG</div>' +
    '<div class="big hash">#' + log.hash.slice(0, 10) + '</div></div>' +
    '<div class="sub">' + subHtml + '</div></div>';
}
function bidChipHtml(side, name, bid, valid, isWinner, revealed) {
  var val = !revealed ? '•••' : (bid === null ? 'PASS' : bid);
  var note = !revealed ? 'sealed bid' : bid === null ? 'passed'
    : valid ? (isWinner ? 'wins the order' : 'valid, outbid') : 'invalid bid';
  return '<div class="bid-chip ' + side + (isWinner ? ' win' : '') + '">' +
    '<div class="who">' + escHtml(name) + '</div><div class="val">' + val + '</div>' +
    '<div class="note">' + note + '</div></div>';
}
function botCardHtml(side, bot, seatLabel, score, capacity, wonCount) {
  var pct = Math.round(capacity / BotArena.RULES.capacityPerBot * 100);
  return '<div class="bot-card ' + side + '"><div class="seat">' + seatLabel + '</div>' +
    '<h2>' + escHtml(bot.name) + '</h2><div class="tag">' + escHtml(bot.tagline || '') + '</div>' +
    '<div class="bot-score">' + score + ' <small>pts · ' + wonCount + ' orders won</small></div>' +
    '<div class="capbar"><i style="width:' + pct + '%"></i></div>' +
    '<div class="capline"><span>capacity left</span><b>' + capacity + ' / 24 units</b></div></div>';
}
function orderCardHtml(log, step) {
  var events = BotArena.engine.allDuelEvents(log);
  var ev = step > 0 ? events[step - 1] : null;
  var next = events[Math.min(step, 59)];
  var shown = ev || next;
  var pips = '';
  for (var i = 0; i < 5; i++) pips += i < shown.size ? '▰' : '▱';
  var where = ev ? 'LEG ' + ev.leg + ' · ORDER ' + ev.n + ' / 30 · STEP ' + step + ' / 60'
    : 'READY · LEG 1 · ORDER 1 / 30';
  var reason = ev ? escHtml(ev.reason)
    : 'Bids are sealed. Step forward to reveal both bids and the winner.';
  if (ev && ev.winner) {
    var wname = ev.winner === 'A' ? log.botA.name : log.botB.name;
    reason = '<b>' + escHtml(wname) + ' +' + ev.profit + ' pts.</b> ' + reason;
  }
  return '<div class="order-card"><div class="where">' + where + '</div>' +
    '<div class="order-facts">' +
    '<div>size<b>' + shown.size + '</b><span class="pips">' + pips + '</span></div>' +
    '<div>price ceiling<b>' + shown.ceiling + '</b>pts max</div>' +
    '<div>cost<b>' + shown.cost + '</b>3 × ' + shown.size + ' units</div></div>' +
    '<div class="bid-row">' +
    bidChipHtml('a', log.botA.name, ev && ev.bidA, ev && ev.validA, !!ev && ev.winner === 'A', !!ev) +
    bidChipHtml('b', log.botB.name, ev && ev.bidB, ev && ev.validB, !!ev && ev.winner === 'B', !!ev) +
    '</div><div class="reason">' + reason + '</div></div>';
}
function timelineHtml(log, step, prefix) {
  var events = BotArena.engine.allDuelEvents(log);
  function legButtons(leg) {
    return events.filter(function (e) { return e.leg === leg; }).map(function (e) {
      var idx = (leg - 1) * 30 + e.n;
      var cls = idx > step ? 'future'
        : (e.winner === 'A' ? 'wa' : e.winner === 'B' ? 'wb' : 'none') +
          (idx === step ? ' cur' : '');
      return '<button class="' + cls + '" data-' + prefix + '-jump="' + idx +
        '" title="Leg ' + leg + ' order ' + e.n + '">' + idx + '</button>';
    }).join('');
  }
  return '<div class="leg-lab">LEG 1 — ' + escHtml(log.botA.name) + ' IN SEAT 1 (TIE PRIORITY)</div>' +
    '<div class="timeline">' + legButtons(1) + '</div>' +
    '<div class="leg-lab">LEG 2 — SEATS SWAPPED, ' + escHtml(log.botB.name) + ' IN SEAT 1</div>' +
    '<div class="timeline">' + legButtons(2) + '</div>' +
    '<p class="small muted">Each cell is one order: ' +
    '<span class="dot-a">■ ' + escHtml(log.botA.name) + '</span> ' +
    '<span class="dot-b">■ ' + escHtml(log.botB.name) + '</span> ■ unfilled. Click to jump.</p>';
}
function scoreSparklineSvg(log, step) {
  var events = BotArena.engine.allDuelEvents(log);
  var diffs = [0], a = 0, b = 0;
  events.forEach(function (e, i) {
    if (i === 30) { /* leg 2 scores add on top of leg 1 totals */ }
    if (e.winner === 'A') a += e.profit;
    if (e.winner === 'B') b += e.profit;
    diffs.push(a - b);
  });
  var max = Math.max(10, Math.max.apply(null, diffs.map(Math.abs)));
  function pts(upTo) {
    return diffs.slice(0, upTo + 1).map(function (d, i) {
      return (i / 60 * 560 + 4).toFixed(1) + ',' + (43 - d / max * 38).toFixed(1);
    }).join(' ');
  }
  var cx = step / 60 * 560 + 4, cy = 43 - diffs[step] / max * 38;
  return '<svg class="spark" viewBox="0 0 568 86" preserveAspectRatio="none">' +
    '<line x1="0" y1="43" x2="568" y2="43" stroke="#263350" stroke-width="1"/>' +
    '<polyline points="' + pts(60) + '" fill="none" stroke="#3b4f7d" stroke-width="1.5"/>' +
    '<polyline points="' + pts(step) + '" fill="none" stroke="#facc15" stroke-width="2.5"/>' +
    '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="#fff"/></svg>' +
    '<p class="small muted">Score difference (' + escHtml(log.botA.name) + ' − ' +
    escHtml(log.botB.name) + ') over all 60 orders; gold = played so far.</p>';
}
function eventRowHtml(log, e, idx, step) {
  var winner = e.winner === 'A' ? '<span class="dot-a">' + escHtml(log.botA.name) + '</span>'
    : e.winner === 'B' ? '<span class="dot-b">' + escHtml(log.botB.name) + '</span>' : '—';
  return '<tr class="' + (idx === step ? 'cur' : idx > step ? 'dim' : '') + '">' +
    '<td>' + e.leg + '.' + e.n + '</td><td>' + e.size + 'u</td><td>≤' + e.ceiling + '</td>' +
    '<td>' + (e.bidA === null ? 'pass' : e.bidA) + '</td>' +
    '<td>' + (e.bidB === null ? 'pass' : e.bidB) + '</td>' +
    '<td class="l">' + winner + '</td><td>' + (e.profit ? '+' + e.profit : '0') + '</td>' +
    '<td>' + e.capacityAfterA + '/' + e.capacityAfterB + '</td></tr>';
}
function duelControlsHtml(prefix, state, actionLabel) {
  return '<div class="controls">' +
    '<label>Bot A<select id="' + prefix + '-a">' + botSelectOptions(state.a) + '</select></label>' +
    '<label>Bot B<select id="' + prefix + '-b">' + botSelectOptions(state.b) + '</select></label>' +
    '<label>Seed<input class="seed" id="' + prefix + '-seed" type="text" value="' +
      escHtml(state.seed) + '"></label>' +
    '<button class="act primary" id="' + prefix + '-load">' + actionLabel + '</button>' +
    '<div class="transport">' +
    '<button class="act" id="' + prefix + '-reset">⏮ Reset</button>' +
    '<button class="act" id="' + prefix + '-back">◀ Step</button>' +
    '<button class="act primary" id="' + prefix + '-play">' +
      (state.playing ? '⏸ Pause' : '▶ Play') + '</button>' +
    '<button class="act" id="' + prefix + '-fwd">Step ▶</button>' +
    '<button class="act" id="' + prefix + '-end">Finish ⏭</button>' +
    '</div></div>';
}
function bindDuelTransport(prefix, state, render) {
  function stop() { state.playing = false; clearInterval(state.timer); }
  function go(step) { state.step = Math.max(0, Math.min(60, step)); render(); }
  document.getElementById(prefix + '-load').onclick = function () {
    stop();
    state.a = document.getElementById(prefix + '-a').value;
    state.b = document.getElementById(prefix + '-b').value;
    state.seed = document.getElementById(prefix + '-seed').value.trim() || '42';
    state.imported = null; state.step = 0; render();
  };
  document.getElementById(prefix + '-reset').onclick = function () { stop(); go(0); };
  document.getElementById(prefix + '-back').onclick = function () { stop(); go(state.step - 1); };
  document.getElementById(prefix + '-fwd').onclick = function () { stop(); go(state.step + 1); };
  document.getElementById(prefix + '-end').onclick = function () { stop(); go(60); };
  document.getElementById(prefix + '-play').onclick = function () {
    if (state.playing) { stop(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true; render();
    state.timer = setInterval(function () {
      state.step += 1;
      if (state.step >= 60) { state.step = 60; stop(); }
      render();
    }, 650);
  };
  document.querySelectorAll('[data-' + prefix + '-jump]').forEach(function (btn) {
    btn.onclick = function () { stop(); go(Number(btn.getAttribute('data-' + prefix + '-jump'))); };
  });
}
function currentDuelLog(state) {
  if (state.imported) return state.imported;
  var I = BotArena.botInterface;
  return BotArena.engine.runDuel(I.getBotById(state.a), I.getBotById(state.b), state.seed);
}
function wonCountAtStep(log, step, side) {
  return BotArena.engine.allDuelEvents(log).slice(0, step)
    .filter(function (e) { return e.winner === side; }).length;
}

function renderArenaScreen() {
  var state = BotArena.app.arena;
  var log = currentDuelLog(state);
  state.log = log;
  var at = BotArena.engine.scoreAtStep(log, state.step);
  var demand = log.orders.reduce(function (s, o) { return s + o.size; }, 0);
  var legNow = state.step === 0 ? 1 : BotArena.engine.allDuelEvents(log)[state.step - 1].leg;
  var seatA = legNow === 1 ? 'SEAT 1 · TIE PRIORITY' : 'SEAT 2';
  var seatB = legNow === 1 ? 'SEAT 2' : 'SEAT 1 · TIE PRIORITY';
  var rows = BotArena.engine.allDuelEvents(log)
    .map(function (e, i) { return { e: e, idx: i + 1 }; })
    .filter(function (r) { return r.idx <= state.step && r.idx > state.step - 7; })
    .map(function (r) {
      var e = r.e;
      var winner = e.winner === 'A' ? '<span class="dot-a">' + escHtml(log.botA.name) + ' +' + e.profit + '</span>'
        : e.winner === 'B' ? '<span class="dot-b">' + escHtml(log.botB.name) + ' +' + e.profit + '</span>' : 'unfilled';
      return '<tr class="' + (r.idx === state.step ? 'cur' : '') + '"><td>' + e.leg + '.' + e.n +
        '</td><td>' + e.size + 'u ≤' + e.ceiling + '</td><td>' +
        (e.bidA === null ? 'pass' : e.bidA) + ' / ' + (e.bidB === null ? 'pass' : e.bidB) +
        '</td><td class="l">' + winner + '</td></tr>';
    }).join('');
  document.getElementById('screen-arena').innerHTML =
    duelControlsHtml('arena', state, 'New duel') +
    seedAndHashBanner(log,
      '<b>' + escHtml(log.botA.name) + ' vs ' + escHtml(log.botB.name) + '</b><br>' +
      'demand ' + demand + ' units/leg vs 48 capacity —<br>choosing orders is the game') +
    '<div class="duel-grid">' +
    botCardHtml('a', log.botA, seatA, at.a, at.capA, wonCountAtStep(log, state.step, 'A')) +
    orderCardHtml(log, state.step) +
    botCardHtml('b', log.botB, seatB, at.b, at.capB, wonCountAtStep(log, state.step, 'B')) +
    '</div><div class="arena-bottom"><div class="panel"><h3>Order timeline · 60 orders</h3>' +
    timelineHtml(log, state.step, 'arena') + '</div>' +
    '<div class="panel"><h3>Score race</h3>' + scoreSparklineSvg(log, state.step) + '</div>' +
    '<div class="panel"><h3>Latest orders · bids A / B</h3><table><thead><tr>' +
    '<th>Leg.order</th><th>Order</th><th>Bids</th><th class="l">Winner</th>' +
    '</tr></thead><tbody>' + (rows || '<tr><td colspan="4" class="l muted">No orders played yet — press Play or Step.</td></tr>') +
    '</tbody></table></div></div>';
  bindDuelTransport('arena', state, renderArenaScreen);
}

function renderReplayScreen() {
  var state = BotArena.app.replay;
  var log = currentDuelLog(state);
  state.log = log;
  var at = BotArena.engine.scoreAtStep(log, state.step);
  var ev = state.step > 0 ? BotArena.engine.allDuelEvents(log)[state.step - 1] : null;
  var final = log.winner === 'draw'
    ? 'Final: draw ' + log.scoreA + ' – ' + log.scoreB
    : 'Final: <span class="who-' + (log.winner === 'A' ? 'a' : 'b') + '">' +
      escHtml(log.winner === 'A' ? log.botA.name : log.botB.name) + ' wins ' +
      Math.max(log.scoreA, log.scoreB) + ' – ' + Math.min(log.scoreA, log.scoreB) + '</span>';
  var importedNote = state.imported
    ? '<br>imported log · hash ' + (log.importedHashMatches ? 'verified ✓' : 'MISMATCH ✗') : '';
  var rows = BotArena.engine.allDuelEvents(log)
    .map(function (e, i) { return eventRowHtml(log, e, i + 1, state.step); }).join('');
  document.getElementById('screen-replay').innerHTML =
    duelControlsHtml('replay', state, 'Open replay from seed') +
    seedAndHashBanner(log, '<span class="final-banner">' + final + '</span>' + importedNote +
      '<br>step ' + state.step + ' / 60 · score now <b>' + at.a + ' – ' + at.b + '</b>') +
    '<div class="controls"><label>Step through every order' +
    '<input type="range" id="replay-slider" min="0" max="60" value="' + state.step + '"></label>' +
    '<button class="act" id="replay-export">⬇ Export this duel log (JSON)</button>' +
    '<span class="small muted">Import a log on the Developer page — it opens here.</span></div>' +
    '<div class="duel-grid">' +
    botCardHtml('a', log.botA, ev && ev.seatOfA === 1 ? 'SEAT 2' : 'SEAT 1 \u00b7 TIE PRIORITY',
      at.a, at.capA, wonCountAtStep(log, state.step, 'A')) +
    orderCardHtml(log, state.step) +
    botCardHtml('b', log.botB, ev && ev.seatOfA === 1 ? 'SEAT 1 \u00b7 TIE PRIORITY' : 'SEAT 2',
      at.b, at.capB, wonCountAtStep(log, state.step, 'B')) +
    '</div><div class="lower-grid">' +
    '<div class="panel"><h3>Full duel log \u00b7 60 orders</h3><div class="log-scroll" id="replay-log" style="max-height:238px">' +
    '<table><thead><tr><th>Leg.order</th><th>Size</th><th>Ceiling</th><th>A bid</th><th>B bid</th>' +
    '<th class="l">Winner</th><th>Profit</th><th>Cap A/B</th></tr></thead><tbody>' + rows +
    '</tbody></table></div></div>' +
    '<div class="panel"><h3>Why this order went the way it did</h3>' +
    '<p style="margin:0;font-size:16px">' + (ev ? escHtml(ev.reason)
      : 'Step forward: each order shows both sealed bids, validity, and the exact rule that decided it.') +
    '</p><p class="small muted" style="margin:9px 0 0">Valid = integer, above cost (' +
    (ev ? ev.cost : '3 \u00d7 size') + '), at or below ceiling, capacity available. ' +
    'Lowest valid bid wins; equal bids go to Seat 1; no valid bid = unfilled. ' +
    'Leg 2 replays the same 30 orders with seats swapped, capacity reset to 24.</p>' +
    '<div class="kv" style="margin-top:10px"><span>seed <b>' + escHtml(log.seed) + '</b></span>' +
    '<span>log hash <b>#' + log.hash.slice(0, 10) + '</b></span>' +
    '<span>final <b>' + log.scoreA + ' \u2013 ' + log.scoreB + '</b></span></div></div></div>';
  bindDuelTransport('replay', state, renderReplayScreen);
  document.getElementById('replay-slider').oninput = function (e) {
    state.playing = false; clearInterval(state.timer);
    state.step = Number(e.target.value); renderReplayScreen();
  };
  document.getElementById('replay-export').onclick = function () {
    BotArena.duelLogIO.downloadDuelLogJson(log);
  };
  var scroller = document.getElementById('replay-log');
  var cur = scroller.querySelector('tr.cur');
  if (cur) scroller.scrollTop = Math.max(0, cur.offsetTop - 130);
}

BotArena.screens = BotArena.screens || {};
BotArena.screens.renderArenaScreen = renderArenaScreen;
BotArena.screens.renderReplayScreen = renderReplayScreen;
BotArena.screens.escHtml = escHtml;
