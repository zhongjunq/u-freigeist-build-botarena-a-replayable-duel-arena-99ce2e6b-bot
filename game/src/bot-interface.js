// Bot interface: a bot is { id, name, bid(visibleState) -> integer bid | null to pass }.
// Optional create({seed, seat, leg, botId}) returns a fresh per-leg instance
// (for seeded bots). The engine only ever shows a bot its own visible state.
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function defineBot(id, name, tagline, bidFunction) {
  if (typeof bidFunction !== 'function') throw new Error('defineBot: bid must be a function');
  return { id: id, name: name, tagline: tagline, bid: bidFunction };
}
function defineSeededBot(id, name, tagline, createFunction) {
  if (typeof createFunction !== 'function') throw new Error('defineSeededBot: create must be a function');
  return { id: id, name: name, tagline: tagline, create: createFunction,
    bid: function () { return null; } };
}
function registerBot(bot) {
  BotArena.botRegistry = BotArena.botRegistry || {};
  BotArena.botRegistry[bot.id] = bot;
  BotArena.botOrder = BotArena.botOrder || [];
  if (BotArena.botOrder.indexOf(bot.id) === -1) BotArena.botOrder.push(bot.id);
  return bot;
}
function listRegisteredBots() {
  return (BotArena.botOrder || []).map(function (id) { return BotArena.botRegistry[id]; });
}
function getBotById(id) {
  var bot = (BotArena.botRegistry || {})[id];
  if (!bot) throw new Error('Unknown bot id: ' + id);
  return bot;
}
function describeVisibleStateFields() {
  return [
    ['leg / seat', '1 or 2; seat 0 = Seat 1 (wins ties), seat 1 = Seat 2'],
    ['orderIndex / ordersRemaining', 'current order 1-30, and orders left in this leg including it'],
    ['orderSize / priceCeiling', 'capacity units needed (1-5); most the order pays (8-28)'],
    ['cost / costPerUnit', 'your cost for this order = size x 3; a valid bid must exceed it'],
    ['capacityLeft / capacityStart', 'your remaining units (start 24); you cannot bid beyond them'],
    ['scoreSoFar / ownHistory', 'your profit this leg; your past bids, wins and profit']
  ];
}
function exampleBotSource() {
  return [
    "var myBot = defineBot('my-bot', 'MyBot', 'Bids halfway to the ceiling',",
    "  function bid(state) {",
    "    if (state.capacityLeft < state.orderSize) return null; // pass",
    "    var room = state.priceCeiling - state.cost;",
    "    if (room < 2) return null;              // no margin worth taking",
    "    return state.cost + Math.ceil(room / 2); // integer, cost < bid <= ceiling",
    "  });",
    "registerBot(myBot); // then it appears in Arena, Replay and Leaderboard"
  ].join('\n');
}

BotArena.botInterface = {
  defineBot: defineBot, defineSeededBot: defineSeededBot, registerBot: registerBot,
  listRegisteredBots: listRegisteredBots, getBotById: getBotById,
  describeVisibleStateFields: describeVisibleStateFields, exampleBotSource: exampleBotSource
};
if (typeof module !== 'undefined' && module.exports) module.exports = BotArena.botInterface;
