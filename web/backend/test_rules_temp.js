const { Game } = require('./gameLogic');

function mk(names) {
  return new Game(names.map((n) => ({ id: 0, name: n, hand: [], connected: true })));
}

// 1) Wild Draw Four: auto +4, next player loses turn, no prompt.
{
  const g = mk(['A', 'B', 'C']);
  g.status = 'IN_PROGRESS';
  g.currentPlayerIndex = 0;
  g.direction = 'CW';
  g.discardPile = [{ color: 'RED', type: 'NUMBER', value: 5, symbol: '5' }];
  g.activeColor = 'RED';
  g.players[0].hand = [
    { color: 'RED', type: 'NUMBER', value: 1, symbol: '1' },
    { color: null, type: 'WILD_DRAW_FOUR', value: null, symbol: 'W+4' }
  ];
  const before = g.players[1].hand.length;
  const r = g.playCard(1);
  console.log('WDF play:', !!r.awaitingColour, 'status', g.status);
  g.chooseColour('BLUE');
  console.log('after colour -> status:', g.status, 'activeColor:', g.activeColor,
    'B drew:', g.players[1].hand.length - before, 'next player idx:', g.currentPlayerIndex);
}

// 2) Turn timer: 10 s, then draw 1 and pass.
{
  const g = mk(['A', 'B']);
  g.status = 'IN_PROGRESS';
  g.currentPlayerIndex = 0;
  g.beginTurn();
  const before = g.players[0].hand.length;
  const secs = g.getPublicState().turnSecondsLeft;
  console.log('seconds left at start:', secs);
  setTimeout(() => {
    console.log('after 11s -> A hand +', g.players[0].hand.length - before,
      'current:', g.currentPlayerIndex, 'status:', g.status,
      'first timer cleared:', g.turnTimer !== null);
    process.exit(0);
  }, 11000);
}
