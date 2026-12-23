// Reference bots: Sprint (volume), Marge (margin), Taktik (adaptive),
// Zufall-fix (seeded pseudo-random). All deterministic: same seed, same bids.
// Also parameterised variants of each family for the version comparison.
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function clampBid(state, bid) {
  if (state.capacityLeft < state.orderSize) return null;
  if (state.priceCeiling <= state.cost) return null;
  return Math.max(state.cost + 1, Math.min(state.priceCeiling, Math.round(bid)));
}
function sprintBotBid(state) {
  // Volume: cost+1 on small orders only, so capacity lasts the whole leg.
  // Wins the most orders in the league — and the least profit per order.
  if (state.orderSize >= 4) return null;
  return clampBid(state, state.cost + 1);
}
function margeBotBidWith(state, minMargin, keepShare) {
  var room = state.priceCeiling - state.cost;
  if (room < minMargin) return null; // save capacity for richer orders
  return clampBid(state, state.cost + Math.ceil(room * keepShare));
}
function margeBotBid(state) {
  return margeBotBidWith(state, 6, 0.76);
}
function taktikBotBidWith(state, caution) {
  // Adapts to capacity pressure (units per remaining order, 0.8 at the start)
  // and to margin per unit: scarce capacity is only spent on rich orders,
  // leftover capacity near the end is spent at almost any profit.
  var room = state.priceCeiling - state.cost;
  if (room < 2) return null;
  var pressure = state.capacityLeft / Math.max(1, state.ordersRemaining);
  if (state.ordersRemaining <= 5) return clampBid(state, state.cost + 1);
  var minRoomPerUnit = pressure < 0.45 ? 2.6 : pressure < 0.7 ? 1.9
    : pressure < 1.0 ? 1.45 : 0.9;
  if (room / state.orderSize < minRoomPerUnit && state.ordersRemaining > 8) return null;
  var share = 0.46 + caution * 0.42;
  if (pressure > 1.1) share -= 0.22;       // capacity to burn: bid to win
  if (state.orderSize >= 4) share += 0.05; // big orders tie up capacity
  share = Math.max(0.08, Math.min(0.9, share));
  return clampBid(state, state.cost + Math.ceil(room * share));
}
function taktikBotBid(state) {
  return taktikBotBidWith(state, 0.5);
}
function zufallFixBotCreate(ctx) {
  var rng = BotArena.engine.createSeededRng(
    'zufall-fix:' + ctx.seed + ':leg' + ctx.leg + ':seat' + ctx.seat);
  return { bid: function zufallFixBotBid(state) {
    var room = state.priceCeiling - state.cost;
    if (room < 1 || state.capacityLeft < state.orderSize) return null;
    if (rng() < 0.14) return null; // seeded pass
    return clampBid(state, state.cost + 1 + Math.floor(rng() * room));
  } };
}
function makeBotVariant(presetId) {
  var preset = null;
  BotArena.botVariantPresets.forEach(function (p) { if (p.id === presetId) preset = p; });
  if (!preset) throw new Error('Unknown bot variant: ' + presetId);
  var params = preset.params;
  var bid = null;
  if (preset.family === 'sprint') {
    bid = function sprintVariantBid(state) {
      if (params.minRoom && state.priceCeiling - state.cost < params.minRoom) return null;
      return clampBid(state, state.cost + params.overCost);
    };
  } else if (preset.family === 'marge') {
    bid = function margeVariantBid(state) {
      return margeBotBidWith(state, params.minMargin, params.keepShare);
    };
  } else {
    bid = function taktikVariantBid(state) {
      return taktikBotBidWith(state, params.caution);
    };
  }
  return BotArena.botInterface.defineBot(preset.id, preset.name, preset.tagline, bid);
}

BotArena.botVariantPresets = [
  { id: 'taktik-v1-cautious', family: 'taktik', name: 'Taktik v1 · cautious',
    tagline: 'caution 0.25 — bids low, spends capacity early', params: { caution: 0.25 } },
  { id: 'taktik-v2-balanced', family: 'taktik', name: 'Taktik v2 · balanced',
    tagline: 'caution 0.50 — the shipped Taktik', params: { caution: 0.5 } },
  { id: 'taktik-v3-patient', family: 'taktik', name: 'Taktik v3 · patient',
    tagline: 'caution 0.80 — holds out for margin', params: { caution: 0.8 } },
  { id: 'marge-loose', family: 'marge', name: 'Marge · loose',
    tagline: 'min margin 3, keeps 55% of the room', params: { minMargin: 3, keepShare: 0.55 } },
  { id: 'marge-strict', family: 'marge', name: 'Marge · strict',
    tagline: 'min margin 7, keeps 82% of the room', params: { minMargin: 7, keepShare: 0.82 } },
  { id: 'sprint-pure', family: 'sprint', name: 'Sprint · pure',
    tagline: 'cost + 1 on everything', params: { overCost: 1, minRoom: 0 } },
  { id: 'sprint-selective', family: 'sprint', name: 'Sprint · selective',
    tagline: 'cost + 2, skips thin orders', params: { overCost: 2, minRoom: 4 } }
];

(function registerReferenceBots() {
  var I = BotArena.botInterface;
  I.registerBot(I.defineBot('sprint', 'Sprint', 'Cost+1 on small orders — most wins, thinnest profit', sprintBotBid));
  I.registerBot(I.defineBot('marge', 'Marge', 'Bids for margin, passes thin orders', margeBotBid));
  I.registerBot(I.defineBot('taktik', 'Taktik', 'Adapts bid to capacity vs orders left', taktikBotBid));
  I.registerBot(I.defineSeededBot('zufall-fix', 'Zufall-fix', 'Seeded pseudo-random bids', zufallFixBotCreate));
})();

BotArena.referenceBots = {
  sprintBotBid: sprintBotBid, margeBotBid: margeBotBid, taktikBotBid: taktikBotBid,
  zufallFixBotCreate: zufallFixBotCreate, makeBotVariant: makeBotVariant
};
if (typeof module !== 'undefined' && module.exports) module.exports = BotArena.referenceBots;
