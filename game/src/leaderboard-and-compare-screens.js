// Leaderboard (round-robin, both seat orders) and version comparison
// (two parameterised bot variants vs the same opponents on the same seeds).
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function computeLeaderboard(baseSeed, seedCount) {
  var bots = BotArena.botInterface.listRegisteredBots();
  var stats = {};
  bots.forEach(function (b) {
    stats[b.id] = { bot: b, played: 0, w: 0, d: 0, l: 0, pts: 0, score: 0, ordersWon: 0 };
  });
  var pairs = [];
  for (var i = 0; i < bots.length; i++) {
    for (var j = i + 1; j < bots.length; j++) {
      var pair = { a: bots[i], b: bots[j], ptsA: 0, ptsB: 0, scoreA: 0, scoreB: 0, duels: 0 };
      [[bots[i], bots[j]], [bots[j], bots[i]]].forEach(function (arrangement) {
        for (var s = 0; s < seedCount; s++) {
          var log = BotArena.engine.runDuel(arrangement[0], arrangement[1], Number(baseSeed) + s);
          var x = stats[arrangement[0].id], y = stats[arrangement[1].id];
          x.played++; y.played++; pair.duels++;
          x.score += log.scoreA; y.score += log.scoreB;
          x.ordersWon += log.legs[0].wonA + log.legs[1].wonA;
          y.ordersWon += log.legs[0].wonB + log.legs[1].wonB;
          if (arrangement[0].id === pair.a.id) { pair.scoreA += log.scoreA; pair.scoreB += log.scoreB; }
          else { pair.scoreA += log.scoreB; pair.scoreB += log.scoreA; }
          if (log.winner === 'draw') { x.d++; y.d++; x.pts++; y.pts++; }
          else {
            var w = log.winner === 'A' ? x : y, l = log.winner === 'A' ? y : x;
            w.w++; w.pts += 3; l.l++;
          }
          if (log.winner !== 'draw') {
            var winnerId = log.winner === 'A' ? arrangement[0].id : arrangement[1].id;
            if (winnerId === pair.a.id) pair.ptsA += 3; else pair.ptsB += 3;
          } else { pair.ptsA++; pair.ptsB++; }
        }
      });
      pairs.push(pair);
    }
  }
  var table = Object.keys(stats).map(function (id) { return stats[id]; })
    .sort(function (p, q) { return q.pts - p.pts || q.score - p.score; });
  return { table: table, pairs: pairs, duelsPerBot: table[0].played };
}
function renderLeaderboardScreen() {
  var state = BotArena.app.leaderboard;
  var esc = BotArena.screens.escHtml;
  var result = computeLeaderboard(state.seed, 8);
  var maxAvg = Math.max.apply(null, result.table.map(function (r) { return r.score / r.played; }));
  var rows = result.table.map(function (r, i) {
    var avg = r.score / r.played;
    return '<tr><td class="rank">' + (i + 1) + '</td><td class="name">' + esc(r.bot.name) +
      '<div class="small muted" style="font-weight:400">' + esc(r.bot.tagline) + '</div></td>' +
      '<td>' + r.played + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td>' +
      '<td class="pts">' + r.pts + '</td><td>' + avg.toFixed(1) + '</td>' +
      '<td>' + (r.ordersWon / r.played).toFixed(1) + '</td>' +
      '<td class="bar-cell"><div class="mini-bar"><i style="width:' +
      Math.round(avg / maxAvg * 100) + '%"></i></div></td></tr>';
  }).join('');
  var pairRows = result.pairs.map(function (p) {
    return '<tr><td class="l"><b>' + esc(p.a.name) + '</b> vs <b>' + esc(p.b.name) + '</b></td>' +
      '<td>' + p.duels + ' duels</td><td>league pts ' + p.ptsA + ' – ' + p.ptsB + '</td>' +
      '<td>total score ' + p.scoreA + ' – ' + p.scoreB + '</td></tr>';
  }).join('');
  document.getElementById('screen-leaderboard').innerHTML =
    '<div class="controls"><label>League base seed<input class="seed" id="lb-seed" type="text" value="' +
    esc(state.seed) + '"></label><button class="act primary" id="lb-run">Run round-robin</button>' +
    '<span class="small muted">Every pair, both seat orders, seeds ' + esc(state.seed) + '–' +
    (Number(state.seed) + 7) + ' · 96 duels · win 3 pts, draw 1 pt</span></div>' +
    '<div class="panel"><h3>League table — all built-in bots</h3>' +
    '<table class="big-table"><thead><tr><th>#</th><th class="l">Bot</th><th>Played</th>' +
    '<th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Orders won / duel</th>' +
    '<th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<p class="small muted">Sprint wins orders cheaply; Taktik and Marge win fewer, richer ones. ' +
    'Average score is per 60-order duel (both legs).</p></div>' +
    '<div class="panel" style="margin-top:12px"><h3>Head to head</h3><table><tbody>' +
    pairRows + '</tbody></table></div>' +
    '<div class="dev-strip"><b>Developer:</b> a bot is <code>bid(visibleState) → integer | null</code> ' +
    'via <code>defineBot(id, name, tagline, bid)</code> + <code>registerBot(bot)</code>; ' +
    'full duel logs export/import as JSON — see the <b>Developer / log JSON</b> tab.</div>';
  document.getElementById('lb-run').onclick = function () {
    state.seed = document.getElementById('lb-seed').value.trim() || '42';
    renderLeaderboardScreen();
  };
}

