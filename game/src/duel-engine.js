// BotArena duel engine: seeded orders, sealed bids, two legs with seats swapped.
// Rules: 30 orders, size 1-5, ceiling 8-28, 24 capacity each, cost 3/unit.
// A bid is valid only if cost < bid <= ceiling and capacity covers the size.
// Lowest valid bid wins; equal bids go to Seat 1 (fixed priority, shown in UI).
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function hashSeedToUint32(seed) {
  var text = String(seed);
  var h = 2166136261 >>> 0;
  for (var i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function createSeededRng(seed) {
  var state = hashSeedToUint32(seed) || 2654435769;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function generateOrderSequence(seed) {
  // Size 1-5; ceiling 8-28, usually size x 4-7 points/unit (so margin scales
  // with the work), but ~15% are low-ceiling orders where no bid above cost
  // exists and the order rightly goes to nobody.
  var rng = createSeededRng('botarena-orders:' + String(seed));
  var orders = [];
  for (var i = 0; i < BotArena.RULES.ordersPerDuel; i++) {
    var roll = rng(); // sizes skew small: 1:30% 2:32% 3:20% 4:11% 5:7%
    var size = roll < 0.30 ? 1 : roll < 0.62 ? 2 : roll < 0.82 ? 3 : roll < 0.93 ? 4 : 5;
    var cost = size * BotArena.RULES.costPerUnit;
    var ceiling;
    if (rng() < 0.15) {
      ceiling = 8 + Math.floor(rng() * Math.max(1, cost - 7));
    } else {
      var perUnit = 4 + rng() * 3;
      ceiling = Math.round(size * perUnit + (rng() * 4 - 2));
    }
    ceiling = Math.max(8, Math.min(28, ceiling));
    orders.push({ n: i + 1, size: size, ceiling: ceiling });
  }
  return orders;
}
function validateBid(bid, order, capacityLeft) {
  var cost = order.size * BotArena.RULES.costPerUnit;
  if (bid === null || bid === undefined) return { valid: false, pass: true, why: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, pass: false, why: 'not an integer' };
  if (capacityLeft < order.size) return { valid: false, pass: false, why: 'not enough capacity' };
  if (bid <= cost) return { valid: false, pass: false, why: 'at or below cost ' + cost };
  if (bid > order.ceiling) return { valid: false, pass: false, why: 'above ceiling ' + order.ceiling };
  return { valid: true, pass: false, why: 'valid' };
}
function decideOrderWinner(bidSeat1, bidSeat2, order, capSeat1, capSeat2) {
  var v1 = validateBid(bidSeat1, order, capSeat1);
  var v2 = validateBid(bidSeat2, order, capSeat2);
  var cost = order.size * BotArena.RULES.costPerUnit;
  if (!v1.valid && !v2.valid) {
    return { winnerSeat: null, v1: v1, v2: v2, profit: 0,
      reason: 'No valid bid (' + describeBid(bidSeat1, v1) + ' vs ' + describeBid(bidSeat2, v2) +
        ') — order goes to nobody.' };
  }
  if (v1.valid && !v2.valid) {
    return { winnerSeat: 0, v1: v1, v2: v2, profit: bidSeat1 - cost,
      reason: 'Only Seat 1 bid validly (' + bidSeat1 + ' > cost ' + cost + ', ceiling ' +
        order.ceiling + '); Seat 2: ' + describeBid(bidSeat2, v2) + '.' };
  }
  if (!v1.valid && v2.valid) {
    return { winnerSeat: 1, v1: v1, v2: v2, profit: bidSeat2 - cost,
      reason: 'Only Seat 2 bid validly (' + bidSeat2 + ' > cost ' + cost + ', ceiling ' +
        order.ceiling + '); Seat 1: ' + describeBid(bidSeat1, v1) + '.' };
  }
  if (bidSeat1 === bidSeat2) {
    return { winnerSeat: 0, v1: v1, v2: v2, profit: bidSeat1 - cost,
      reason: 'Equal valid bids at ' + bidSeat1 + ' — fixed Seat 1 priority decides.' };
  }
  var seat = bidSeat1 < bidSeat2 ? 0 : 1;
  var low = Math.min(bidSeat1, bidSeat2), high = Math.max(bidSeat1, bidSeat2);
  return { winnerSeat: seat, v1: v1, v2: v2, profit: low - cost,
    reason: 'Lowest valid bid wins: ' + low + ' beats ' + high +
      ' (cost ' + cost + ', ceiling ' + order.ceiling + '), profit ' + (low - cost) + '.' };
}
function describeBid(bid, verdict) {
  if (verdict.pass) return 'pass';
  return verdict.valid ? 'bid ' + bid : 'bid ' + bid + ' invalid: ' + verdict.why;
}
function instantiateBotForLeg(bot, seed, seat, leg) {
  if (bot && typeof bot.create === 'function') {
    return bot.create({ seed: seed, seat: seat, leg: leg, botId: bot.id });
  }
  return bot;
}
function visibleStateForBot(ctx) {
  return {
    leg: ctx.leg, seat: ctx.seat, orderIndex: ctx.order.n,
    ordersRemaining: BotArena.RULES.ordersPerDuel - ctx.order.n + 1,
    orderSize: ctx.order.size, priceCeiling: ctx.order.ceiling,
    cost: ctx.order.size * BotArena.RULES.costPerUnit,
    costPerUnit: BotArena.RULES.costPerUnit,
    capacityLeft: ctx.capacityLeft, capacityStart: BotArena.RULES.capacityPerBot,
    scoreSoFar: ctx.scoreSoFar, ownHistory: ctx.ownHistory.slice()
  };
}
function runDuelLeg(orders, botSeat1, botSeat2, seed, leg, seat1IsA) {
  var bots = [instantiateBotForLeg(botSeat1, seed, 0, leg),
              instantiateBotForLeg(botSeat2, seed, 1, leg)];
  var capacity = [BotArena.RULES.capacityPerBot, BotArena.RULES.capacityPerBot];
  var score = [0, 0], won = [0, 0], history = [[], []], events = [];
  orders.forEach(function (order) {
    var bids = bots.map(function (bot, seat) {
      var state = visibleStateForBot({ leg: leg, seat: seat, order: order,
        capacityLeft: capacity[seat], scoreSoFar: score[seat], ownHistory: history[seat] });
      var bid;
      try { bid = bot.bid(state); } catch (err) { bid = null; }
      return (bid === undefined ? null : bid);
    });
    var d = decideOrderWinner(bids[0], bids[1], order, capacity[0], capacity[1]);
    if (d.winnerSeat !== null) {
      capacity[d.winnerSeat] -= order.size;
      score[d.winnerSeat] += d.profit;
      won[d.winnerSeat] += 1;
    }
    var winner = d.winnerSeat === null ? null
      : ((d.winnerSeat === 0) === seat1IsA ? 'A' : 'B');
    var ev = {
      leg: leg, n: order.n, size: order.size, ceiling: order.ceiling,
      cost: order.size * BotArena.RULES.costPerUnit,
      seatOfA: seat1IsA ? 0 : 1,
      bidA: seat1IsA ? bids[0] : bids[1], bidB: seat1IsA ? bids[1] : bids[0],
      validA: seat1IsA ? d.v1.valid : d.v2.valid,
      validB: seat1IsA ? d.v2.valid : d.v1.valid,
      winner: winner, profit: d.profit, reason: d.reason,
      capacityAfterA: seat1IsA ? capacity[0] : capacity[1],
      capacityAfterB: seat1IsA ? capacity[1] : capacity[0],
      scoreAfterA: seat1IsA ? score[0] : score[1],
      scoreAfterB: seat1IsA ? score[1] : score[0]
    };
    events.push(ev);
    [0, 1].forEach(function (seat) {
      history[seat].push({ n: order.n, size: order.size, ceiling: order.ceiling,
        myBid: bids[seat], won: d.winnerSeat === seat,
        profit: d.winnerSeat === seat ? d.profit : 0 });
    });
  });
  return { leg: leg, seat1BotId: botSeat1.id, seat2BotId: botSeat2.id,
    events: events,
    scoreA: seat1IsA ? score[0] : score[1], scoreB: seat1IsA ? score[1] : score[0],
    wonA: seat1IsA ? won[0] : won[1], wonB: seat1IsA ? won[1] : won[0] };
}
function runDuel(botA, botB, seed) {
  var orders = generateOrderSequence(seed);
  var leg1 = runDuelLeg(orders, botA, botB, seed, 1, true);
  var leg2 = runDuelLeg(orders, botB, botA, seed, 2, false);
  var log = {
    format: 'botarena-duel-log', version: 1, seed: String(seed),
    botA: { id: botA.id, name: botA.name, tagline: botA.tagline || '' },
    botB: { id: botB.id, name: botB.name, tagline: botB.tagline || '' },
    rules: { orders: BotArena.RULES.ordersPerDuel, capacity: BotArena.RULES.capacityPerBot,
      costPerUnit: BotArena.RULES.costPerUnit, tiePrioritySeat: 1 },
    orders: orders, legs: [leg1, leg2],
    scoreA: leg1.scoreA + leg2.scoreA, scoreB: leg1.scoreB + leg2.scoreB,
    winner: null
  };
  log.winner = log.scoreA === log.scoreB ? 'draw' : (log.scoreA > log.scoreB ? 'A' : 'B');
  log.hash = hashDuelLog(log);
  return log;
}
function canonicalDuelLogText(log) {
  var copy = {};
  Object.keys(log).sort().forEach(function (k) { if (k !== 'hash') copy[k] = log[k]; });
  return JSON.stringify(copy);
}
function hashDuelLog(log) {
  var text = canonicalDuelLogText(log);
  var h1 = 0x811c9dc5, h2 = 0x01000193;
  for (var i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ (text.charCodeAt(i) + i), 2654435761);
  }
  function hex(h) { return ('0000000' + (h >>> 0).toString(16)).slice(-8); }
  return hex(h1) + hex(h2);
}
function allDuelEvents(log) {
  return log.legs[0].events.concat(log.legs[1].events);
}
function scoreAtStep(log, step) {
  if (step <= 0) return { a: 0, b: 0, capA: BotArena.RULES.capacityPerBot, capB: BotArena.RULES.capacityPerBot };
  var ev = allDuelEvents(log)[Math.min(step, 60) - 1];
  var baseA = ev.leg === 2 ? log.legs[0].scoreA : 0;
  var baseB = ev.leg === 2 ? log.legs[0].scoreB : 0;
  return { a: baseA + ev.scoreAfterA, b: baseB + ev.scoreAfterB,
    capA: ev.capacityAfterA, capB: ev.capacityAfterB, event: ev };
}

BotArena.RULES = { ordersPerDuel: 30, capacityPerBot: 24, costPerUnit: 3, tiePrioritySeat: 1 };
BotArena.engine = {
  hashSeedToUint32: hashSeedToUint32, createSeededRng: createSeededRng,
  generateOrderSequence: generateOrderSequence, validateBid: validateBid,
  decideOrderWinner: decideOrderWinner, visibleStateForBot: visibleStateForBot,
  runDuel: runDuel, runDuelLeg: runDuelLeg, hashDuelLog: hashDuelLog,
  canonicalDuelLogText: canonicalDuelLogText, allDuelEvents: allDuelEvents,
  scoreAtStep: scoreAtStep
};
if (typeof module !== 'undefined' && module.exports) module.exports = BotArena.engine;
