// BotArena boot: app state, tab navigation, and deterministic screenshot
// modes (?shot=arena|replay|leaderboard|compare&seed=14) that render a fixed
// mid-duel / stepped-replay state — the shipped screenshots are real renders.
'use strict';
var BotArena = globalThis.BotArena || (globalThis.BotArena = {});

function bootBotArena() {
  BotArena.app = {
    arena: { a: 'taktik', b: 'marge', seed: '14', step: 0, playing: false, timer: null, imported: null },
    replay: { a: 'taktik', b: 'marge', seed: '14', step: 0, playing: false, timer: null, imported: null },
    leaderboard: { seed: '42' },
    compare: { x: 'taktik-v1-cautious', y: 'taktik-v3-patient', seed: '42' },
    showScreen: showScreen
  };
  var renderers = {
    arena: BotArena.screens.renderArenaScreen,
    replay: BotArena.screens.renderReplayScreen,
    leaderboard: BotArena.screens.renderLeaderboardScreen,
    compare: BotArena.screens.renderCompareScreen,
    developer: BotArena.screens.renderDeveloperScreen
  };
  function showScreen(name) {
    document.querySelectorAll('#tabs button').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-screen') === name);
    });
    document.querySelectorAll('.screen').forEach(function (section) {
      section.classList.toggle('active', section.id === 'screen-' + name);
    });
    renderers[name]();
  }
  BotArena.app.showScreen = showScreen;
  document.querySelectorAll('#tabs button').forEach(function (btn) {
    btn.onclick = function () { showScreen(btn.getAttribute('data-screen')); };
  });

  var params = new URLSearchParams(window.location.search);
  var seed = params.get('seed');
  if (seed) {
    BotArena.app.arena.seed = seed;
    BotArena.app.replay.seed = seed;
    BotArena.app.leaderboard.seed = seed;
    BotArena.app.compare.seed = seed;
  }
  var shot = params.get('shot');
  if (shot === 'arena') {
    BotArena.app.arena.step = 41; // leg 2, order 11: equal bids, Seat 1 priority
    showScreen('arena');
  } else if (shot === 'replay') {
    BotArena.app.replay.step = 48; // leg 2, order 18: 24 beats 25 on a 4u/28 order
    showScreen('replay');
  } else if (shot === 'leaderboard' || shot === 'compare' || shot === 'developer') {
    showScreen(shot);
  } else {
    showScreen('arena');
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootBotArena);
  } else {
    bootBotArena();
  }
}