function variantResultText(event, variantIsA) {
  var mine = variantIsA ? 'A' : 'B';
  if (event.winner === mine) return 'won +' + event.profit;
  if (event.winner === null) return 'unfilled';
  return 'lost';
}
function computeVersionComparison(xId, yId, baseSeed) {
  var opponents = ['sprint', 'marge', 'zufall-fix']
    .map(function (id) { return BotArena.botInterface.getBotById(id); });
  var seeds = [0, 1, 2, 3, 4].map(function (k) { return Number(baseSeed) + k; });
  function runSide(variantId) {
    var bot = BotArena.referenceBots.makeBotVariant(variantId);
    var side = { bot: bot, total: 0, w: 0, d: 0, l: 0, perOpponent: {}, duels: {} };
    opponents.forEach(function (opp) {
      side.perOpponent[opp.id] = { opp: opp, total: 0, oppTotal: 0, w: 0, d: 0, l: 0 };
      seeds.forEach(function (seed) {
        var log = BotArena.engine.runDuel(bot, opp, seed);
        side.duels[opp.id + ':' + seed] = log;
        side.total += log.scoreA;
        var po = side.perOpponent[opp.id];
        po.total += log.scoreA; po.oppTotal += log.scoreB;
        if (log.winner === 'A') { side.w++; po.w++; }
        else if (log.winner === 'draw') { side.d++; po.d++; }
        else { side.l++; po.l++; }
      });
    });
    return side;
  }
  var x = runSide(xId), y = runSide(yId);
  var changed = [];
  opponents.forEach(function (opp) {
    seeds.forEach(function (seed) {
      var lx = x.duels[opp.id + ':' + seed], ly = y.duels[opp.id + ':' + seed];
      var ex = BotArena.engine.allDuelEvents(lx), ey = BotArena.engine.allDuelEvents(ly);
      ex.forEach(function (e, i) {
        var rx = variantResultText(e, true), ry = variantResultText(ey[i], true);
        if (rx !== ry) {
          changed.push({ flip: (rx.indexOf('won') === 0) !== (ry.indexOf('won') === 0),
            opp: opp.name, seed: seed, leg: e.leg, n: e.n,
            size: e.size, ceiling: e.ceiling, xBid: e.bidA, yBid: ey[i].bidA,
            oppBidX: e.bidB, oppBidY: ey[i].bidB, xResult: rx, yResult: ry });
        }
      });
    });
  });
  changed.sort(function (p, q) { return (q.flip ? 1 : 0) - (p.flip ? 1 : 0); });
  return { x: x, y: y, opponents: opponents, seeds: seeds, changed: changed };
}
function variantSelectOptions(selectedId) {
  return BotArena.botVariantPresets.map(function (p) {
    return '<option value="' + p.id + '"' + (p.id === selectedId ? ' selected' : '') +
      '>' + BotArena.screens.escHtml(p.name) + '</option>';
  }).join('');
}
function variantCardHtml(sideLabel, side, otherTotal) {
  var esc = BotArena.screens.escHtml;
  var delta = side.total - otherTotal;
  return '<div class="bot-card ' + (sideLabel === 'X' ? 'a' : 'b') + '">' +
    '<div class="seat">VERSION ' + sideLabel + '</div><h2>' + esc(side.bot.name) + '</h2>' +
    '<div class="tag">' + esc(side.bot.tagline) + '</div>' +
    '<div class="bot-score">' + side.total + ' <small>total pts · ' + side.w + 'W ' +
    side.d + 'D ' + side.l + 'L of 15</small></div>' +
    '<div class="capline"><span>vs other version</span><b>' +
    (delta > 0 ? '+' : '') + delta + ' pts</b></div></div>';
}
function renderCompareScreen() {
  var state = BotArena.app.compare;
  var esc = BotArena.screens.escHtml;
  var r = computeVersionComparison(state.x, state.y, state.seed);
  var oppRows = r.opponents.map(function (opp) {
    var px = r.x.perOpponent[opp.id], py = r.y.perOpponent[opp.id];
    return '<tr><td class="l"><b>' + esc(opp.name) + '</b></td>' +
      '<td>' + px.total + ' (' + px.w + 'W ' + px.d + 'D ' + px.l + 'L)</td>' +
      '<td>' + py.total + ' (' + py.w + 'W ' + py.d + 'D ' + py.l + 'L)</td>' +
      '<td>' + (py.total - px.total > 0 ? '+' : '') + (py.total - px.total) + '</td></tr>';
  }).join('');
  var changedRows = r.changed.slice(0, 10).map(function (c) {
    return '<tr><td class="l">' + esc(c.opp) + '</td><td>seed ' + c.seed + '</td>' +
      '<td>' + c.leg + '.' + c.n + '</td><td>' + c.size + 'u ≤' + c.ceiling + '</td>' +
      '<td>' + (c.xBid === null ? 'pass' : c.xBid) + ' → ' + c.xResult + '</td>' +
      '<td>' + (c.yBid === null ? 'pass' : c.yBid) + ' → ' + c.yResult + '</td></tr>';
  }).join('');
  document.getElementById('screen-compare').innerHTML =
    '<div class="controls"><label>Version X<select id="cmp-x">' + variantSelectOptions(state.x) +
    '</select></label><label>Version Y<select id="cmp-y">' + variantSelectOptions(state.y) +
    '</select></label><label>Base seed<input class="seed" id="cmp-seed" type="text" value="' +
    esc(state.seed) + '"></label><button class="act primary" id="cmp-run">Compare versions</button>' +
    '<span class="small muted">Same 3 opponents (Sprint, Marge, Zufall-fix) × same 5 seeds (' +
    r.seeds.join(', ') + ') = 15 duels each</span></div>' +
    '<div class="vs-cards">' + variantCardHtml('X', r.x, r.y.total) +
    '<div class="vs-mid">Δ ' + (r.y.total - r.x.total > 0 ? '+' : '') + (r.y.total - r.x.total) +
    '</div>' + variantCardHtml('Y', r.y, r.x.total) + '</div>' +
    '<div class="two-col"><div class="panel"><h3>Per opponent (5 seeds each)</h3>' +
    '<table><thead><tr><th class="l">Opponent</th><th>X total</th><th>Y total</th><th>Y − X</th></tr></thead>' +
    '<tbody>' + oppRows + '</tbody></table>' +
    '<p class="small muted">Identical order sequences for X and Y — every point of difference ' +
    'is the parameter change, not luck.</p>' +
    '<div class="kv"><span>avg score / duel</span><span>X <b>' + (r.x.total / 15).toFixed(1) +
    '</b></span><span>Y <b>' + (r.y.total / 15).toFixed(1) + '</b></span></div>' +
    '<p class="small muted">Changed orders list winner flips first, then profit-only ' +
    'changes (same winner, different margin).</p></div>' +
    '<div class="panel"><h3>Orders where the result changed · ' + r.changed.length + ' total</h3>' +
    '<table><thead><tr><th class="l">Opponent</th><th>Seed</th><th>Leg.order</th><th>Order</th>' +
    '<th>X bid → result</th><th>Y bid → result</th></tr></thead><tbody>' + changedRows +
    '</tbody></table>' +
    (r.changed.length > 10 ? '<p class="small muted">Showing first 10 of ' + r.changed.length + ' changed orders.</p>' : '') +
    '</div></div>';
  document.getElementById('cmp-run').onclick = function () {
    state.x = document.getElementById('cmp-x').value;
    state.y = document.getElementById('cmp-y').value;
    state.seed = document.getElementById('cmp-seed').value.trim() || '42';
    renderCompareScreen();
  };
}

BotArena.screens = BotArena.screens || {};
BotArena.screens.renderLeaderboardScreen = renderLeaderboardScreen;
BotArena.screens.renderCompareScreen = renderCompareScreen;
BotArena.screens.computeLeaderboard = computeLeaderboard;
BotArena.screens.computeVersionComparison = computeVersionComparison;
