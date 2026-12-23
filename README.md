# BotArena — a replayable duel arena for autonomous bots

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/zhongjunq/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-bot/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/zhongjunq/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-bot/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid on delivery orders in a sealed-bid duel. Watch it live,
replay a loss order by order, run a round-robin league, and compare two
versions of your bot on identical tasks. Everything is deterministic: the same
seed and the same two bots always produce exactly the same duel log, and the
seed plus a short hash of that log are shown on the Arena and Replay screens.

## Open the app

No build step, no network. Either open `game/index.html` in desktop Chrome, or
serve the folder:

```sh
node serve.ts          # then open http://localhost:8080
```

## The discipline: sealed-bid delivery orders

- A duel is exactly **30 delivery orders**. Each needs **1–5 capacity units**
  and pays at most a **price ceiling of 8–28 points**.
- Each bot starts each leg with **24 capacity units**. Cost is **3 points per
  unit**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, then submit one hidden integer bid — or pass.
- A bid is valid only if it is **above cost**, **at or below the ceiling**, and
  the bot has enough capacity left.
- The **lowest valid bid wins**; equal bids go to **Seat 1** (fixed priority,
  shown on screen). No valid bid means the order goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with seats swapped**; the higher
  total wins, equal totals are a draw.

Order sequences are generated from the seed: sizes skew small
(1: 30%, 2: 32%, 3: 20%, 4: 11%, 5: 7%) and the ceiling is usually
size × 4–7 points/unit clamped to 8–28, with occasional low-ceiling orders
where no bid above cost exists.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play order by order with both
   bids, winner, capacity left and running score visible; play/pause/step
   forward/back, click the timeline to jump.
2. **Replay** — open any finished duel from its seed and step through all 60
   orders, with the exact rule that decided each one.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, 8 seeds): wins/draws/losses, league points (3/1), average score.
4. **Version comparison** — two parameterised variants (e.g. Taktik v1
   cautious vs v3 patient) against the same three opponents on the same five
   seeds, with the difference and every order whose result changed.
5. **Developer / log JSON** — the bot interface, plus export and import of a
   full duel log as JSON (download, copy, file or paste import into Replay).

## Built-in bots (deterministic)

- **Sprint** — cost+1 on small orders: wins the most orders, thinnest profit.
- **Marge** — bids for margin, passes thin orders.
- **Taktik** — adapts to remaining capacity vs orders left and margin per unit.
- **Zufall-fix** — seeded pseudo-random bids (same seed, same bids).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an
integer bid, or `null` to pass:

```js
var myBot = defineBot('my-bot', 'MyBot', 'Bids halfway to the ceiling',
  function bid(state) {
    if (state.capacityLeft < state.orderSize) return null; // pass
    var room = state.priceCeiling - state.cost;
    if (room < 2) return null;              // no margin worth taking
    return state.cost + Math.ceil(room / 2); // integer, cost < bid <= ceiling
  });
registerBot(myBot); // then it appears in Arena, Replay and Leaderboard
```

Visible state: `leg`, `seat` (0 = Seat 1, wins ties), `orderIndex`,
`ordersRemaining`, `orderSize`, `priceCeiling`, `cost`, `costPerUnit`,
`capacityLeft`, `capacityStart`, `scoreSoFar`, `ownHistory`. A bot never sees
the opponent's bid or capacity. Seeded bots may instead provide
`create({seed, seat, leg, botId})` returning a fresh per-leg `{ bid(state) }`
instance — that is how Zufall-fix stays deterministic.

## Add a bot

Add it in `game/src/reference-bots.js` (or a new classic script loaded after
it in `game/index.html`), call `registerBot(...)`, and it joins the Arena,
Replay and Leaderboard. Parameterised variants for the comparison screen live
in `BotArena.botVariantPresets` in the same file.

## Duel log JSON

Export produces the full log: format/version, seed, both bots, rules, the 30
orders, both legs with every bid/validity/winner/reason/capacity/score, totals
and the log `hash`. Import validates the shape, recomputes the hash, and opens
the log in Replay.

## Layout

- `game/` — the app (`index.html`, `style.css`, `src/*.js` classic scripts:
  `duel-engine.js`, `bot-interface.js`, `reference-bots.js`,
  `duel-log-export-import.js`, screen modules, `main.js`). The engine also
  runs under Node for tests.
- `main.ts` — Node 22 entry that copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` (locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`).
- `serve.ts` — tiny static server for `game/`.
- `screenshots/` — real captures of the app (`?shot=arena|replay|leaderboard|compare`).
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged.

MIT licensed; see `LICENSE`.
