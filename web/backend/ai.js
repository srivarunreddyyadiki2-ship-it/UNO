// Simple computer player for 1 vs 1 games.
const COLOURS = ['RED', 'YELLOW', 'GREEN', 'BLUE'];
const TYPE_RANK = { DRAW_TWO: 0, SKIP: 1, REVERSE: 2, NUMBER: 3, WILD: 4, WILD_DRAW_FOUR: 5 };

function bestColour(hand) {
  const counts = { RED: 0, YELLOW: 0, GREEN: 0, BLUE: 0 };
  for (const c of hand) {
    if (c && c.color && counts[c.color] !== undefined) counts[c.color]++;
  }
  let best = 'RED';
  let max = -1;
  for (const colour of COLOURS) {
    if (counts[colour] > max) {
      max = counts[colour];
      best = colour;
    }
  }
  return best;
}

// Choose one action for the AI player at index idx. Returns null when it is not the AI's turn.
function decideAction(game, idx) {
  if (game.status === 'AWAITING_UNO') {
    if (game.unoPendingIndex === idx) return { type: 'declare_uno' };
    return null;
  }
  if (game.status === 'AWAITING_COLOUR') {
    if (game.currentPlayerIndex !== idx) return null;
    return { type: 'choose_colour', colour: bestColour(game.players[idx].hand) };
  }
  if (game.status !== 'IN_PROGRESS' || game.currentPlayerIndex !== idx) return null;

  const player = game.players[idx];
  const playable = [];
  for (let i = 0; i < player.hand.length; i++) {
    if (game.canPlay(i)) playable.push(i);
  }

  // Facing a +4 penalty: only a +4 is playable. If there is none, take the cards.
  if (game.pendingDrawCount > 0) {
    if (playable.length > 0) return { type: 'play_card', handIndex: playable[0] };
    return { type: 'draw_card' };
  }

  if (playable.length > 0) {
    // Play action cards first and keep wild cards for later.
    playable.sort((a, b) => (TYPE_RANK[player.hand[a].type] ?? 9) - (TYPE_RANK[player.hand[b].type] ?? 9));
    return { type: 'play_card', handIndex: playable[0] };
  }

  if (!game.hasDrawn) return { type: 'draw_card' };
  return { type: 'keep_drawn' };
}

module.exports = { decideAction, bestColour };
