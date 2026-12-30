const { Game } = require('./gameLogic');

function card(type, color, value) { return { type, color: color || null, value: value ?? null }; }

function makeGame() {
  const players = [
    { id: 0, name: 'A', hand: [], connected: true },
    { id: 1, name: 'B', hand: [], connected: true },
    { id: 2, name: 'C', hand: [], connected: true }
  ];
  const g = new Game(players, (u) => {});
  g.drawPile = [];
  for (let i = 0; i < 60; i++) g.drawPile.push(card('NUMBER', 'BLUE', 5));
  g.discardPile = [card('NUMBER', 'RED', 5)];
  g.activeColor = 'RED';
  g.currentPlayerIndex = 0;
  g.status = 'IN_PROGRESS';
  g.clearTurnTimer();
  return g;
}

// Test 1: A plays +4, B stacks +4, C takes 8 and skips.
{
  const g = makeGame();
  g.players[0].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'RED', 1)];
  g.players[1].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'BLUE', 2)];
  g.players[2].hand = [card('NUMBER', 'GREEN', 3)];
  let r = g.playCard(0);
  if (!r.awaitingColour) throw new Error('T1: expected awaiting colour');
  r = g.chooseColour('BLUE');
  if (r.error) throw new Error('T1: choose error ' + r.error);
  if (g.pendingDrawCount !== 4) throw new Error('T1: pending ' + g.pendingDrawCount);
  if (g.currentPlayerIndex !== 1) throw new Error('T1: current ' + g.currentPlayerIndex);
  // B cannot play a non-+4
  if (!g.playCard(1).error) throw new Error('T1: B played non +4 under penalty');
  // B stacks
  r = g.playCard(0);
  if (!r.awaitingColour) throw new Error('T1: B +4 not wild');
  g.chooseColour('GREEN');
  if (g.pendingDrawCount !== 8) throw new Error('T1: pending after stack ' + g.pendingDrawCount);
  // C has no +4: should have taken 8 and skipped; turn to A, pending 0
  if (g.currentPlayerIndex !== 0) throw new Error('T1: current after C ' + g.currentPlayerIndex);
  if (g.pendingDrawCount !== 0) throw new Error('T1: pending after C ' + g.pendingDrawCount);
  if (g.players[2].hand.length !== 9) throw new Error('T1: C hand ' + g.players[2].hand.length);
  console.log('T1 ok');
}

// Test 2: B has no +4 -> takes 4 immediately, turn C.
{
  const g = makeGame();
  g.players[0].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'RED', 1)];
  g.players[1].hand = [card('NUMBER', 'BLUE', 2)];
  g.players[2].hand = [card('NUMBER', 'GREEN', 3)];
  g.playCard(0);
  g.chooseColour('BLUE');
  if (g.currentPlayerIndex !== 2) throw new Error('T2: current ' + g.currentPlayerIndex);
  if (g.players[1].hand.length !== 5) throw new Error('T2: B hand ' + g.players[1].hand.length);
  if (g.pendingDrawCount !== 0) throw new Error('T2: pending ' + g.pendingDrawCount);
  console.log('T2 ok');
}

// Test 3: B has +4 but clicks draw -> takes 8? (single +4) takes 4 and loses turn.
{
  const g = makeGame();
  g.players[0].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'RED', 1)];
  g.players[1].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'BLUE', 2)];
  g.players[2].hand = [card('NUMBER', 'GREEN', 3)];
  g.playCard(0);
  g.chooseColour('BLUE');
  const r = g.drawCardForCurrent();
  if (r.acceptedPenalty !== 4) throw new Error('T3: accepted ' + r.acceptedPenalty);
  if (g.players[1].hand.length !== 6) throw new Error('T3: B hand ' + g.players[1].hand.length);
  if (g.currentPlayerIndex !== 2) throw new Error('T3: current ' + g.currentPlayerIndex);
  if (g.pendingDrawCount !== 0) throw new Error('T3: pending ' + g.pendingDrawCount);
  console.log('T3 ok');
}

// Test 4: two players, A +4, B stacks +4, A takes 8 and turn goes to B.
{
  const players = [
    { id: 0, name: 'A', hand: [], connected: true },
    { id: 1, name: 'B', hand: [], connected: true }
  ];
  const g = new Game(players, () => {});
  g.drawPile = [];
  for (let i = 0; i < 40; i++) g.drawPile.push(card('NUMBER', 'BLUE', 5));
  g.discardPile = [card('NUMBER', 'RED', 5)];
  g.activeColor = 'RED';
  g.currentPlayerIndex = 0;
  g.status = 'IN_PROGRESS';
  g.clearTurnTimer();
  g.players[0].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'RED', 1)];
  g.players[1].hand = [card('WILD_DRAW_FOUR'), card('NUMBER', 'RED', 2)];
  g.playCard(0);
  g.chooseColour('BLUE');
  if (g.pendingDrawCount !== 4 || g.currentPlayerIndex !== 1) throw new Error('T4: after A');
  g.playCard(0);
  g.chooseColour('GREEN');
  if (g.currentPlayerIndex !== 1) throw new Error('T4: current ' + g.currentPlayerIndex);
  if (g.pendingDrawCount !== 0) throw new Error('T4: pending ' + g.pendingDrawCount);
  if (g.players[0].hand.length !== 1 + 8) throw new Error('T4: A hand ' + g.players[0].hand.length);
  console.log('T4 ok');
}

console.log('ALL OK');
process.exit(0);
